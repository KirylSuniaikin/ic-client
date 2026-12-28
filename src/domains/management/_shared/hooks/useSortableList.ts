import React, { useCallback, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { moveItem, moveItemTo, orderByIds } from "../utils/listOrder";
import { EDGE_SCROLL_TICK_MS, clampOffset, dropIndex, edgeScrollStep, rowShift } from "../utils/sortableGeometry";
import type { RowBox } from "../utils/sortableGeometry";

/*
 * Drag-and-drop for an ordered list: pointer events (so mouse, touch and pen all work) and the arrow
 * keys, with no library.
 *
 * React is kept out of the drag itself. A product row is about a dozen MUI elements and a category
 * holds 40+ of them, so re-rendering the list on every pointer move would stutter on a tablet. While a
 * row is carried, the hook writes inline transforms on the row elements it registered; React state
 * changes only when a move ends.
 *
 * The scroll-parent finder below deliberately repeats the task board's (useCardDrag): the board's is
 * private to it and stays untouched, and one shared helper is a later refactor.
 */

export interface UseSortableListOptions<T> {
    items: readonly T[];
    getId: (item: T) => number;
    /** Every id in the wanted order, called once per finished move. A promise keeps that order on screen and locks the handles until it settles. */
    onReorder: (ids: number[]) => Promise<void> | void;
    /** Gets a rejection (or a synchronous throw) of onReorder, after the list is put back. */
    onError?: (failure: unknown) => void;
    /** Locks every handle and cancels a drag in progress. */
    disabled?: boolean;
}

export interface SortableHandleProps {
    buttonRef: (element: HTMLButtonElement | null) => void; // not `ref`: React 18 strips `ref` from function-component props
    disabled: boolean;
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: React.PointerEvent<HTMLElement>) => void;
    onLostPointerCapture: (event: React.PointerEvent<HTMLElement>) => void;
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
}

/** Makes the whole row a handle: a mouse carries it once it has moved a little, a finger after a short press. */
export interface SortableRowProps {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: React.PointerEvent<HTMLElement>) => void;
    onLostPointerCapture: (event: React.PointerEvent<HTMLElement>) => void;
    onClickCapture: (event: React.MouseEvent<HTMLElement>) => void;
    onDragStart: (event: React.DragEvent<HTMLElement>) => void;
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => void;
}

export interface UseSortableListResult<T> {
    /** Display order: the pending order while a move settles, else `items`. */
    items: readonly T[];
    /** A move is settling; every handle is disabled. */
    reordering: boolean;
    /** Callback ref for the row element of `id` (stable per id). */
    rowRef: (id: number) => (element: HTMLElement | null) => void;
    handleProps: (id: number) => SortableHandleProps;
    /** Goes on the element that has `rowRef`. */
    rowProps: (id: number) => SortableRowProps;
}

// The same feel as the task board's cards (useCardDrag).
const ROW_DRAG_THRESHOLD_PX = 8;
const ROW_LONG_PRESS_MS = 250;
// A press on one of these is for the control itself: typing, toggling, following a link.
const ROW_CONTROLS_SELECTOR = "input, textarea, select, label, a[href]";

// The carried row, raised above its neighbours.
const LIFT_STYLES: ReadonlyArray<readonly [string, string]> = [
    ["position", "relative"],
    ["z-index", "2"],
    ["background-color", "#fff"],
    ["box-shadow", "0 2px 12px rgba(0,0,0,0.08)"], // DESIGN.md card elevation
];
// The rows it passes slide aside rather than jump.
const SHIFT_TRANSITION = "transform 150ms ease";
// Everything a drag writes inline on a row, so that removing all of it is what ends a drag visually.
const DRAG_STYLE_PROPERTIES = [...LIFT_STYLES.map(([property]) => property), "transition", "transform"];

interface DragSession {
    pointerId: number;
    /** Where the pointer is captured; released when the drag ends. */
    handle: HTMLElement;
    from: number;
    /** The display order the drag began on. A change of it cancels the drag, so it is also the order at the drop. */
    ids: number[];
    /** Measured once at the start: rows only ever move by transform, so these stay true. */
    rows: RowBox[];
    elements: HTMLElement[];
    /** The transform last written to each row, so a move rewrites only the rows that changed. */
    written: string[];
    scroller: HTMLElement;
    startY: number;
    startScrollTop: number;
    lastY: number;
    /** Pixels the edge auto-scroll moves per tick; 0 away from the edges. */
    step: number;
    /** The pointer has moved since the row was lifted, so the click that follows the release is not a tap. */
    moved: boolean;
    /** Stops the auto-scroll tick and the document and scroll listeners. */
    stop: () => void;
}

function blockTouchScroll(event: TouchEvent): void {
    if (event.cancelable) event.preventDefault();
}

/** One ref callback per id and the elements they hold, so a re-render never detaches and re-attaches a row. */
interface RefRegistry<E extends HTMLElement> {
    elements: Map<number, E>;
    refFor: (id: number) => (element: E | null) => void;
}

function createRefRegistry<E extends HTMLElement>(): RefRegistry<E> {
    const elements = new Map<number, E>();
    const callbacks = new Map<number, (element: E | null) => void>();
    const refFor = (id: number): ((element: E | null) => void) => {
        const existing = callbacks.get(id);
        if (existing !== undefined) return existing;
        const created = (element: E | null): void => {
            if (element !== null) {
                elements.set(id, element);
                return;
            }
            elements.delete(id);
            // Only its own entry: a re-keyed row detaches the old callback after the new one is cached.
            if (callbacks.get(id) === created) callbacks.delete(id);
        };
        callbacks.set(id, created);
        return created;
    };
    return { elements, refFor };
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
    return typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";
}

// The scroller of a list: the nearest ancestor that scrolls vertically, else the page.
//
// <body> is a candidate only while <html>'s overflow is not `visible`: otherwise body's overflow is
// handed to the viewport and body.scrollTop does nothing. The admin lists sit in a MUI Dialog or
// Drawer Paper, which is what this finds; the page itself is the fallback.
function findVerticalScroller(row: HTMLElement): HTMLElement {
    const bodyOwnsOverflow = window.getComputedStyle(document.documentElement).overflowY !== "visible";
    let element = row.parentElement;
    while (element !== null && element !== document.documentElement) {
        if (element === document.body && !bodyOwnsOverflow) break;
        const { overflowY } = window.getComputedStyle(element);
        if ((overflowY === "auto" || overflowY === "scroll") && element.scrollHeight > element.clientHeight) return element;
        element = element.parentElement;
    }
    return document.scrollingElement instanceof HTMLElement ? document.scrollingElement : document.documentElement;
}

function isPage(scroller: HTMLElement): boolean {
    return scroller === document.scrollingElement || scroller === document.documentElement;
}

/** The part of the scroller that is on screen, which is where the pointer can be near its edge. */
function visibleBand(scroller: HTMLElement): { top: number; bottom: number } {
    if (isPage(scroller)) return { top: 0, bottom: window.innerHeight };
    const rect = scroller.getBoundingClientRect();
    return { top: Math.max(0, rect.top), bottom: Math.min(window.innerHeight, rect.bottom) };
}

function translateY(pixels: number): string {
    // Rounded so a float such as 1e-13 never reaches the stylesheet in exponent notation.
    return `translateY(${Math.round(pixels * 100) / 100}px)`;
}

function clearDragStyles(elements: readonly HTMLElement[]): void {
    for (const element of elements) {
        for (const property of DRAG_STYLE_PROPERTIES) element.style.removeProperty(property);
    }
}

/** Where the carried row is, and the place it would take, for a pointer at `clientY`. */
function placement(session: DragSession, clientY: number): { offset: number; to: number } {
    // The row sits in the scrolling content, so it slides away from a pointer that is standing still.
    const travelled = clientY - session.startY + (session.scroller.scrollTop - session.startScrollTop);
    const offset = clampOffset(session.rows, session.from, travelled);
    return { offset, to: dropIndex(session.rows, session.from, offset) };
}

/** Puts the carried row under the pointer and opens the gap for it; rewrites only what changed. */
function reposition(session: DragSession): void {
    const { offset, to } = placement(session, session.lastY);
    session.elements.forEach((element, index) => {
        const shift = index === session.from ? offset : rowShift(session.rows, session.from, to, index);
        const transform = index !== session.from && shift === 0 ? "" : translateY(shift);
        if (session.written[index] === transform) return;
        session.written[index] = transform;
        element.style.transform = transform;
    });
    const band = visibleBand(session.scroller);
    session.step = edgeScrollStep(session.lastY, band.top, band.bottom);
}

/** One tick of the edge auto-scroll. The carried row follows, because the scroll moves it under the pointer. */
function scrollByStep(session: DragSession): void {
    if (session.step === 0) return;
    const { scroller } = session;
    const before = scroller.scrollTop;
    const last = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const target = Math.min(last, Math.max(0, before + session.step));
    if (target === before) return;
    scroller.scrollTop = target;
    reposition(session);
}

function liftRows(elements: readonly HTMLElement[], from: number): void {
    elements.forEach((element, index) => {
        if (index !== from) {
            element.style.setProperty("transition", SHIFT_TRANSITION);
            return;
        }
        for (const [property, value] of LIFT_STYLES) element.style.setProperty(property, value);
    });
}

export function useSortableList<T>({
    items,
    getId,
    onReorder,
    onError,
    disabled = false,
}: UseSortableListOptions<T>): UseSortableListResult<T> {
    const [pending, setPending] = useState<number[] | null>(null);
    // A drop that hands nothing back changes no state of its own, yet the rows' inline styles are
    // removed in the layout effect of the commit that follows it. This guarantees there is one.
    const [, commitAfterMove] = useReducer((count: number) => count + 1, 0);
    const [rowRegistry] = useState(() => createRefRegistry<HTMLElement>());
    const [handleRegistry] = useState(() => createRefRegistry<HTMLButtonElement>());

    const displayItems = useMemo<readonly T[]>(
        () => (pending === null ? items : orderByIds(items, pending, getId) ?? items),
        [items, pending, getId]
    );
    const ids = displayItems.map(getId);
    const idsKey = ids.join(",");
    const reordering = pending !== null;
    // A lone row has nowhere to go.
    const locked = disabled || reordering || ids.length < 2;

    // What the event handlers read, so they can stay the same functions from render to render.
    const latest = useRef({ ids, locked, onReorder, onError });
    const activeDrag = useRef<DragSession | null>(null);
    // The rows still carrying drag styles. A drop that moves a row keeps them until the commit that
    // shows the new order, so the rows never flash back to where they were.
    const styledRows = useRef<HTMLElement[] | null>(null);
    // Abandons a press on a row that has not become a drag yet; null when there is none.
    const dropPress = useRef<(() => void) | null>(null);
    // A row was just carried: the browser's trailing click must not open it.
    const swallowClick = useRef(false);
    const mounted = useRef(false);
    // The handle that gets focus back once its keyboard move has settled.
    const refocusId = useRef<number | null>(null);

    const clearStyles = useCallback((): void => {
        if (styledRows.current === null) return;
        clearDragStyles(styledRows.current);
        styledRows.current = null;
    }, []);

    // Stops the drag's listeners and timer and forgets it, and only then releases the pointer: a release
    // that throws (the pointer already gone) must never leave the drag registered, because that would
    // refuse every later drag.
    const endDrag = useCallback((session: DragSession): void => {
        if (activeDrag.current !== session) return;
        session.stop();
        activeDrag.current = null;
        try {
            session.handle.releasePointerCapture(session.pointerId);
        } catch (failure) {
            logger.warn("Sortable list: releasePointerCapture failed (the pointer is already inactive):", failure);
        }
    }, []);

    const cancelDrag = useCallback((): void => {
        const session = activeDrag.current;
        if (session === null) return;
        endDrag(session);
        clearStyles();
    }, [endDrag, clearStyles]);

    const reportFailure = useCallback((failure: unknown): void => {
        const handler = latest.current.onError;
        if (handler === undefined) {
            logger.warn("Sortable list: the reorder failed and nothing handles the error:", failure);
            return;
        }
        handler(failure);
    }, []);

    // Calls onReorder once, synchronously, so a parent's state update lands in the same batch as ours.
    const settle = useCallback(
        (newIds: number[], keyboardId: number | null): void => {
            if (keyboardId !== null) refocusId.current = keyboardId;
            let outcome: Promise<void> | void;
            try {
                outcome = latest.current.onReorder(newIds);
            } catch (failure) {
                reportFailure(failure);
                commitAfterMove();
                return;
            }
            if (!isPromiseLike(outcome)) {
                commitAfterMove();
                return;
            }
            setPending(newIds);
            outcome.then(
                () => {
                    if (mounted.current) setPending(null);
                },
                (failure: unknown) => {
                    if (!mounted.current) return;
                    // First, so a handler that throws cannot leave the list locked.
                    setPending(null);
                    reportFailure(failure);
                }
            );
        },
        [reportFailure]
    );

    const startDrag = useCallback(
        (id: number, handle: HTMLElement, pointerId: number, clientY: number): void => {
            const { ids: displayIds, locked: isLocked } = latest.current;
            if (isLocked || activeDrag.current !== null) return;
            const from = displayIds.indexOf(id);
            if (from === -1) return;

            const elements: HTMLElement[] = [];
            for (const rowId of displayIds) {
                const element = rowRegistry.elements.get(rowId);
                if (element === undefined) {
                    logger.warn(`Sortable list: row ${rowId} has no element, so the drag was not started`);
                    return;
                }
                elements.push(element);
            }
            const rows = elements.map((element): RowBox => {
                const { top, height } = element.getBoundingClientRect();
                return { top, height };
            });
            const scroller = findVerticalScroller(elements[from]);
            try {
                handle.setPointerCapture(pointerId);
            } catch (failure) {
                logger.warn("Sortable list: setPointerCapture failed, so the drag was not started:", failure);
                return;
            }

            liftRows(elements, from);
            styledRows.current = elements;

            const session: DragSession = {
                pointerId,
                handle,
                from,
                ids: displayIds,
                rows,
                elements,
                written: elements.map(() => ""),
                scroller,
                startY: clientY,
                startScrollTop: scroller.scrollTop,
                lastY: clientY,
                step: 0,
                moved: false,
                stop: () => undefined,
            };

            // This Escape is the drag's: it must not also close the Dialog or Drawer around the list.
            const onEscape = (keyEvent: KeyboardEvent): void => {
                if (keyEvent.key !== "Escape") return;
                keyEvent.preventDefault();
                keyEvent.stopPropagation();
                cancelDrag();
            };
            const onScroll = (): void => reposition(session);
            const scrollTarget: EventTarget = isPage(scroller) ? window : scroller;
            document.addEventListener("keydown", onEscape, true);
            scrollTarget.addEventListener("scroll", onScroll, { passive: true });
            const timer = setInterval(() => scrollByStep(session), EDGE_SCROLL_TICK_MS);
            session.stop = (): void => {
                clearInterval(timer);
                document.removeEventListener("keydown", onEscape, true);
                scrollTarget.removeEventListener("scroll", onScroll);
            };
            activeDrag.current = session;
        },
        [rowRegistry, cancelDrag]
    );

    // The grip sits inside a row that listens too, so each event belongs only to the element holding the pointer.
    const sessionOf = useCallback((event: React.PointerEvent<HTMLElement>): DragSession | null => {
        const session = activeDrag.current;
        return session !== null && event.pointerId === session.pointerId && event.currentTarget === session.handle ? session : null;
    }, []);

    const onPointerMove = useCallback((event: React.PointerEvent<HTMLElement>): void => {
        const session = sessionOf(event);
        if (session === null) return;
        event.preventDefault();
        session.moved = true;
        session.lastY = event.clientY;
        reposition(session);
    }, [sessionOf]);

    const onPointerUp = useCallback(
        (event: React.PointerEvent<HTMLElement>): void => {
            const session = sessionOf(event);
            if (session === null) return;
            swallowClick.current = session.moved;
            endDrag(session);
            const { to } = placement(session, event.clientY);
            if (to === session.from) {
                clearStyles();
                return;
            }
            settle(moveItemTo(session.ids, session.from, to), null);
        },
        [sessionOf, endDrag, clearStyles, settle]
    );

    // The browser took the pointer (pointercancel) or the capture was lost: the drag is over, unmoved.
    // A release of our own never gets here, since it clears the drag first.
    const onPointerLost = useCallback(
        (event: React.PointerEvent<HTMLElement>): void => {
            // Capturing a finger for the row takes it from the element it landed on, whose loss bubbles up to here.
            if (sessionOf(event) === null || event.target !== event.currentTarget) return;
            cancelDrag();
        },
        [sessionOf, cancelDrag]
    );

    const pressRow = useCallback(
        (id: number, event: React.PointerEvent<HTMLElement>): void => {
            swallowClick.current = false;
            // Already taken by the grip, or a second finger.
            if (latest.current.locked || activeDrag.current !== null || dropPress.current !== null) return;
            if (event.pointerType === "mouse" && event.button !== 0) return;
            const row = event.currentTarget;
            const { target, pointerId, clientX: startX, clientY: startY } = event;
            // A menu the row opened is portalled: inside the row for React, outside it on the page.
            if (!(target instanceof Element) || !row.contains(target) || target.closest(ROW_CONTROLS_SELECTOR) !== null) return;
            const isTouch = event.pointerType === "touch";

            const lift = (): void => {
                dropPress.current?.();
                startDrag(id, row, pointerId, startY);
                const session = activeDrag.current;
                if (session === null) return;
                window.getSelection()?.removeAllRanges();
                if (!isTouch) return;
                // `touch-action` is latched when the finger lands, so only this can stop the page from here on.
                document.addEventListener("touchmove", blockTouchScroll, { passive: false });
                const stop = session.stop;
                session.stop = (): void => {
                    stop();
                    document.removeEventListener("touchmove", blockTouchScroll);
                };
            };
            const onMove = (move: PointerEvent): void => {
                if (move.pointerId !== pointerId) return;
                if (Math.hypot(move.clientX - startX, move.clientY - startY) < ROW_DRAG_THRESHOLD_PX) return;
                if (isTouch) {
                    // Moved before the press was long enough: a swipe, which scrolls the page.
                    dropPress.current?.();
                    return;
                }
                lift();
                const session = activeDrag.current;
                if (session === null) return;
                session.moved = true;
                session.lastY = move.clientY;
                reposition(session);
            };
            const onEnd = (end: PointerEvent): void => {
                if (end.pointerId === pointerId) dropPress.current?.();
            };
            const timer = isTouch ? setTimeout(lift, ROW_LONG_PRESS_MS) : undefined;
            document.addEventListener("pointermove", onMove);
            document.addEventListener("pointerup", onEnd);
            document.addEventListener("pointercancel", onEnd);
            dropPress.current = (): void => {
                dropPress.current = null;
                clearTimeout(timer);
                document.removeEventListener("pointermove", onMove);
                document.removeEventListener("pointerup", onEnd);
                document.removeEventListener("pointercancel", onEnd);
            };
        },
        [startDrag]
    );

    const onRowClickCapture = useCallback((event: React.MouseEvent<HTMLElement>): void => {
        // A click from the keyboard has no detail and never trails a drag.
        if (!swallowClick.current || event.detail === 0) return;
        swallowClick.current = false;
        event.preventDefault();
        event.stopPropagation();
    }, []);

    // The browser's own image drag would take the pointer away from ours.
    const onRowDragStart = useCallback((event: React.DragEvent<HTMLElement>): void => event.preventDefault(), []);

    // A long press opens the browser's menu on Android, which would end the drag.
    const onRowContextMenu = useCallback((event: React.MouseEvent<HTMLElement>): void => {
        if (activeDrag.current !== null) event.preventDefault();
    }, []);

    const onArrowKey = useCallback(
        (id: number, event: React.KeyboardEvent<HTMLElement>): void => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            // Always, so the Dialog behind the handle does not scroll.
            event.preventDefault();
            const { ids: displayIds, locked: isLocked } = latest.current;
            if (isLocked || activeDrag.current !== null) return;
            const delta = event.key === "ArrowUp" ? -1 : 1;
            const index = displayIds.indexOf(id);
            const target = index + delta;
            if (index === -1 || target < 0 || target >= displayIds.length) return;
            settle(moveItem(displayIds, index, delta), id);
        },
        [settle]
    );

    useLayoutEffect(() => {
        latest.current = { ids, locked, onReorder, onError };
    });

    useLayoutEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            dropPress.current?.();
            cancelDrag();
        };
    }, [cancelDrag]);

    // The rows are no longer the ones the drag measured, or the owner can no longer drag them.
    useLayoutEffect(() => {
        cancelDrag();
    }, [cancelDrag, disabled, idsKey]);

    // A dropped row is in its new place now, still wearing the styles that showed it there.
    useLayoutEffect(() => {
        if (activeDrag.current === null) clearStyles();
    });

    // React may have moved the focused handle in the DOM, and a disabled button drops focus; the owner
    // should be able to press the arrow again. Not when focus went somewhere else meanwhile.
    useLayoutEffect(() => {
        const id = refocusId.current;
        if (id === null || pending !== null) return;
        refocusId.current = null;
        const handle = handleRegistry.elements.get(id);
        if (handle === undefined || handle.disabled) return;
        // An ancestor counts as "nowhere": the MUI Dialog every one of these lists sits in has a focus trap
        // that, once the moved handle has lost focus, polls and focuses the dialog container itself.
        const active = document.activeElement;
        if (active === null || active.contains(handle)) handle.focus();
    });

    const handleProps = (id: number): SortableHandleProps => ({
        buttonRef: handleRegistry.refFor(id),
        disabled: locked,
        onPointerDown: event => {
            if (event.pointerType === "mouse" && event.button !== 0) return;
            startDrag(id, event.currentTarget, event.pointerId, event.clientY);
        },
        onPointerMove,
        onPointerUp,
        onPointerCancel: onPointerLost,
        onLostPointerCapture: onPointerLost,
        onKeyDown: event => onArrowKey(id, event),
    });

    const rowProps = (id: number): SortableRowProps => ({
        onPointerDown: event => pressRow(id, event),
        onPointerMove,
        onPointerUp,
        onPointerCancel: onPointerLost,
        onLostPointerCapture: onPointerLost,
        onClickCapture: onRowClickCapture,
        onDragStart: onRowDragStart,
        onContextMenu: onRowContextMenu,
    });

    return { items: displayItems, reordering, rowRef: rowRegistry.refFor, handleProps, rowProps };
}
