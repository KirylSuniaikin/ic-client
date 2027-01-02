import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { resolveDropTarget } from "../dragOrdering";
import type { ColumnGeometry, DropTarget, Rect } from "../dragOrdering";
import type { TaskCard, TaskCardStatus } from "../types";
import { logger } from "../../../../shared/utils/logger";

const DEFAULT_DRAG_THRESHOLD_PX = 8;
const DEFAULT_LONG_PRESS_MS = 250;

// While dragging, a pointer this close to the scroller's edge scrolls the board towards it —
// the only way to reach an off-screen column on a phone, where one column fills the viewport.
// The zone shrinks with the board: two fixed 72px zones covered half of a phone's board, so a
// finger pulled back from one edge landed in the other and threw the board the opposite way.
const EDGE_SCROLL_ZONE_MAX_PX = 72;
const EDGE_SCROLL_ZONE_BOARD_RATIO = 0.15;
const EDGE_SCROLL_MIN_STEP_PX = 4;
const EDGE_SCROLL_MAX_STEP_PX = 12;
const EDGE_SCROLL_INTERVAL_MS = 16;
// A card grabbed by its side is already inside an edge zone; the board must stay put until the
// finger has actually travelled towards that edge.
const EDGE_SCROLL_MIN_TRAVEL_PX = 24;
// Where one column fills the board, scrolling rests on each column long enough to drop there.
const COLUMN_PAUSE_TICKS = Math.round(500 / EDGE_SCROLL_INTERVAL_MS);

// Vertical scrolling needs a roomier zone than the sideways one: on a laptop the page header sits
// above the board, so a card carried "to the top" is released well below the viewport's top edge
// and a 72px band was never reached. The zone grows with the window, and the speed ramps up the
// closer the card gets to the edge so a long column crosses quickly while a short hop stays gentle.
const VERTICAL_ZONE_MIN_PX = 72;
const VERTICAL_ZONE_MAX_PX = 180;
const VERTICAL_ZONE_VIEWPORT_RATIO = 0.22;
const VERTICAL_MIN_STEP_PX = 6;
const VERTICAL_MAX_STEP_PX = 28;

// Marks the horizontally-scrollable board container that edge auto-scroll drives.
export const BOARD_SCROLLER_SELECTOR = "[data-board-scroller]";

// The board only scrolls sideways; its columns grow with their cards, so the vertical scroll
// belongs to an ancestor (in practice the page). A card held near the top or bottom of that
// scroller drives it too, otherwise a card at the foot of a long column can never be carried to
// the top of it.
//
// <body> must be a candidate too: public/index.css gives html and body `overflow-x: hidden` and a
// fixed height, which makes body, not the document, the element that scrolls the admin page. A walk
// that stopped short of body fell through to <html>, which never moves, so a card held at the top
// or bottom edge scrolled nothing. Body's overflow is only its own while <html>'s is not `visible`;
// otherwise it is handed to the viewport and body.scrollTop does nothing.
function findVerticalScroller(start: HTMLElement | null, doc: Document): HTMLElement {
    const view = doc.defaultView;
    const bodyOwnsOverflow = view?.getComputedStyle(doc.documentElement).overflowY !== "visible";
    let el = start?.parentElement ?? null;
    while (el !== null && el !== doc.documentElement) {
        if (el === doc.body && !bodyOwnsOverflow) break;
        const overflowY = view?.getComputedStyle(el).overflowY;
        if ((overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight) return el;
        el = el.parentElement;
    }
    return doc.scrollingElement instanceof HTMLElement ? doc.scrollingElement : doc.documentElement;
}

export interface UseCardDragOptions {
    onDrop: (input: { cardId: number; targetStatus: TaskCardStatus; targetIndex: number }) => void;
    dragThresholdPx?: number; // default 8
    longPressMs?: number; // default 250; touch only
    containerDocument?: Document; // defaults to `document`; test-only override
}

export interface CardDragHandlers {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: React.PointerEvent<HTMLElement>) => void;
    onClick: (event: React.MouseEvent<HTMLElement>) => void; // replaces the card's own onClick wiring
    style: React.CSSProperties; // only while this card is the active drag; its transform is written straight to the DOM
    isDragging: boolean;
}

export interface UseCardDragResult {
    getDragHandlers: (card: TaskCard, onCardClick: (card: TaskCard) => void) => CardDragHandlers;
    // Live drop-position preview while a card is actively being dragged (post long-press/threshold
    // — never during the pre-drag candidate phase). Null whenever nothing is being dragged, or the
    // pointer isn't over any column.
    dropTarget: DropTarget | null;
}

interface DragState {
    pointerId: number;
    cardId: number;
    sourceStatus: TaskCardStatus;
    startX: number;
    startY: number;
    dragging: boolean;
    // A long press lifts the card without moving it. If the finger is then released in place, the
    // gesture is still a tap — it must open the card rather than report a move it never made.
    moved: boolean;
    target: HTMLElement;
    isTouch: boolean;
    // Board scroll offset when the card was lifted. The card is a child of the scrolling content,
    // so without compensating for scroll it slides out from under the finger the moment edge
    // auto-scroll kicks in — which looks exactly like "the card won't come with me".
    startScrollLeft: number;
    // Same compensation for the vertical scroller, which carries the card along as it scrolls.
    verticalScroller: HTMLElement | null;
    startScrollTop: number;
    // The card keeps its place in the column while it is carried, so a drop placeholder opening
    // above it pushes it down. Its layout position at lift time lets that push be cancelled out.
    startOffsetTop: number;
}

function toRect(domRect: DOMRect): Rect {
    return { top: domRect.top, bottom: domRect.bottom, left: domRect.left, right: domRect.right };
}

// A `pointerdown` that originates on an interactive control nested inside the card (the
// three-dots menu's `IconButton`, which MUI always renders as a native `<button>`, or a clickable
// link chip rendered as an `<a href>` — see TaskDescriptionBlocks.tsx's `LinkRow`) must never be
// allowed to start a drag candidate. Per Pointer Events Level 3, `setPointerCapture` on the card
// would otherwise retarget the trailing `click` to the card, so the control's own
// `onClick`/`stopPropagation` may never run on a real browser — see review-feedback-ST5.md
// Issue 2 and review-feedback-D.md Issue 1 (the link chip is exactly this bug one control later).
// `target instanceof Element` narrows the DOM `EventTarget` union without a cast.
//
// That alone misses the menu the button OPENS: MUI's `Menu` (and its `Modal` backdrop) is
// rendered via `ReactDOM` portal into `document.body`, so it is a React-tree descendant of the
// card (React dispatches synthetic events along the FIBER tree) while being a real-DOM sibling of
// it, outside `document.body`'s card subtree. Its `MenuItem`s (`<li role="menuitem">`) and the
// backdrop (`<div class="MuiBackdrop-root">`) therefore still bubble into this card's
// `onPointerDown` and would still take pointer capture, reopening the same click-retargeting bug
// one step later in the gesture — see review-feedback-ST5.md iteration 2 Issue 1. Guarding by
// real DOM containment (rather than matching portal-specific tags/roles/classes, which would be
// fragile to a MUI version bump) catches every portalled surface — menu items, the menu's
// paper/list, the backdrop, and any future portalled child — in one condition, while still
// allowing every genuine in-card grab, since everything actually rendered inside the card IS a
// DOM descendant of it.
function isInteractiveTarget(event: React.PointerEvent<HTMLElement>): boolean {
    const target = event.target;
    if (!(target instanceof Element)) return false;
    if (target.closest("button") !== null) return true;
    if (target.closest("a[href]") !== null) return true;
    return !event.currentTarget.contains(target);
}

// DOM glue: reads live geometry off the already-rendered DOM structure
// (`[data-column-status]` columns, `[data-card-id]` cards). Intentionally not part of the pure
// `dragOrdering.ts` module — see task-spec-ST5.md §6.4.
function readColumnGeometry(containerDocument: Document): ColumnGeometry[] {
    const columnElements = Array.from(containerDocument.querySelectorAll<HTMLElement>("[data-column-status]"));
    return columnElements.map(columnEl => {
        // DOM attributes are always `string | null`; cast is safe because this attribute is only
        // ever written by TaskColumn with a literal TaskCardStatus value (see TaskColumn.tsx).
        const status = columnEl.getAttribute("data-column-status") as TaskCardStatus;
        const cardElements = Array.from(columnEl.querySelectorAll<HTMLElement>("[data-card-id]"));
        const cardRects = cardElements.map(cardEl => ({
            id: Number(cardEl.getAttribute("data-card-id")),
            rect: toRect(cardEl.getBoundingClientRect()),
        }));
        return { status, rect: toRect(columnEl.getBoundingClientRect()), cardRects };
    });
}

// The scrollLeft at which the next column (in `step`'s direction) sits at the board's start, if
// this step would reach or pass it. Null on a wide board, where several columns are in view.
function columnStartWithinStep(scroller: HTMLElement, step: number): number | null {
    const board = scroller.getBoundingClientRect();
    const starts = Array.from(scroller.querySelectorAll<HTMLElement>("[data-column-status]"))
        .map(column => column.getBoundingClientRect())
        .filter(rect => rect.width > board.width / 2)
        .map(rect => rect.left - board.left)
        .filter(distance => Math.abs(distance) > 1 && distance * step > 0 && Math.abs(distance) <= Math.abs(step));
    return starts.length > 0 ? scroller.scrollLeft + starts[0] : null;
}

export function useCardDrag(options: UseCardDragOptions): UseCardDragResult {
    const {
        onDrop,
        dragThresholdPx = DEFAULT_DRAG_THRESHOLD_PX,
        longPressMs = DEFAULT_LONG_PRESS_MS,
        containerDocument = document,
    } = options;

    // Only one drag can be active at a time, so a single mutable slot (not per-card) tracks it.
    // Kept as a ref, not state, because the pointerdown->threshold bookkeeping must not trigger
    // re-renders on every pixel of sub-threshold jitter.
    const dragStateRef = useRef<DragState | null>(null);

    // The cardId of the gesture that JUST finished dragging, so the subsequent native `click`
    // event on that same card can be told apart from a genuine tap. Cleared as soon as read.
    const justDraggedCardIdRef = useRef<number | null>(null);

    // Last pointer position, so the drag visual can be recomputed by the auto-scroll ticker while
    // the finger is held perfectly still at the board's edge.
    const lastPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

    const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const edgeScrollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    // Signed px per tick; 0 when the card is not near the left or right edge.
    const edgeScrollHorizontalStepRef = useRef(0);
    const columnPauseTicksRef = useRef(0);
    // Signed px per tick; 0 when the card is not near the top or bottom edge.
    const edgeScrollVerticalStepRef = useRef(0);

    // Which card is lifted. Its position is NOT state: it changes on every pointermove and scroll
    // tick, and re-rendering the whole board that often made the card stutter on a phone.
    const [activeCardId, setActiveCardId] = useState<number | null>(null);

    // Live drop-position preview (the placeholder gap TaskColumn renders). rAF-throttled: a raw
    // pointermove firing this would mean a full DOM geometry read (readColumnGeometry) on every
    // event, far more expensive than applyDragVisual's pure arithmetic.
    const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
    const dropTargetRafIdRef = useRef<number | null>(null);
    // Tracks "a frame is pending" independently of the id assignment below: `requestAnimationFrame`
    // always resolves asynchronously in a real browser, but setting this flag BEFORE the call (not
    // relying on the returned id) keeps the guard correct even if a callback ever ran synchronously
    // (e.g. under a test mock) — otherwise the id assignment below would overwrite whatever the
    // callback already reset, wedging this scheduler into never firing again for the rest of the drag.
    const dropTargetFramePendingRef = useRef(false);

    const cancelDropTargetRaf = useCallback((): void => {
        dropTargetFramePendingRef.current = false;
        if (dropTargetRafIdRef.current !== null) {
            cancelAnimationFrame(dropTargetRafIdRef.current);
            dropTargetRafIdRef.current = null;
        }
    }, []);

    // Reads the latest known pointer position at the time the frame actually runs, not the
    // position when it was scheduled — so a burst of pointermoves between frames only costs one
    // geometry read, using the freshest point.
    const scheduleDropTargetUpdate = useCallback((): void => {
        if (dropTargetFramePendingRef.current) return;
        dropTargetFramePendingRef.current = true;
        dropTargetRafIdRef.current = requestAnimationFrame(() => {
            dropTargetFramePendingRef.current = false;
            dropTargetRafIdRef.current = null;
            const state = dragStateRef.current;
            if (!state || !state.dragging) return;
            const columns = readColumnGeometry(containerDocument);
            const target = resolveDropTarget(columns, lastPointRef.current, state.cardId);
            setDropTarget(prev =>
                prev?.status === target?.status && prev?.index === target?.index ? prev : target
            );
        });
    }, [containerDocument]);

    // Touch scrolling is NOT disabled up front. A card that permanently declares
    // `touch-action: none` makes the whole board unscrollable on a phone, since the cards cover
    // the column. Instead the page scrolls normally until a long-press promotes the gesture to a
    // drag, at which point this non-passive listener suppresses scrolling for the rest of it.
    // `touch-action` cannot do that job: it is latched when the gesture starts, so flipping it
    // mid-gesture has no effect on the in-flight touch.
    const blockTouchScrollRef = useRef<((event: TouchEvent) => void) | null>(null);

    const stopBlockingTouchScroll = useCallback((): void => {
        if (blockTouchScrollRef.current) {
            containerDocument.removeEventListener("touchmove", blockTouchScrollRef.current);
            blockTouchScrollRef.current = null;
        }
    }, [containerDocument]);

    const startBlockingTouchScroll = useCallback((): void => {
        if (blockTouchScrollRef.current) return;
        const handler = (event: TouchEvent): void => {
            if (event.cancelable) event.preventDefault();
        };
        blockTouchScrollRef.current = handler;
        containerDocument.addEventListener("touchmove", handler, { passive: false });
    }, [containerDocument]);

    const applyDragVisual = useCallback((): void => {
        const state = dragStateRef.current;
        if (!state || !state.dragging) return;
        const scroller = containerDocument.querySelector<HTMLElement>(BOARD_SCROLLER_SELECTOR);
        const scrolled = scroller ? scroller.scrollLeft - state.startScrollLeft : 0;
        const scrolledY = state.verticalScroller ? state.verticalScroller.scrollTop - state.startScrollTop : 0;
        const pushed = state.target.offsetTop - state.startOffsetTop;
        const dx = lastPointRef.current.x - state.startX + scrolled;
        const dy = lastPointRef.current.y - state.startY + scrolledY - pushed;
        state.target.style.transform = `translate(${dx}px, ${dy}px) rotate(2deg) scale(1.02)`;
    }, [containerDocument]);

    // The placeholder has just moved the card's place in the column: correct it before the paint.
    useLayoutEffect(() => {
        applyDragVisual();
    }, [dropTarget, applyDragVisual]);

    const stopEdgeScroll = useCallback((): void => {
        edgeScrollHorizontalStepRef.current = 0;
        columnPauseTicksRef.current = 0;
        edgeScrollVerticalStepRef.current = 0;
        if (edgeScrollTimerRef.current !== null) {
            clearInterval(edgeScrollTimerRef.current);
            edgeScrollTimerRef.current = null;
        }
        const scroller = containerDocument.querySelector<HTMLElement>(BOARD_SCROLLER_SELECTOR);
        if (scroller) scroller.style.scrollSnapType = "";
    }, [containerDocument]);

    const startEdgeScroll = useCallback((): void => {
        if (edgeScrollTimerRef.current !== null) return;
        // Scroll snapping fights an in-progress auto-scroll: each programmatic nudge is pulled back
        // to the nearest column start, so the board never actually reaches the next column while a
        // card is held at the edge. Suspend it for the duration of the drag and restore it after.
        const scroller = containerDocument.querySelector<HTMLElement>(BOARD_SCROLLER_SELECTOR);
        if (scroller) scroller.style.scrollSnapType = "none";
        edgeScrollTimerRef.current = setInterval(() => {
            const horizontalStep = edgeScrollHorizontalStepRef.current;
            const verticalStep = edgeScrollVerticalStepRef.current;
            if (horizontalStep === 0 && verticalStep === 0) return;
            if (horizontalStep !== 0 && columnPauseTicksRef.current > 0) {
                columnPauseTicksRef.current -= 1;
            } else if (horizontalStep !== 0) {
                const target = containerDocument.querySelector<HTMLElement>(BOARD_SCROLLER_SELECTOR);
                if (target) {
                    const columnStart = columnStartWithinStep(target, horizontalStep);
                    if (columnStart !== null) columnPauseTicksRef.current = COLUMN_PAUSE_TICKS;
                    target.scrollLeft = columnStart ?? target.scrollLeft + horizontalStep;
                }
            }
            const verticalScroller = dragStateRef.current?.verticalScroller;
            if (verticalStep !== 0 && verticalScroller) {
                verticalScroller.scrollTop += verticalStep;
            }
            applyDragVisual();
            // Scrolling moves the columns under a still finger, so the drop preview must follow.
            scheduleDropTargetUpdate();
        }, EDGE_SCROLL_INTERVAL_MS);
    }, [containerDocument, applyDragVisual, scheduleDropTargetUpdate]);

    const cancelLongPress = useCallback((): void => {
        if (longPressTimerRef.current !== null) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
    }, []);

    // A gesture in flight when the board unmounts would otherwise leave the document-level
    // touchmove blocker and the auto-scroll interval running forever.
    useEffect(() => {
        return (): void => {
            cancelLongPress();
            stopEdgeScroll();
            stopBlockingTouchScroll();
            cancelDropTargetRaf();
        };
    }, [cancelLongPress, stopEdgeScroll, stopBlockingTouchScroll, cancelDropTargetRaf]);

    const getDragHandlers = useCallback(
        (card: TaskCard, onCardClick: (card: TaskCard) => void): CardDragHandlers => {
            const beginDragging = (state: DragState): void => {
                const scroller = containerDocument.querySelector<HTMLElement>(BOARD_SCROLLER_SELECTOR);
                state.startScrollLeft = scroller ? scroller.scrollLeft : 0;
                state.verticalScroller = findVerticalScroller(scroller ?? state.target, containerDocument);
                state.startScrollTop = state.verticalScroller.scrollTop;
                state.startOffsetTop = state.target.offsetTop;
                state.dragging = true;
                setActiveCardId(state.cardId);
                if (state.isTouch) startBlockingTouchScroll();
                startEdgeScroll();
                applyDragVisual();
                scheduleDropTargetUpdate();
            };

            const onPointerDown = (event: React.PointerEvent<HTMLElement>): void => {
                // A new gesture is starting: any suppression flag left behind by a PREVIOUS drag on
                // this (or any) card is now stale. On touch, a real drag produces no trailing `click`
                // at all, so without this the flag would otherwise survive to swallow the very next,
                // unrelated tap — see review-feedback-ST5.md Issue 1. Clearing it here, unconditionally
                // and before any early return below, scopes the flag to "at most until the next
                // gesture begins" instead of "until some click eventually happens".
                justDraggedCardIdRef.current = null;

                if (event.button !== 0) return; // ignore non-primary mouse button
                if (isInteractiveTarget(event)) return; // let interactive controls AND portalled surfaces they open (e.g. the three-dots menu button, its MenuItems, the modal backdrop, a description link chip) handle their own click — never start a drag candidate or take capture for them, see Issue 2 / iteration-2 Issue 1 / review-feedback-D.md Issue 1
                if (dragStateRef.current !== null) return; // a drag is already tracked (e.g. multi-touch)

                const target = event.currentTarget;
                const state: DragState = {
                    pointerId: event.pointerId,
                    cardId: card.id,
                    sourceStatus: card.status,
                    startX: event.clientX,
                    startY: event.clientY,
                    dragging: false,
                    moved: false,
                    target,
                    isTouch: event.pointerType === "touch",
                    startScrollLeft: 0,
                    verticalScroller: null,
                    startScrollTop: 0,
                    startOffsetTop: 0,
                };
                dragStateRef.current = state;
                lastPointRef.current = { x: event.clientX, y: event.clientY };
                try {
                    target.setPointerCapture(event.pointerId);
                } catch (err) {
                    // Non-fatal: a rejected capture must not leave dragStateRef stuck, or
                    // onPointerDown's re-entry guard would refuse every future drag — Issue 3.
                    dragStateRef.current = null;
                    logger.warn("setPointerCapture failed:", err);
                    return;
                }

                // Touch lifts the card on a long press instead of on movement, so that an ordinary
                // swipe over a card still scrolls the board. A mouse keeps the movement threshold:
                // there is no scroll gesture to disambiguate from.
                if (state.isTouch) {
                    longPressTimerRef.current = setTimeout(() => {
                        longPressTimerRef.current = null;
                        const current = dragStateRef.current;
                        if (current === state && !current.dragging) beginDragging(current);
                    }, longPressMs);
                }
            };

            const updateVerticalEdgeScrollStep = (clientY: number): void => {
                const verticalScroller = dragStateRef.current?.verticalScroller;
                if (!verticalScroller) {
                    edgeScrollVerticalStepRef.current = 0;
                    return;
                }
                // The page's own element spans the whole document, so its visible band is the viewport.
                const viewportHeight = containerDocument.defaultView?.innerHeight ?? 0;
                const isPage = verticalScroller === containerDocument.scrollingElement
                    || verticalScroller === containerDocument.documentElement;
                const rect = verticalScroller.getBoundingClientRect();
                const top = isPage ? 0 : Math.max(0, rect.top);
                const bottom = isPage ? viewportHeight : Math.min(viewportHeight, rect.bottom);
                const zone = Math.min(
                    VERTICAL_ZONE_MAX_PX,
                    Math.max(VERTICAL_ZONE_MIN_PX, viewportHeight * VERTICAL_ZONE_VIEWPORT_RATIO),
                );
                const stepFor = (depth: number): number =>
                    VERTICAL_MIN_STEP_PX
                    + (VERTICAL_MAX_STEP_PX - VERTICAL_MIN_STEP_PX) * (Math.min(Math.max(depth, 0), zone) / zone);
                if (clientY > bottom - zone) edgeScrollVerticalStepRef.current = stepFor(clientY - (bottom - zone));
                else if (clientY < top + zone) edgeScrollVerticalStepRef.current = -stepFor(top + zone - clientY);
                else edgeScrollVerticalStepRef.current = 0;
            };

            const horizontalEdgeStep = (clientX: number): number => {
                const state = dragStateRef.current;
                const scroller = containerDocument.querySelector<HTMLElement>(BOARD_SCROLLER_SELECTOR);
                if (!state || !scroller) return 0;
                const rect = scroller.getBoundingClientRect();
                const zone = Math.min(EDGE_SCROLL_ZONE_MAX_PX, rect.width * EDGE_SCROLL_ZONE_BOARD_RATIO);
                const travel = clientX - state.startX;
                const stepFor = (depth: number): number =>
                    EDGE_SCROLL_MIN_STEP_PX
                    + (EDGE_SCROLL_MAX_STEP_PX - EDGE_SCROLL_MIN_STEP_PX) * Math.min(depth / zone, 1);
                const rightDepth = clientX - (rect.right - zone);
                if (rightDepth > 0 && travel >= EDGE_SCROLL_MIN_TRAVEL_PX) return stepFor(rightDepth);
                const leftDepth = rect.left + zone - clientX;
                if (leftDepth > 0 && travel <= -EDGE_SCROLL_MIN_TRAVEL_PX) return -stepFor(leftDepth);
                return 0;
            };

            const updateHorizontalEdgeScrollStep = (clientX: number): void => {
                const step = horizontalEdgeStep(clientX);
                // Leaving the edge or turning back is a new request to scroll: do not sit out the pause.
                if (Math.sign(step) !== Math.sign(edgeScrollHorizontalStepRef.current)) columnPauseTicksRef.current = 0;
                edgeScrollHorizontalStepRef.current = step;
            };

            const onPointerMove = (event: React.PointerEvent<HTMLElement>): void => {
                const state = dragStateRef.current;
                if (!state || state.pointerId !== event.pointerId) return;

                const dx = event.clientX - state.startX;
                const dy = event.clientY - state.startY;

                if (!state.dragging) {
                    const distance = Math.hypot(dx, dy);
                    if (distance < dragThresholdPx) return;

                    if (state.isTouch) {
                        // Moved before the long press completed: this is a scroll, not a drag.
                        // Abandon the candidate and hand the gesture back to the browser — nothing
                        // has blocked scrolling yet, so the board scrolls as the user expects.
                        cancelLongPress();
                        dragStateRef.current = null;
                        try {
                            state.target.releasePointerCapture(event.pointerId);
                        } catch (err) {
                            logger.warn("releasePointerCapture failed (pointer already inactive):", err);
                        }
                        return;
                    }

                    lastPointRef.current = { x: event.clientX, y: event.clientY };
                    beginDragging(state);
                }

                // Safe to preventDefault: for touch the document-level non-passive blocker installed
                // at lift time already owns the gesture; for mouse there is no scroll to cancel.
                event.preventDefault();
                state.moved = true;
                lastPointRef.current = { x: event.clientX, y: event.clientY };
                updateHorizontalEdgeScrollStep(event.clientX);
                updateVerticalEdgeScrollStep(event.clientY);
                applyDragVisual();
                scheduleDropTargetUpdate();
            };

            const finishGesture = (event: React.PointerEvent<HTMLElement>): DragState | null => {
                const state = dragStateRef.current;
                if (!state || state.pointerId !== event.pointerId) return null;

                cancelLongPress();
                stopEdgeScroll();
                stopBlockingTouchScroll();
                cancelDropTargetRaf();

                // Clear the tracked state BEFORE attempting to release capture, and independently of
                // whether that release succeeds. `releasePointerCapture` is specified to throw once the
                // pointer is no longer active (reachable via `pointercancel`, or a card that unmounts
                // mid-drag), and `onPointerDown`'s re-entry guard refuses every new drag while this ref
                // is non-null — a thrown release must never be allowed to wedge dragging board-wide
                // until reload. See review-feedback-ST5.md Issue 3.
                dragStateRef.current = null;
                state.target.style.transform = "";
                try {
                    state.target.releasePointerCapture(event.pointerId);
                } catch (err) {
                    logger.warn("releasePointerCapture failed (pointer already inactive):", err);
                }
                return state;
            };

            const onPointerUp = (event: React.PointerEvent<HTMLElement>): void => {
                const state = finishGesture(event);
                if (!state) return;

                if (!state.dragging || !state.moved) {
                    // A tap — including a long press released without moving. Leave the browser's own
                    // subsequent `click` event to fire onClick normally, and report no move.
                    setActiveCardId(null);
                    setDropTarget(null);
                    return;
                }

                justDraggedCardIdRef.current = state.cardId;
                setActiveCardId(null);
                setDropTarget(null);

                const columns = readColumnGeometry(containerDocument);
                const point = { x: event.clientX, y: event.clientY };
                const finalTarget = resolveDropTarget(columns, point, state.cardId);
                if (finalTarget) {
                    onDrop({ cardId: state.cardId, targetStatus: finalTarget.status, targetIndex: finalTarget.index });
                }
            };

            const onPointerCancel = (event: React.PointerEvent<HTMLElement>): void => {
                finishGesture(event);
                setActiveCardId(null);
                setDropTarget(null);
            };

            const onClick = (event: React.MouseEvent<HTMLElement>): void => {
                if (justDraggedCardIdRef.current === card.id) {
                    justDraggedCardIdRef.current = null;
                    return; // a real drag just completed on this card — swallow the trailing click
                }
                onCardClick(card);
            };

            const isActiveDragCard = activeCardId === card.id;
            const style: React.CSSProperties = isActiveDragCard
                ? {
                      touchAction: "none",
                      // The card's own `transform` transition would make it trail 140ms behind the
                      // finger and lurch on every scroll step.
                      transition: "box-shadow 140ms ease",
                      zIndex: 1000,
                      opacity: 0.92,
                      cursor: "grabbing",
                  }
                : {};

            return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onClick, style, isDragging: isActiveDragCard };
        },
        [
            activeCardId,
            containerDocument,
            dragThresholdPx,
            longPressMs,
            onDrop,
            applyDragVisual,
            cancelLongPress,
            startBlockingTouchScroll,
            stopBlockingTouchScroll,
            startEdgeScroll,
            stopEdgeScroll,
            scheduleDropTargetUpdate,
            cancelDropTargetRaf,
        ]
    );

    return { getDragHandlers, dropTarget };
}
