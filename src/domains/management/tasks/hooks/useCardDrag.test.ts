// This is a .test.ts file driving a small .tsx test harness component defined inline below via
// React.createElement (no JSX) so the file can stay a plain .ts, matching this hook's own
// DOM-glue-only nature — the harness itself is intentionally minimal, per task-spec-ST5.md §11
// ("render a small local test harness ... rather than the full TaskBoardPanel").
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, fireEvent, screen, act } from "@testing-library/react";
import { useCardDrag } from "./useCardDrag";
import type { UseCardDragOptions } from "./useCardDrag";
import type { TaskCard, TaskCardStatus } from "../types";

// jsdom 16 (this project's test environment) implements `MouseEvent` but has no `PointerEvent`
// class at all. `@testing-library/dom`'s fireEvent.pointerDown/Move/Up/Cancel look up
// `window.PointerEvent` and silently fall back to constructing a bare `Event` when it's missing —
// and a bare `Event` does not carry `button`/`clientX`/`clientY`/`pointerId` at all (React's
// SyntheticEvent copies each of these straight off the native event with no default when absent),
// so the hook under test would never see real values and every gesture below would look like a
// no-op. Polyfilling a minimal `PointerEvent`, backed by jsdom's real `MouseEvent` (which DOES
// honor clientX/clientY/button from its init dict), is what lets these DOM-level pointer gestures
// actually reach the hook.
class PointerEventPolyfill extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;

    constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 0;
        // Drives the touch-vs-mouse branch: touch lifts a card on a long press, a mouse on movement.
        this.pointerType = params.pointerType ?? "";
    }
}

if (typeof window.PointerEvent === "undefined") {
    // This minimal polyfill only implements the fields this file actually drives
    // (button/clientX/clientY via MouseEvent, plus pointerId) rather than the full PointerEvent
    // spec surface (pressure/tiltX/twist/etc.) — acceptable because it exists solely to make
    // jsdom's missing Pointer Events support usable for `fireEvent.pointerX` in this test file.
    window.PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent;
}

type DropInput = { cardId: number; targetStatus: TaskCardStatus; targetIndex: number };

function makeCard(overrides: Partial<TaskCard> = {}): TaskCard {
    return {
        id: 1,
        title: "Card",
        description: null,
        priority: "GREEN",
        status: "BACKLOG",
        position: 0,
        assigneeId: 7,
        createdAt: "2026-08-12T10:00:00",
        updatedAt: "2026-08-12T10:00:00",
        deadline: null,
        hasImage: false,
        ...overrides,
    };
}

type RectLike = { top: number; bottom: number; left: number; right: number };

let rectTable: Record<string, RectLike>;

function Harness(props: {
    cards: TaskCard[];
    onDrop: UseCardDragOptions["onDrop"];
    onCardClick: (card: TaskCard) => void;
}): JSX.Element {
    const { cards, onDrop, onCardClick } = props;
    const { getDragHandlers, dropTarget } = useCardDrag({ onDrop });
    const statuses: TaskCardStatus[] = ["BACKLOG", "BLOCKED", "DOING", "DONE"];

    return React.createElement(
        "div",
        { "data-board-scroller": true, "data-testid": "board-scroller" },
        React.createElement(
            "div",
            { "data-testid": "drop-target" },
            dropTarget ? `${dropTarget.status}:${dropTarget.index}` : "none"
        ),
        statuses.map(status =>
            React.createElement(
                "div",
                { key: status, "data-column-status": status, "data-testid": `column-${status}` },
                cards
                    .filter(card => card.status === status)
                    .map(card => {
                        const handlers = getDragHandlers(card, onCardClick);
                        return React.createElement(
                            "div",
                            {
                                key: card.id,
                                "data-card-id": card.id,
                                "data-testid": `card-${card.id}`,
                                style: handlers.style,
                                onPointerDown: handlers.onPointerDown,
                                onPointerMove: handlers.onPointerMove,
                                onPointerUp: handlers.onPointerUp,
                                onPointerCancel: handlers.onPointerCancel,
                                onClick: handlers.onClick,
                            },
                            card.title
                        );
                    })
            )
        )
    );
}

beforeEach(() => {
    rectTable = {
        BACKLOG: { top: 0, bottom: 1000, left: 0, right: 300 },
        DOING: { top: 0, bottom: 1000, left: 310, right: 610 },
        DONE: { top: 0, bottom: 1000, left: 620, right: 920 },
        // Placed after the existing three so their already-assigned coordinates stay untouched.
        BLOCKED: { top: 0, bottom: 1000, left: 930, right: 1230 },
        "1": { top: 0, bottom: 100, left: 0, right: 300 },
        "2": { top: 100, bottom: 200, left: 0, right: 300 },
        "3": { top: 0, bottom: 100, left: 310, right: 610 },
    };

    jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
        this: Element
    ): DOMRect {
        const key = this.getAttribute("data-column-status") ?? this.getAttribute("data-card-id");
        const rect = key !== null ? rectTable[key] : undefined;
        const top = rect?.top ?? 0;
        const bottom = rect?.bottom ?? 0;
        const left = rect?.left ?? 0;
        const right = rect?.right ?? 0;
        return {
            top,
            bottom,
            left,
            right,
            width: right - left,
            height: bottom - top,
            x: left,
            y: top,
            toJSON: () => ({}),
        } as DOMRect;
    });

    // jsdom does not implement pointer capture at all — calling the real, absent method would throw.
    Element.prototype.setPointerCapture = jest.fn<void, [number]>();
    Element.prototype.releasePointerCapture = jest.fn<void, [number]>();

    // jsdom's real requestAnimationFrame schedules asynchronously in a way jest's fake timers do
    // not drive (jest.advanceTimersByTime does not flush it here). Running the callback
    // synchronously is safe for the hook's own dropTarget scheduling: lastPointRef/dragStateRef are
    // already updated by the time scheduleDropTargetUpdate() is called, so an immediate callback
    // sees the same values a real next-frame callback would.
    window.requestAnimationFrame = jest.fn<number, [FrameRequestCallback]>((cb: FrameRequestCallback): number => {
        cb(0);
        return 0;
    });
    window.cancelAnimationFrame = jest.fn<void, [number]>();
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("useCardDrag", () => {
    it("drag within a column reorders and calls onDrop with the same targetStatus", () => {
        const cards = [
            makeCard({ id: 1, status: "BACKLOG" }),
            makeCard({ id: 2, status: "BACKLOG" }),
        ];
        const onDrop = jest.fn<void, [DropInput]>();
        const onCardClick = jest.fn<void, [TaskCard]>();

        render(React.createElement(Harness, { cards, onDrop, onCardClick }));
        const card1 = screen.getByTestId("card-1");

        fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 1, clientX: 50, clientY: 250 });
        fireEvent.pointerUp(card1, { pointerId: 1, clientX: 50, clientY: 250 });

        expect(onDrop).toHaveBeenCalledWith({ cardId: 1, targetStatus: "BACKLOG", targetIndex: 1 });
    });

    it("drag across columns calls onDrop with the new targetStatus", () => {
        const cards = [
            makeCard({ id: 1, status: "BACKLOG" }),
            makeCard({ id: 3, status: "DOING" }),
        ];
        const onDrop = jest.fn<void, [DropInput]>();
        const onCardClick = jest.fn<void, [TaskCard]>();

        render(React.createElement(Harness, { cards, onDrop, onCardClick }));
        const card1 = screen.getByTestId("card-1");

        fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 1, clientX: 400, clientY: 10 });
        fireEvent.pointerUp(card1, { pointerId: 1, clientX: 400, clientY: 10 });

        expect(onDrop).toHaveBeenCalledWith({ cardId: 1, targetStatus: "DOING", targetIndex: 0 });
    });

    it("drag into the BLOCKED column calls onDrop with targetStatus BLOCKED", () => {
        const cards = [makeCard({ id: 1, status: "BACKLOG" })];
        const onDrop = jest.fn<void, [DropInput]>();
        const onCardClick = jest.fn<void, [TaskCard]>();

        render(React.createElement(Harness, { cards, onDrop, onCardClick }));
        const card1 = screen.getByTestId("card-1");

        fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 1, clientX: 1000, clientY: 10 });
        fireEvent.pointerUp(card1, { pointerId: 1, clientX: 1000, clientY: 10 });

        expect(onDrop).toHaveBeenCalledWith({ cardId: 1, targetStatus: "BLOCKED", targetIndex: 0 });
    });

    it("a drop released outside every column calls neither onDrop nor mutates anything", () => {
        const cards = [
            makeCard({ id: 1, status: "BACKLOG" }),
            makeCard({ id: 2, status: "BACKLOG" }),
        ];
        const onDrop = jest.fn<void, [DropInput]>();
        const onCardClick = jest.fn<void, [TaskCard]>();

        render(React.createElement(Harness, { cards, onDrop, onCardClick }));
        const card1 = screen.getByTestId("card-1");

        fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 1, clientX: -500, clientY: -500 });
        fireEvent.pointerUp(card1, { pointerId: 1, clientX: -500, clientY: -500 });

        expect(onDrop).not.toHaveBeenCalled();
        // Both cards remain rendered, untouched, in their original DOM positions.
        expect(screen.getByTestId("card-1")).toBeTruthy();
        expect(screen.getByTestId("card-2")).toBeTruthy();
    });

    it("a pointer gesture under the movement threshold still fires the card's click callback", () => {
        const cards = [makeCard({ id: 1, status: "BACKLOG" })];
        const onDrop = jest.fn<void, [DropInput]>();
        const onCardClick = jest.fn<void, [TaskCard]>();

        render(React.createElement(Harness, { cards, onDrop, onCardClick }));
        const card1 = screen.getByTestId("card-1");

        fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 1, clientX: 52, clientY: 52 });
        fireEvent.pointerUp(card1, { pointerId: 1, clientX: 52, clientY: 52 });
        fireEvent.click(card1);

        expect(onDrop).not.toHaveBeenCalled();
        expect(onCardClick).toHaveBeenCalledTimes(1);
        expect(onCardClick).toHaveBeenCalledWith(cards[0]);
    });

    it("a pointer gesture over the threshold does not fire the click callback even when pointerup lands back on the same card", () => {
        const cards = [
            makeCard({ id: 1, status: "BACKLOG" }),
            makeCard({ id: 2, status: "BACKLOG" }),
        ];
        const onDrop = jest.fn<void, [DropInput]>();
        const onCardClick = jest.fn<void, [TaskCard]>();

        render(React.createElement(Harness, { cards, onDrop, onCardClick }));
        const card1 = screen.getByTestId("card-1");

        fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 1, clientX: 50, clientY: 250 });
        fireEvent.pointerUp(card1, { pointerId: 1, clientX: 50, clientY: 50 });
        fireEvent.click(card1);

        expect(onCardClick).not.toHaveBeenCalled();
    });

    it("does not swallow the next genuine tap after a touch-style drag that produces no trailing click (review-feedback-ST5.md Issue 1)", () => {
        const cards = [makeCard({ id: 1, status: "BACKLOG" })];
        const onDrop = jest.fn<void, [DropInput]>();
        const onCardClick = jest.fn<void, [TaskCard]>();

        render(React.createElement(Harness, { cards, onDrop, onCardClick }));
        const card1 = screen.getByTestId("card-1");

        // A real over-threshold touch drag: on a touch device the browser's tap heuristic never
        // fires a trailing `click` after this, unlike a mouse — deliberately no fireEvent.click here.
        fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 1, clientX: 50, clientY: 250 });
        fireEvent.pointerUp(card1, { pointerId: 1, clientX: 50, clientY: 250 });

        expect(onCardClick).not.toHaveBeenCalled();

        // The next, completely unrelated gesture on the same card is a genuine tap. `pointerdown`
        // must clear the stale suppression flag left by the drag above, or this tap would be
        // swallowed and the description popup would never open.
        fireEvent.pointerDown(card1, { pointerId: 2, clientX: 60, clientY: 60, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 2, clientX: 61, clientY: 61 });
        fireEvent.pointerUp(card1, { pointerId: 2, clientX: 61, clientY: 61 });
        fireEvent.click(card1);

        expect(onCardClick).toHaveBeenCalledTimes(1);
        expect(onCardClick).toHaveBeenCalledWith(cards[0]);
    });

    it("clears drag state even when releasePointerCapture throws, so a later drag still works (review-feedback-ST5.md Issue 3)", () => {
        const cards = [
            makeCard({ id: 1, status: "BACKLOG" }),
            makeCard({ id: 2, status: "BACKLOG" }),
        ];
        const onDrop = jest.fn<void, [DropInput]>();
        const onCardClick = jest.fn<void, [TaskCard]>();

        // Reachable on a real device via the pointercancel path (OS gesture take-over, or the
        // capturing element already detached) — releasePointerCapture is spec'd to throw once the
        // pointerId is no longer an active pointer.
        Element.prototype.releasePointerCapture = jest.fn<void, [number]>().mockImplementation(() => {
            throw new DOMException("InvalidPointerId", "NotFoundError");
        });

        render(React.createElement(Harness, { cards, onDrop, onCardClick }));
        const card1 = screen.getByTestId("card-1");

        // First gesture: a real drag interrupted by pointercancel, where releasing capture throws.
        fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 1, clientX: 50, clientY: 250 });
        fireEvent.pointerCancel(card1, { pointerId: 1 });

        expect(onDrop).not.toHaveBeenCalled();

        // A completely independent, later drag must still be possible. If the thrown exception had
        // left dragStateRef non-null, onPointerDown's re-entry guard would silently refuse this one.
        fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
        fireEvent.pointerMove(card1, { pointerId: 1, clientX: 50, clientY: 250 });
        fireEvent.pointerUp(card1, { pointerId: 1, clientX: 50, clientY: 250 });

        expect(onDrop).toHaveBeenCalledWith({ cardId: 1, targetStatus: "BACKLOG", targetIndex: 1 });
    });

    // The board is used on phones, where every card previously declared `touch-action: none` and so
    // ate the scroll gesture: the columns are covered by cards, which left the board unscrollable
    // and any off-screen column (DOING, DONE) unreachable. Touch now scrolls by default and only
    // lifts a card after a long press.
    describe("touch", () => {
        it("a swipe over a card does not start a drag, so the board can still scroll", () => {
            jest.useFakeTimers();
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");

            // Finger moves well before the long-press timer would fire: this is a scroll.
            fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 50, button: 0 });
            fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 250 });
            fireEvent.pointerUp(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 250 });

            expect(onDrop).not.toHaveBeenCalled();
            jest.useRealTimers();
        });

        it("a long press lifts the card, and dragging it into another column drops there", () => {
            jest.useFakeTimers();
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");

            fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 50, button: 0 });
            jest.advanceTimersByTime(300); // hold past the long-press threshold
            fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 400, clientY: 50 });
            fireEvent.pointerUp(card1, { pointerId: 1, pointerType: "touch", clientX: 400, clientY: 50 });

            expect(onDrop).toHaveBeenCalledWith({ cardId: 1, targetStatus: "DOING", targetIndex: 0 });
            jest.useRealTimers();
        });

        it("holding a lifted card at the board's edge scrolls the board towards the next column", () => {
            jest.useFakeTimers();
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");
            const scroller = screen.getByTestId("board-scroller");
            // The mocked getBoundingClientRect gives the scroller a 0-width rect, so pin one that
            // spans the columns — edge detection is measured against this box.
            jest.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
                top: 0, bottom: 1000, left: 0, right: 400, width: 400, height: 1000, x: 0, y: 0,
                toJSON: () => ({}),
            } as DOMRect);

            fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 50, button: 0 });
            jest.advanceTimersByTime(300); // lift
            // Drag to within the right-hand edge zone and hold still.
            fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 380, clientY: 50 });

            expect(scroller.scrollLeft).toBe(0);
            jest.advanceTimersByTime(100); // dwell at the edge

            expect(scroller.scrollLeft).toBeGreaterThan(0);
            // Snapping is suspended while dragging, or each nudge would be pulled straight back.
            expect(scroller.style.scrollSnapType).toBe("none");

            fireEvent.pointerUp(card1, { pointerId: 1, pointerType: "touch", clientX: 380, clientY: 50 });
            expect(scroller.style.scrollSnapType).toBe("");
            jest.useRealTimers();
        });

        describe("on a board where one column fills the screen", () => {
            const BOARD_WIDTH = 320;
            const COLUMN_STEP = 300;
            const at = (clientX: number, clientY = 50): PointerEventInit =>
                ({ pointerId: 1, pointerType: "touch", clientX, clientY, button: 0 });

            function liftCard(startX: number): { card: HTMLElement; scroller: HTMLElement } {
                const cards = [makeCard({ id: 1, status: "BACKLOG" })];
                render(React.createElement(Harness, {
                    cards,
                    onDrop: jest.fn<void, [DropInput]>(),
                    onCardClick: jest.fn<void, [TaskCard]>(),
                }));
                const card = screen.getByTestId("card-1");
                const scroller = screen.getByTestId("board-scroller");
                const box = (left: number, width: number): DOMRect => ({
                    top: 0, bottom: 1000, left, right: left + width, width, height: 1000, x: left, y: 0,
                    toJSON: () => ({}),
                } as DOMRect); // jsdom has no DOMRect constructor
                // Assigned, not spied: spying on an element whose prototype is already mocked changes
                // the shared mock, which would give every element the same box.
                scroller.getBoundingClientRect = () => box(0, BOARD_WIDTH);
                ["BACKLOG", "BLOCKED", "DOING", "DONE"].forEach((status, index) => {
                    screen.getByTestId(`column-${status}`).getBoundingClientRect = () =>
                        box(index * COLUMN_STEP - scroller.scrollLeft, 280);
                });
                fireEvent.pointerDown(card, at(startX));
                act(() => {
                    jest.advanceTimersByTime(300); // lift
                });
                return { card, scroller };
            }

            beforeEach(() => {
                jest.useFakeTimers();
            });

            afterEach(() => {
                jest.useRealTimers();
            });

            it("rests on the next column before scrolling further", () => {
                const { card, scroller } = liftCard(150);
                fireEvent.pointerMove(card, at(315));

                act(() => {
                    jest.advanceTimersByTime(700);
                });
                expect(scroller.scrollLeft).toBe(COLUMN_STEP);

                act(() => {
                    jest.advanceTimersByTime(600);
                });
                expect(scroller.scrollLeft).toBeGreaterThan(COLUMN_STEP);
                fireEvent.pointerUp(card, at(315));
            });

            it("does not scroll sideways when a card grabbed by its side is carried straight down", () => {
                const { card, scroller } = liftCard(20);
                scroller.scrollLeft = COLUMN_STEP;
                fireEvent.pointerMove(card, at(15, 300));
                act(() => {
                    jest.advanceTimersByTime(300);
                });

                expect(scroller.scrollLeft).toBe(COLUMN_STEP);
                fireEvent.pointerUp(card, at(15, 300));
            });
        });

        it("keeps the card under the finger when the placeholder pushes its place in the column down", () => {
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            render(React.createElement(Harness, {
                cards,
                onDrop: jest.fn<void, [DropInput]>(),
                onCardClick: jest.fn<void, [TaskCard]>(),
            }));
            const card1 = screen.getByTestId("card-1");
            // jsdom has no layout: the card sits 60px lower once a placeholder is on the board.
            jest.spyOn(card1, "offsetTop", "get").mockImplementation(() =>
                screen.getByTestId("drop-target").textContent === "none" ? 100 : 160);

            fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 300, button: 0 });
            fireEvent.pointerMove(card1, { pointerId: 1, clientX: 70, clientY: 320 });

            expect(card1.style.transform).toContain("translate(20px, -40px)");
            // A transition on `transform` would make the card trail behind the finger.
            expect(card1.style.transition).not.toContain("transform");

            fireEvent.pointerUp(card1, { pointerId: 1, clientX: 70, clientY: 320 });
            expect(card1.style.transform).toBe("");
        });

        it("holding a lifted card at the bottom edge scrolls the page down, and at the top edge scrolls it back up", () => {
            jest.useFakeTimers();
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();
            const page = document.documentElement;
            page.scrollTop = 0;

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");
            const bottom = window.innerHeight - 10;

            fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 300, button: 0 });
            jest.advanceTimersByTime(300); // lift
            fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: bottom });

            expect(page.scrollTop).toBe(0);
            act(() => {
                jest.advanceTimersByTime(100); // dwell at the bottom edge
            });
            const scrolledDown = page.scrollTop;
            expect(scrolledDown).toBeGreaterThan(0);

            // The page scrolls under a still finger, so the card is offset to stay under it.
            const transform = card1.style.transform;
            // (The harness's zero-width scroller rect also trips the horizontal edge, so only the y part is asserted.)
            expect(transform).toContain(`, ${bottom - 300 + scrolledDown}px)`);

            fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 10 });
            act(() => {
                jest.advanceTimersByTime(100); // dwell at the top edge
            });
            expect(page.scrollTop).toBeLessThan(scrolledDown);

            fireEvent.pointerUp(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 10 });
            const settled = page.scrollTop;
            jest.advanceTimersByTime(100);
            expect(page.scrollTop).toBe(settled); // the ticker stops with the gesture
            page.scrollTop = 0;
            jest.useRealTimers();
        });

        it("scrolls the page up when the card is held a laptop-header's height below the top of the window", () => {
            jest.useFakeTimers();
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();
            const page = document.documentElement;
            page.scrollTop = 600;

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");

            fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 400, button: 0 });
            jest.advanceTimersByTime(300);
            fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 120 });
            act(() => {
                jest.advanceTimersByTime(100);
            });

            expect(page.scrollTop).toBeLessThan(600);
            fireEvent.pointerUp(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 120 });
            page.scrollTop = 0;
            jest.useRealTimers();
        });

        it("does not scroll the page while a card is held away from the top and bottom edges", () => {
            jest.useFakeTimers();
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();
            const page = document.documentElement;
            page.scrollTop = 200;

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");

            fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 300, button: 0 });
            jest.advanceTimersByTime(300);
            fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 320 });
            jest.advanceTimersByTime(100);

            expect(page.scrollTop).toBe(200);
            fireEvent.pointerUp(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 320 });
            page.scrollTop = 0;
            jest.useRealTimers();
        });

        it("a swipe that starts on a card never cancels a touchmove, while a lifted card does", () => {
            jest.useFakeTimers();
            const cards = [makeCard({ id: 1, status: "BACKLOG" }), makeCard({ id: 2, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");
            const card2 = screen.getByTestId("card-2");

            // fireEvent returns false only when a listener cancelled the (cancelable) touchmove.
            fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 300, button: 0 });
            expect(fireEvent.touchMove(card1)).toBe(true);
            fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 100 });
            jest.advanceTimersByTime(300); // past the point a still finger would have lifted the card
            expect(fireEvent.touchMove(card1)).toBe(true);
            fireEvent.pointerCancel(card1, { pointerId: 1, pointerType: "touch" }); // the browser took the pan

            fireEvent.pointerDown(card2, { pointerId: 2, pointerType: "touch", clientX: 50, clientY: 150, button: 0 });
            act(() => {
                jest.advanceTimersByTime(300); // lift
            });
            expect(fireEvent.touchMove(card2)).toBe(false);
            fireEvent.pointerUp(card2, { pointerId: 2, pointerType: "touch", clientX: 50, clientY: 150 });
            jest.useRealTimers();
        });

        // public/index.css gives html and body `overflow-x: hidden` (so overflow-y computes to `auto`)
        // and a fixed 100% height: on the admin page it is <body>, not the document, that scrolls. The
        // page-scroll tests above run on jsdom's default document scroller, which is how a hook that
        // never considered body passed them while doing nothing on a real page.
        describe("when <body> is the page's scroll container, as on the admin page", () => {
            const body = document.body;
            const page = document.documentElement;

            beforeEach(() => {
                page.style.overflowY = "auto";
                body.style.overflowY = "auto";
                // jsdom has no layout: give body a viewport-sized box with taller content inside it.
                jest.spyOn(body, "clientHeight", "get").mockReturnValue(window.innerHeight);
                jest.spyOn(body, "scrollHeight", "get").mockReturnValue(window.innerHeight * 4);
                jest.spyOn(body, "getBoundingClientRect").mockReturnValue({
                    top: 0, bottom: window.innerHeight, left: 0, right: 1024, width: 1024, height: window.innerHeight, x: 0, y: 0,
                    toJSON: () => ({}),
                } as DOMRect);
                body.scrollTop = 600;
                page.scrollTop = 0;
            });

            afterEach(() => {
                page.style.overflowY = "";
                body.style.overflowY = "";
                body.scrollTop = 0;
                page.scrollTop = 0;
                jest.useRealTimers();
            });

            it("holding a lifted card at the top edge scrolls body up, keeping the card under the finger", () => {
                jest.useFakeTimers();
                const cards = [makeCard({ id: 1, status: "BACKLOG" })];
                const onDrop = jest.fn<void, [DropInput]>();
                const onCardClick = jest.fn<void, [TaskCard]>();

                render(React.createElement(Harness, { cards, onDrop, onCardClick }));
                const card1 = screen.getByTestId("card-1");

                fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 400, button: 0 });
                act(() => {
                    jest.advanceTimersByTime(300); // lift
                });
                fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 10 });
                act(() => {
                    jest.advanceTimersByTime(100); // dwell at the top edge
                });

                expect(body.scrollTop).toBeLessThan(600);
                expect(page.scrollTop).toBe(0);
                expect(card1.style.transform).toContain(`, ${10 - 400 + (body.scrollTop - 600)}px)`);
                fireEvent.pointerUp(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 10 });
            });

            it("leaves body alone when <html>'s overflow is visible, since body's then belongs to the viewport", () => {
                jest.useFakeTimers();
                page.style.overflowY = "visible";
                page.scrollTop = 600;
                const cards = [makeCard({ id: 1, status: "BACKLOG" })];
                const onDrop = jest.fn<void, [DropInput]>();
                const onCardClick = jest.fn<void, [TaskCard]>();

                render(React.createElement(Harness, { cards, onDrop, onCardClick }));
                const card1 = screen.getByTestId("card-1");

                fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 400, button: 0 });
                act(() => {
                    jest.advanceTimersByTime(300); // lift
                });
                fireEvent.pointerMove(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 10 });
                act(() => {
                    jest.advanceTimersByTime(100);
                });

                expect(page.scrollTop).toBeLessThan(600);
                expect(body.scrollTop).toBe(600);
                fireEvent.pointerUp(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 10 });
            });
        });

        it("a long press released without moving stays a tap: it opens the card and reports no move", () => {
            jest.useFakeTimers();
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");

            fireEvent.pointerDown(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 50, button: 0 });
            jest.advanceTimersByTime(300);
            fireEvent.pointerUp(card1, { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 50 });
            fireEvent.click(card1);

            // Lifted but never moved. Without the `moved` guard this would swallow the click AND
            // report a same-slot move, so a long press would do nothing at all.
            expect(onDrop).not.toHaveBeenCalled();
            expect(onCardClick).toHaveBeenCalledWith(cards[0]);
            jest.useRealTimers();
        });
    });

    describe("dropTarget (live drop-position preview)", () => {
        it("stays null before a drag starts and during the pre-threshold candidate phase", () => {
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");
            expect(screen.getByTestId("drop-target").textContent).toBe("none");

            fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
            // Below the movement threshold — still a candidate, not a real drag yet.
            fireEvent.pointerMove(card1, { pointerId: 1, clientX: 52, clientY: 52 });
            expect(screen.getByTestId("drop-target").textContent).toBe("none");
        });

        it("becomes non-null with the correct status/index once a real drag is underway, and updates as the pointer moves", () => {
            const cards = [
                makeCard({ id: 1, status: "BACKLOG" }),
                makeCard({ id: 2, status: "BACKLOG" }),
            ];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");

            fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
            fireEvent.pointerMove(card1, { pointerId: 1, clientX: 50, clientY: 250 });

            expect(screen.getByTestId("drop-target").textContent).toBe("BACKLOG:1");

            // Move into the DOING column — the preview follows live, before any drop.
            fireEvent.pointerMove(card1, { pointerId: 1, clientX: 400, clientY: 10 });

            expect(screen.getByTestId("drop-target").textContent).toBe("DOING:0");
            expect(onDrop).not.toHaveBeenCalled();
        });

        it("resets to null after a drop", () => {
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");

            fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
            fireEvent.pointerMove(card1, { pointerId: 1, clientX: 400, clientY: 10 });
            expect(screen.getByTestId("drop-target").textContent).not.toBe("none");

            fireEvent.pointerUp(card1, { pointerId: 1, clientX: 400, clientY: 10 });
            expect(screen.getByTestId("drop-target").textContent).toBe("none");
        });

        it("resets to null after a cancelled drag", () => {
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");

            fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
            fireEvent.pointerMove(card1, { pointerId: 1, clientX: 400, clientY: 10 });
            expect(screen.getByTestId("drop-target").textContent).not.toBe("none");

            fireEvent.pointerCancel(card1, { pointerId: 1 });
            expect(screen.getByTestId("drop-target").textContent).toBe("none");
        });

        it("resets to null after a tap that never crossed the drag threshold", () => {
            const cards = [makeCard({ id: 1, status: "BACKLOG" })];
            const onDrop = jest.fn<void, [DropInput]>();
            const onCardClick = jest.fn<void, [TaskCard]>();

            render(React.createElement(Harness, { cards, onDrop, onCardClick }));
            const card1 = screen.getByTestId("card-1");

            fireEvent.pointerDown(card1, { pointerId: 1, clientX: 50, clientY: 50, button: 0 });
            fireEvent.pointerMove(card1, { pointerId: 1, clientX: 52, clientY: 52 });
            fireEvent.pointerUp(card1, { pointerId: 1, clientX: 52, clientY: 52 });

            expect(screen.getByTestId("drop-target").textContent).toBe("none");
        });
    });
});
