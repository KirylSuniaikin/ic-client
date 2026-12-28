import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React, { Profiler, useLayoutEffect, useState } from "react";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { Dialog, Drawer } from "@mui/material";
import { logger } from "../../../../shared/utils/logger";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../sortableDrag.testutil";
import type { MockBox } from "../sortableDrag.testutil";
import { orderByIds } from "../utils/listOrder";
import { useSortableList } from "./useSortableList";

installPointerEvents();

interface Row {
    id: number;
}

const getId = (row: Row): number => row.id;

// Four rows 50 px tall with an 8 px gap, in a scroll container taller than the window.
const TALL_CONTAINER: MockBox = { top: 0, height: 1000 };
const FIRST_ROW_MIDDLE = 25;
const FOURTH_ROW_MIDDLE = 199;

/** Lays the rows out top to bottom in the order given, as the DOM does once a list has been reordered. */
function layout(order: number[], container: MockBox = TALL_CONTAINER): void {
    const rows = Object.fromEntries(order.map((id, index) => [`row-${id}`, { top: index * 58, height: 50 }]));
    mockBoxes({ ...rows, container });
}

interface HarnessControls {
    /** What a parent does behind the hook's back: it re-reads the list. */
    setIds: (ids: number[]) => void;
}

interface HarnessProps {
    onReorder: (ids: number[]) => Promise<void> | void;
    onError?: (failure: unknown) => void;
    disabled?: boolean;
    initialIds?: number[];
    controls?: { current: HarnessControls | null };
    /** A row whose element the list never learns about. */
    unregisteredRow?: number;
    onParentKeyDown?: () => void;
    /** False for a parent that ignores the new order a reorder asks for. */
    storesOrder?: boolean;
    /** Told, on every render, whether a move was settling then. */
    onRender?: (reordering: boolean) => void;
    /** Set to make the whole row a handle; called when a row is clicked open. */
    onOpenRow?: (id: number) => void;
}

/**
 * A parent of the hook, as a list component is. Like `reorderCategories`, it stores the new order when a
 * promise it handed back fulfils; a reorder that returns nothing is stored at once.
 */
function Harness(props: HarnessProps): React.JSX.Element {
    const { onError, disabled, initialIds = [1, 2, 3, 4], controls, unregisteredRow, onParentKeyDown, storesOrder = true, onRender, onOpenRow } = props;
    const [rows, setRows] = useState<Row[]>(() => initialIds.map(id => ({ id })));
    const storeOrder = (ids: number[]): void => {
        if (storesOrder) setRows(current => orderByIds(current, ids, getId) ?? current);
    };
    useLayoutEffect(() => {
        if (controls) controls.current = { setIds: ids => setRows(ids.map(id => ({ id }))) };
    });
    const sortable = useSortableList({
        items: rows,
        getId,
        onReorder: ids => {
            const outcome = props.onReorder(ids);
            if (outcome instanceof Promise) return outcome.then(() => storeOrder(ids));
            storeOrder(ids);
            return undefined;
        },
        onError,
        disabled,
    });
    onRender?.(sortable.reordering);
    return (
        <div data-testid="parent" data-reordering={sortable.reordering} onKeyDown={onParentKeyDown}>
            <input data-testid="elsewhere" />
            <div data-testid="container" style={{ overflowY: "auto" }}>
                {sortable.items.map(row => {
                    const { buttonRef, ...handleProps } = sortable.handleProps(row.id);
                    return (
                        <div
                            key={row.id}
                            data-testid={`row-${row.id}`}
                            ref={row.id === unregisteredRow ? undefined : sortable.rowRef(row.id)}
                            {...(onOpenRow ? sortable.rowProps(row.id) : {})}
                        >
                            {onOpenRow && (
                                <>
                                    <button type="button" data-testid={`open-${row.id}`} onClick={() => onOpenRow(row.id)} />
                                    <input data-testid={`amount-${row.id}`} />
                                </>
                            )}
                            <button type="button" data-testid={`handle-${row.id}`} ref={buttonRef} {...handleProps} />
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function deferred(): { promise: Promise<void>; resolve: () => void; reject: (failure: unknown) => void } {
    let resolve: () => void = () => undefined;
    let reject: (failure: unknown) => void = () => undefined;
    const promise = new Promise<void>((fulfil, fail) => {
        resolve = fulfil;
        reject = fail;
    });
    return { promise, resolve, reject };
}

/** Tells jsdom, which has no layout, that the container overflows: 1000 px of content in a 300 px window. */
function makeScrollable(container: HTMLElement, scrollHeight = 1000): void {
    Object.defineProperty(container, "scrollHeight", { configurable: true, value: scrollHeight });
    Object.defineProperty(container, "clientHeight", { configurable: true, value: 300 });
}

interface RenderedList {
    container: HTMLElement;
    setIds: (ids: number[]) => void;
}

function renderList(props: HarnessProps): RenderedList {
    const controls: { current: HarnessControls | null } = { current: null };
    render(<Harness {...props} controls={controls} />);
    const container = screen.getByTestId("container");
    makeScrollable(container);
    return {
        container,
        setIds: ids =>
            act(() => {
                controls.current?.setIds(ids);
            }),
    };
}

function handle(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`handle-${id}`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`handle-${id} is not a button`);
    return element;
}

function row(id: number): HTMLElement {
    return screen.getByTestId(`row-${id}`);
}

function rowOrder(): string[] {
    return screen.getAllByTestId(/^row-/).map(element => element.getAttribute("data-testid") ?? "");
}

function handlesDisabled(): boolean[] {
    return screen.getAllByTestId(/^handle-/).map(element => element instanceof HTMLButtonElement && element.disabled);
}

/** How many inline style declarations each row carries: none once a drag has been cleaned up. */
function dragStyleCounts(): number[] {
    return screen.getAllByTestId(/^row-/).map(element => element.style.length);
}

/** The element that has keyboard focus, or the body when nothing has. */
function focusedElement(): Element | null {
    return document.activeElement;
}

function isReordering(): boolean {
    return screen.getByTestId("parent").getAttribute("data-reordering") === "true";
}

function pointerDown(target: HTMLElement, clientY: number, init: Record<string, unknown> = {}): void {
    fireEvent.pointerDown(target, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 20, clientY, ...init });
}

function pointerMove(target: HTMLElement, clientY: number, init: Record<string, unknown> = {}): boolean {
    return fireEvent.pointerMove(target, { pointerId: 1, pointerType: "mouse", clientX: 20, clientY, ...init });
}

function pointerUp(target: HTMLElement, clientY: number, init: Record<string, unknown> = {}): void {
    fireEvent.pointerUp(target, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 20, clientY, ...init });
}

const onReorder = jest.fn<Promise<void> | void, [number[]]>();
const onError = jest.fn<void, [unknown]>();

beforeEach(() => {
    stubPointerCapture();
    layout([1, 2, 3, 4]);
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    window.localStorage.clear();
    document.documentElement.scrollTop = 0;
    document.documentElement.style.overflowY = "";
    document.body.style.overflowY = "";
    document.body.scrollTop = 0;
    // jsdom has none of its own: this only removes what a test defined.
    Reflect.deleteProperty(document, "scrollingElement");
    Reflect.deleteProperty(document.documentElement, "scrollHeight");
    Reflect.deleteProperty(document.documentElement, "clientHeight");
});

describe("useSortableList: dropping a row", () => {
    it("calls onReorder once with the whole new order when a row is dragged down past two others", () => {
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(onReorder).toHaveBeenCalledTimes(1);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
        expect(rowOrder()).toEqual(["row-2", "row-3", "row-1", "row-4"]);
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });

    it("moves a row up several places the same way", () => {
        renderList({ onReorder });

        dragBy(handle(4), FOURTH_ROW_MIDDLE, FOURTH_ROW_MIDDLE - 116);

        expect(onReorder).toHaveBeenCalledWith([1, 4, 2, 3]);
        expect(rowOrder()).toEqual(["row-1", "row-4", "row-2", "row-3"]);
    });

    it("works the same for a finger", () => {
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116, "touch");

        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("works the same for a pen", () => {
        renderList({ onReorder });
        const pen = { pointerType: "pen" };

        pointerDown(handle(1), FIRST_ROW_MIDDLE, pen);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116, pen);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116, pen);

        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("calls the onReorder it was given last, not the one it had when the row was pressed", () => {
        const stale = jest.fn<void, [number[]]>();
        const fresh = jest.fn<void, [number[]]>();
        const view = render(<Harness onReorder={stale} />);

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        view.rerender(<Harness onReorder={fresh} />);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);

        expect(fresh).toHaveBeenCalledWith([2, 3, 1, 4]);
        expect(stale).not.toHaveBeenCalled();
    });

    it("takes the drop place from where the pointer is released, even when no move came before the release", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);

        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("counts only the scroll after the press when the container was scrolled already", () => {
        const { container } = renderList({ onReorder });
        container.scrollTop = 200;

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("moves a row to the last place however far the pointer goes", () => {
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 5000);

        expect(onReorder).toHaveBeenCalledWith([2, 3, 4, 1]);
    });

    it("moves a row to the first place however far the pointer goes", () => {
        renderList({ onReorder });

        dragBy(handle(4), FOURTH_ROW_MIDDLE, FOURTH_ROW_MIDDLE - 5000);

        expect(onReorder).toHaveBeenCalledWith([4, 1, 2, 3]);
    });

    it("does nothing when less than half of the next row is covered", () => {
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 30);

        expect(onReorder).not.toHaveBeenCalled();
        expect(rowOrder()).toEqual(["row-1", "row-2", "row-3", "row-4"]);
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });

    it("does nothing at exactly half of the next row, and moves with one pixel more", () => {
        renderList({ onReorder });

        // The first row ends at 50, so 33 px more reaches 83: the middle of the row that starts at 58.
        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 33);
        expect(onReorder).not.toHaveBeenCalled();

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 34);
        expect(onReorder).toHaveBeenCalledWith([2, 1, 3, 4]);
    });

    it("does nothing when the pointer is released where it was pressed", () => {
        renderList({ onReorder });

        pointerDown(handle(2), 80);
        pointerUp(handle(2), 80);

        expect(onReorder).not.toHaveBeenCalled();
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });

    it("measures a row of another height by its own midpoint", () => {
        mockBoxes({
            "row-1": { top: 0, height: 50 },
            "row-2": { top: 58, height: 100 },
            "row-3": { top: 166, height: 50 },
            "row-4": { top: 224, height: 50 },
            container: TALL_CONTAINER,
        });
        renderList({ onReorder });

        // Covering 58 px of the 100 px row below is exactly half, which moves nothing; one more pixel does.
        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 58);
        expect(onReorder).not.toHaveBeenCalled();

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 59);
        expect(onReorder).toHaveBeenCalledWith([2, 1, 3, 4]);
    });

    it("takes the drag styles off even when the parent keeps the old order", () => {
        renderList({ onReorder, storesOrder: false });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
        expect(rowOrder()).toEqual(["row-1", "row-2", "row-3", "row-4"]);
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });

    it("leaves the handles enabled after a move that applies at once", () => {
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(handlesDisabled()).toEqual([false, false, false, false]);
        expect(isReordering()).toBe(false);
    });

    it("never reports a move as settling for a move that applies at once", () => {
        const seen: boolean[] = [];
        render(<Harness onReorder={onReorder} onRender={reordering => seen.push(reordering)} />);

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        fireEvent.keyDown(handle(2), { key: "ArrowDown" });

        expect(onReorder).toHaveBeenCalledTimes(2);
        expect(seen.length).toBeGreaterThan(2);
        expect(seen.every(reordering => !reordering)).toBe(true);
    });
});

describe("useSortableList: during a drag", () => {
    it("carries the dragged row with the pointer and opens the gap, without touching the list order", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);

        expect(row(1).style.transform).toBe("translateY(116px)");
        expect(row(2).style.transform).toBe("translateY(-58px)");
        expect(row(3).style.transform).toBe("translateY(-58px)");
        expect(row(4).style.transform).toBe("");
        expect(rowOrder()).toEqual(["row-1", "row-2", "row-3", "row-4"]);
        expect(onReorder).not.toHaveBeenCalled();

        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
    });

    it("lifts the dragged row and lets the others slide", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);

        expect(row(1).style.position).toBe("relative");
        expect(row(1).style.zIndex).toBe("2");
        expect(row(1).style.backgroundColor).toBe("rgb(255, 255, 255)");
        expect(row(1).style.boxShadow).toBe("0 2px 12px rgba(0,0,0,0.08)");
        expect(row(1).style.transition).toBe("");
        for (const id of [2, 3, 4]) {
            expect(row(id).style.transition).toBe("transform 150ms ease");
            expect(row(id).style.position).toBe("");
        }

        pointerUp(handle(1), FIRST_ROW_MIDDLE);
    });

    it("moves the gap back as the pointer returns", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 40);

        expect(row(1).style.transform).toBe("translateY(40px)");
        expect(row(2).style.transform).toBe("translateY(-58px)");
        expect(row(3).style.transform).toBe("");

        pointerUp(handle(1), FIRST_ROW_MIDDLE);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("keeps the carried row inside the list however far the pointer goes", () => {
        renderList({ onReorder });

        pointerDown(handle(2), 80);
        pointerMove(handle(2), 5000);
        expect(row(2).style.transform).toBe("translateY(116px)");

        pointerMove(handle(2), -5000);
        expect(row(2).style.transform).toBe("translateY(-58px)");

        pointerUp(handle(2), 80);
    });

    it("keeps the pointer's own default away from the page while a row is carried", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);

        expect(pointerMove(handle(1), FIRST_ROW_MIDDLE + 10)).toBe(false);

        pointerUp(handle(1), FIRST_ROW_MIDDLE + 10);
    });

    it("keeps the drag going when the parent re-renders with the same ids", () => {
        const { setIds } = renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        setIds([1, 2, 3, 4]);

        expect(row(1).style.transform).toBe("translateY(116px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("does not render the list while a row is carried, only when the move ends", () => {
        let commits = 0;
        render(
            <Profiler
                id="list"
                onRender={() => {
                    commits += 1;
                }}
            >
                <Harness onReorder={onReorder} />
            </Profiler>
        );
        const container = screen.getByTestId("container");
        makeScrollable(container);
        const afterMount = commits;

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 60);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        container.scrollTop = 20;
        fireEvent.scroll(container);
        expect(commits).toBe(afterMount);

        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(commits).toBe(afterMount + 1);
    });

    it("measures the rows once, when the drag starts, and moves them by that snapshot", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        // The layout changes under the carried row: measured again, the tall second row would be the only one passed.
        mockBoxes({
            "row-1": { top: 0, height: 50 },
            "row-2": { top: 58, height: 200 },
            "row-3": { top: 266, height: 50 },
            "row-4": { top: 324, height: 50 },
            container: TALL_CONTAINER,
        });
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);

        expect(row(2).style.transform).toBe("translateY(-58px)");
        expect(row(3).style.transform).toBe("translateY(-58px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("rewrites only the rows whose shift changed", () => {
        renderList({ onReorder });
        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        const otherRowsWritten = [2, 3, 4].map(id => jest.spyOn(row(id).style, "transform", "set"));
        const carriedRowWritten = jest.spyOn(row(1).style, "transform", "set");

        pointerMove(handle(1), FIRST_ROW_MIDDLE + 117);

        expect(carriedRowWritten).toHaveBeenCalledTimes(1);
        for (const written of otherRowsWritten) expect(written).not.toHaveBeenCalled();
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 117);
    });

    it("counts the scroll since the drag began, even with the pointer standing still", () => {
        const { container } = renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        container.scrollTop = 116;
        fireEvent.scroll(container);

        expect(row(1).style.transform).toBe("translateY(116px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("counts the scroll of a container that always shows its scrollbar", () => {
        const { container } = renderList({ onReorder });
        container.style.overflowY = "scroll";

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        container.scrollTop = 116;
        fireEvent.scroll(container);

        expect(row(1).style.transform).toBe("translateY(116px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("counts the scroll of the document's scrolling element when no ancestor scrolls", () => {
        const { container } = renderList({ onReorder });
        makeScrollable(container, 0);
        // A quirks-mode page scrolls through <body>; the browser then reports it here.
        Object.defineProperty(document, "scrollingElement", { configurable: true, value: document.body });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        document.body.scrollTop = 116;
        fireEvent.scroll(window);

        expect(row(1).style.transform).toBe("translateY(116px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("counts the page's scroll when no ancestor scrolls", () => {
        const { container } = renderList({ onReorder });
        makeScrollable(container, 0);

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        document.documentElement.scrollTop = 116;
        fireEvent.scroll(window);

        expect(row(1).style.transform).toBe("translateY(116px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("counts the scroll of a Dialog's Paper, which is what scrolls a list in an admin screen", () => {
        render(
            <Dialog open>
                <Harness onReorder={onReorder} />
            </Dialog>
        );
        const paper = screen.getByRole("dialog");
        makeScrollable(paper);

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        paper.scrollTop = 116;
        fireEvent.scroll(paper);

        expect(row(1).style.transform).toBe("translateY(116px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("counts the scroll of a Drawer's Paper, which is what scrolls a list in a phone-width sheet", () => {
        render(
            <Drawer anchor="bottom" open>
                <Harness onReorder={onReorder} />
            </Drawer>
        );
        const paper = document.querySelector<HTMLElement>(".MuiDrawer-paper");
        if (paper === null) throw new Error("the Drawer rendered no Paper");
        makeScrollable(paper);

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        paper.scrollTop = 116;
        fireEvent.scroll(paper);

        expect(row(1).style.transform).toBe("translateY(116px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    describe("when <body> is the page's scroller", () => {
        beforeEach(() => {
            document.documentElement.style.overflowY = "auto";
            document.body.style.overflowY = "auto";
            jest.spyOn(document.body, "clientHeight", "get").mockReturnValue(768);
            jest.spyOn(document.body, "scrollHeight", "get").mockReturnValue(3000);
        });

        afterEach(() => {
            document.body.scrollTop = 0;
        });

        it("counts body's scroll", () => {
            const { container } = renderList({ onReorder });
            makeScrollable(container, 0);

            pointerDown(handle(1), FIRST_ROW_MIDDLE);
            document.body.scrollTop = 116;
            fireEvent.scroll(document.body);

            expect(row(1).style.transform).toBe("translateY(116px)");
            pointerUp(handle(1), FIRST_ROW_MIDDLE);
            expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
        });

        it("leaves body alone when <html>'s overflow is visible, since body's then belongs to the viewport", () => {
            document.documentElement.style.overflowY = "visible";
            const { container } = renderList({ onReorder });
            makeScrollable(container, 0);

            pointerDown(handle(1), FIRST_ROW_MIDDLE);
            document.body.scrollTop = 116;
            fireEvent.scroll(window);

            // The page is the scroller, and it has not moved.
            expect(row(1).style.transform).toBe("translateY(0px)");
            pointerUp(handle(1), FIRST_ROW_MIDDLE);
            expect(onReorder).not.toHaveBeenCalled();
        });
    });
});

describe("useSortableList: edge auto-scroll", () => {
    it("scrolls the container while the pointer is held near its bottom edge, and the drop counts it", () => {
        jest.useFakeTimers();
        layout([1, 2, 3, 4], { top: 0, height: 300 });
        const { container } = renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), 295);
        expect(container.scrollTop).toBe(0);
        jest.advanceTimersByTime(320);

        expect(container.scrollTop).toBeGreaterThan(0);
        expect(container.scrollTop).toBeLessThanOrEqual(700);
        pointerUp(handle(1), 295);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 4, 1]);
    });

    it("never scrolls past either end of the container", () => {
        jest.useFakeTimers();
        layout([1, 2, 3, 4], { top: 0, height: 300 });
        const { container } = renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), 295);
        jest.advanceTimersByTime(5000);
        expect(container.scrollTop).toBe(700);

        pointerMove(handle(1), 5);
        jest.advanceTimersByTime(5000);
        expect(container.scrollTop).toBe(0);

        pointerUp(handle(1), 5);
    });

    it("scrolls back up near the top edge", () => {
        jest.useFakeTimers();
        layout([1, 2, 3, 4], { top: 0, height: 300 });
        const { container } = renderList({ onReorder });
        container.scrollTop = 400;

        pointerDown(handle(4), FOURTH_ROW_MIDDLE);
        pointerMove(handle(4), 10);
        jest.advanceTimersByTime(160);

        expect(container.scrollTop).toBeLessThan(400);
        expect(container.scrollTop).toBeGreaterThanOrEqual(0);

        pointerUp(handle(4), 10);
    });

    it("leaves a dead middle: a pointer away from both edges scrolls nothing", () => {
        jest.useFakeTimers();
        layout([1, 2, 3, 4], { top: 0, height: 300 });
        const { container } = renderList({ onReorder });
        container.scrollTop = 200;

        pointerDown(handle(2), 80);
        pointerMove(handle(2), 150);
        jest.advanceTimersByTime(1000);

        expect(container.scrollTop).toBe(200);
        pointerUp(handle(2), 150);
    });

    it("measures the edge against the visible part of a container that runs past the window", () => {
        jest.useFakeTimers();
        const { container } = renderList({ onReorder });

        // The container is 1000 px tall but the window is 768: a pointer 8 px above the window's bottom is at the edge.
        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), window.innerHeight - 8);
        jest.advanceTimersByTime(160);

        expect(container.scrollTop).toBeGreaterThan(0);
        pointerUp(handle(1), window.innerHeight - 8);
    });

    it("measures the edge against the visible part of a container that starts above the window", () => {
        jest.useFakeTimers();
        layout([1, 2, 3, 4], { top: -200, height: 1000 });
        const { container } = renderList({ onReorder });
        container.scrollTop = 400;

        // 10 px below the window's top is at its edge, though it is 210 px below the container's own top.
        pointerDown(handle(4), FOURTH_ROW_MIDDLE);
        pointerMove(handle(4), 10);
        jest.advanceTimersByTime(160);

        expect(container.scrollTop).toBeLessThan(400);
        pointerUp(handle(4), 10);
    });

    it("scrolls the page itself when the page is the scroller, measuring its edge against the window", () => {
        jest.useFakeTimers();
        const { container } = renderList({ onReorder });
        makeScrollable(container, 0);
        // jsdom has no layout: say the page is 3000 px tall in a window as tall as the window is.
        Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: 3000 });
        Object.defineProperty(document.documentElement, "clientHeight", { configurable: true, value: window.innerHeight });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), window.innerHeight - 5);
        jest.advanceTimersByTime(160);

        expect(document.documentElement.scrollTop).toBeGreaterThan(0);
        expect(document.documentElement.scrollTop).toBeLessThanOrEqual(3000 - window.innerHeight);
        pointerUp(handle(1), window.innerHeight - 5);
    });

    it("steps once every 16 ms, and not before", () => {
        jest.useFakeTimers();
        layout([1, 2, 3, 4], { top: 0, height: 300 });
        const { container } = renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), 295);
        jest.advanceTimersByTime(15);
        expect(container.scrollTop).toBe(0);

        // 67 px into a 72 px zone: 6 + 22 * 67 / 72 px per tick.
        jest.advanceTimersByTime(1);
        expect(container.scrollTop).toBeCloseTo(26.47, 1);
        jest.advanceTimersByTime(16);
        expect(container.scrollTop).toBeCloseTo(52.94, 1);

        pointerUp(handle(1), 295);
    });

    it("keeps the carried row under the pointer as the container scrolls itself", () => {
        jest.useFakeTimers();
        layout([1, 2, 3, 4], { top: 0, height: 100 });
        const { container } = renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), 95);
        expect(row(1).style.transform).toBe("translateY(70px)");
        expect(row(3).style.transform).toBe("");

        jest.advanceTimersByTime(1000);

        expect(container.scrollTop).toBe(700);
        expect(row(1).style.transform).toBe("translateY(174px)");
        expect(row(4).style.transform).toBe("translateY(-58px)");
        pointerUp(handle(1), 95);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 4, 1]);
    });

    it("stops its timer and listeners when the drag ends, however it ends", () => {
        jest.useFakeTimers();
        const { container } = renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        expect(jest.getTimerCount()).toBe(1);
        pointerUp(handle(1), FIRST_ROW_MIDDLE);
        expect(jest.getTimerCount()).toBe(0);

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        fireEvent.pointerCancel(handle(1), { pointerId: 1 });
        expect(jest.getTimerCount()).toBe(0);

        // A scroll after the drag moves nothing.
        container.scrollTop = 116;
        fireEvent.scroll(container);
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });
});

describe("useSortableList: cancelling a drag", () => {
    it("ends the drag with no call on pointercancel, and a later release does nothing", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        fireEvent.pointerCancel(handle(1), { pointerId: 1 });

        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("ends the drag with no call when the pointer capture is lost", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        fireEvent.lostPointerCapture(handle(1), { pointerId: 1 });

        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("keeps carrying the row when another pointer is cancelled or loses its capture", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        fireEvent.pointerCancel(handle(1), { pointerId: 2 });
        fireEvent.lostPointerCapture(handle(1), { pointerId: 2 });

        expect(row(1).style.transform).toBe("translateY(116px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("ignores the capture lost by its own release at the drop", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        fireEvent.lostPointerCapture(handle(1), { pointerId: 1 });

        expect(onReorder).toHaveBeenCalledTimes(1);
    });

    it("ends the drag with no call on Escape, and keeps that Escape from whatever would close around the list", () => {
        const onParentKeyDown = jest.fn<void, []>();
        renderList({ onReorder, onParentKeyDown });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        const notPrevented = fireEvent.keyDown(handle(1), { key: "Escape" });

        expect(notPrevented).toBe(false);
        expect(onParentKeyDown).not.toHaveBeenCalled();
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("keeps carrying the row, and leaves the key alone, when a key other than Escape is pressed", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        const notPrevented = fireEvent.keyDown(handle(1), { key: "Enter" });

        expect(notPrevented).toBe(true);
        expect(row(1).style.transform).toBe("translateY(116px)");
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("never touches an Escape when no drag is running", () => {
        const onParentKeyDown = jest.fn<void, []>();
        renderList({ onReorder, onParentKeyDown });

        const notPrevented = fireEvent.keyDown(handle(1), { key: "Escape" });

        expect(notPrevented).toBe(true);
        expect(onParentKeyDown).toHaveBeenCalledTimes(1);
    });

    it("never touches an Escape once the drag is over", () => {
        const onParentKeyDown = jest.fn<void, []>();
        renderList({ onReorder, onParentKeyDown });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(fireEvent.keyDown(handle(1), { key: "Escape" })).toBe(true);
        expect(onParentKeyDown).toHaveBeenCalledTimes(1);
    });

    function expectEscapeToCloseOnlyAfterTheDrag(wrap: (child: React.ReactNode, onClose: () => void) => React.JSX.Element): void {
        const onClose = jest.fn<void, []>();
        render(wrap(<Harness onReorder={onReorder} />, onClose));
        makeScrollable(screen.getByTestId("container"));

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        fireEvent.keyDown(handle(1), { key: "Escape" });

        expect(onClose).not.toHaveBeenCalled();
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);

        fireEvent.keyDown(handle(1), { key: "Escape" });
        expect(onClose).toHaveBeenCalledTimes(1);
    }

    it("does not close a Dialog with the Escape that cancels a drag, and still closes it with the next", () => {
        expectEscapeToCloseOnlyAfterTheDrag((child, onClose) => (
            <Dialog open onClose={onClose}>
                {child}
            </Dialog>
        ));
    });

    it("does not close a Drawer with the Escape that cancels a drag, and still closes it with the next", () => {
        expectEscapeToCloseOnlyAfterTheDrag((child, onClose) => (
            <Drawer anchor="bottom" open onClose={onClose}>
                {child}
            </Drawer>
        ));
    });

    it("cancels the drag, calling nothing, when the ids change", () => {
        const { setIds } = renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        setIds([1, 2, 3]);

        expect(screen.getAllByTestId(/^row-/)).toHaveLength(3);
        expect(dragStyleCounts()).toEqual([0, 0, 0]);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("cancels the drag when the same rows come in another order", () => {
        const { setIds } = renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        setIds([2, 1, 3, 4]);

        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("cancels the drag, calling nothing, when the list becomes disabled", () => {
        const view = render(<Harness onReorder={onReorder} />);
        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);

        view.rerender(<Harness onReorder={onReorder} disabled />);

        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("removes its listeners and timer when the list unmounts mid-drag", () => {
        jest.useFakeTimers();
        const view = render(<Harness onReorder={onReorder} />);
        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(jest.getTimerCount()).toBe(1);

        view.unmount();

        expect(jest.getTimerCount()).toBe(0);
        expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(true);
        expect(onReorder).not.toHaveBeenCalled();
    });
});

describe("useSortableList: a pointer that cannot drag", () => {
    it("starts nothing for a right click", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE, { button: 2 });
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116, { button: 2 });

        expect(onReorder).not.toHaveBeenCalled();
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });

    it("ignores a second finger while a drag runs", () => {
        renderList({ onReorder });
        const secondFinger = { pointerId: 2, pointerType: "touch" };

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        pointerDown(handle(4), FOURTH_ROW_MIDDLE, secondFinger);
        pointerMove(handle(4), 0, secondFinger);
        pointerUp(handle(4), 0, secondFinger);

        // The first pointer is still carrying its row.
        expect(row(1).style.transform).toBe("translateY(116px)");
        expect(onReorder).not.toHaveBeenCalled();
        pointerUp(handle(1), FIRST_ROW_MIDDLE + 116);
        expect(onReorder).toHaveBeenCalledTimes(1);
        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
    });

    it("starts nothing when a row's element is missing, and says why", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        renderList({ onReorder, unregisteredRow: 3 });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(onReorder).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });
});

describe("useSortableList: pointer capture", () => {
    it("captures the pointer on the pressed handle and releases that capture from there at the drop", () => {
        const calls: Array<{ call: "set" | "release"; target: Element; pointerId: number }> = [];
        jest.spyOn(Element.prototype, "setPointerCapture").mockImplementation(function (this: Element, pointerId: number): void {
            calls.push({ call: "set", target: this, pointerId });
        });
        jest.spyOn(Element.prototype, "releasePointerCapture").mockImplementation(function (this: Element, pointerId: number): void {
            calls.push({ call: "release", target: this, pointerId });
        });
        renderList({ onReorder });
        const finger = { pointerId: 7, pointerType: "touch" };

        pointerDown(handle(2), 80, finger);
        pointerMove(handle(2), 100, finger);
        pointerUp(handle(2), 100, finger);

        expect(calls.map(({ call, pointerId }) => ({ call, pointerId }))).toEqual([
            { call: "set", pointerId: 7 },
            { call: "release", pointerId: 7 },
        ]);
        expect(calls[0].target).toBe(handle(2));
        expect(calls[1].target).toBe(handle(2));
    });

    it("never writes a float's rounding noise into a transform", () => {
        const { container } = renderList({ onReorder });
        container.scrollTop = 0.1 + 0.2;

        pointerDown(handle(2), 80);
        // The scroll is 0.3 - (0.1 + 0.2) = -5.5e-17 px: nothing, but written as it is it would read as an exponent.
        container.scrollTop = 0.3;
        fireEvent.scroll(container);

        expect(row(2).style.transform).toBe("translateY(0px)");
        pointerUp(handle(2), 80);
    });
});

describe("useSortableList: pointer capture that throws", () => {
    it("starts nothing, and says why, when setPointerCapture throws", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {
            throw new DOMException("InvalidPointerId", "NotFoundError");
        });
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(warn).toHaveBeenCalledTimes(1);
        expect(onReorder).not.toHaveBeenCalled();
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });

    it("can drag again once setPointerCapture works", () => {
        jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Element.prototype, "setPointerCapture").mockImplementationOnce(() => {
            throw new DOMException("InvalidPointerId", "NotFoundError");
        });
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(onReorder).toHaveBeenCalledTimes(1);
    });

    it("still ends the drag, with a warning, when releasePointerCapture throws at the drop, and a second drag then works", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Element.prototype, "releasePointerCapture").mockImplementation(() => {
            throw new DOMException("InvalidPointerId", "NotFoundError");
        });
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(onReorder).toHaveBeenCalledWith([2, 3, 1, 4]);
        expect(warn).toHaveBeenCalledTimes(1);

        layout([2, 3, 1, 4]);
        dragBy(handle(4), FOURTH_ROW_MIDDLE, FOURTH_ROW_MIDDLE - 58);
        expect(onReorder).toHaveBeenCalledTimes(2);
        expect(onReorder).toHaveBeenLastCalledWith([2, 3, 4, 1]);
    });

    it("still ends the drag, with a warning, when releasePointerCapture throws on pointercancel, and a second drag then works", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Element.prototype, "releasePointerCapture").mockImplementation(() => {
            throw new DOMException("InvalidPointerId", "NotFoundError");
        });
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        pointerMove(handle(1), FIRST_ROW_MIDDLE + 116);
        fireEvent.pointerCancel(handle(1), { pointerId: 1 });

        expect(warn).toHaveBeenCalledTimes(1);
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        expect(onReorder).toHaveBeenCalledTimes(1);
    });
});

describe("useSortableList: the arrow keys", () => {
    it("moves a row down one place with ArrowDown, keeping the key from scrolling the dialog", () => {
        renderList({ onReorder });

        const notPrevented = fireEvent.keyDown(handle(2), { key: "ArrowDown" });

        expect(notPrevented).toBe(false);
        expect(onReorder).toHaveBeenCalledTimes(1);
        expect(onReorder).toHaveBeenCalledWith([1, 3, 2, 4]);
        expect(rowOrder()).toEqual(["row-1", "row-3", "row-2", "row-4"]);
    });

    it("moves a row up one place with ArrowUp", () => {
        renderList({ onReorder });

        fireEvent.keyDown(handle(3), { key: "ArrowUp" });

        expect(onReorder).toHaveBeenCalledWith([1, 3, 2, 4]);
    });

    it("does nothing at the ends, yet still keeps the key from scrolling the dialog", () => {
        renderList({ onReorder });

        expect(fireEvent.keyDown(handle(1), { key: "ArrowUp" })).toBe(false);
        expect(fireEvent.keyDown(handle(4), { key: "ArrowDown" })).toBe(false);

        expect(onReorder).not.toHaveBeenCalled();
    });

    it("leaves every other key to its default", () => {
        renderList({ onReorder });

        for (const key of ["Enter", " ", "Tab", "ArrowLeft", "ArrowRight", "Escape", "a"]) {
            expect(fireEvent.keyDown(handle(2), { key })).toBe(true);
        }

        expect(onReorder).not.toHaveBeenCalled();
    });

    it("does nothing while a pointer drag is running, yet still keeps the key from scrolling", () => {
        renderList({ onReorder });

        pointerDown(handle(1), FIRST_ROW_MIDDLE);
        const notPrevented = fireEvent.keyDown(handle(2), { key: "ArrowDown" });
        pointerUp(handle(1), FIRST_ROW_MIDDLE);

        expect(notPrevented).toBe(false);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("moves the same row again with a second press, for a move that applies at once", () => {
        renderList({ onReorder });

        fireEvent.keyDown(handle(2), { key: "ArrowDown" });
        fireEvent.keyDown(handle(2), { key: "ArrowDown" });

        expect(onReorder).toHaveBeenNthCalledWith(1, [1, 3, 2, 4]);
        expect(onReorder).toHaveBeenNthCalledWith(2, [1, 3, 4, 2]);
    });

    it("gives focus back to the handle after a move that applies at once", () => {
        renderList({ onReorder });
        handle(2).focus();

        fireEvent.keyDown(handle(2), { key: "ArrowDown" });

        expect(focusedElement()).toBe(handle(2));
    });

    it("gives focus back to the moved row's handle once the call has settled, the browser having dropped it meanwhile", async () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        renderList({ onReorder });
        handle(2).focus();

        fireEvent.keyDown(handle(2), { key: "ArrowDown" });
        handle(2).blur();
        expect(focusedElement()).toBe(document.body);
        await act(async () => call.resolve());

        expect(focusedElement()).toBe(handle(2));
    });

    it("gives focus back even when the call is refused", async () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        renderList({ onReorder, onError });
        handle(2).focus();

        fireEvent.keyDown(handle(2), { key: "ArrowDown" });
        handle(2).blur();
        await act(async () => call.reject(new Error("refused")));

        expect(focusedElement()).toBe(handle(2));
    });

    it("gives focus back when a dialog's focus trap moved it to the list's container meanwhile", async () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        renderList({ onReorder });
        handle(2).focus();
        const container = screen.getByTestId("container");
        container.tabIndex = -1;

        fireEvent.keyDown(handle(2), { key: "ArrowDown" });
        container.focus();
        await act(async () => call.resolve());

        expect(focusedElement()).toBe(handle(2));
    });

    it("does not take focus from something else it moved to meanwhile", async () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        renderList({ onReorder });
        handle(2).focus();

        fireEvent.keyDown(handle(2), { key: "ArrowDown" });
        screen.getByTestId("elsewhere").focus();
        await act(async () => call.resolve());

        expect(focusedElement()).toBe(screen.getByTestId("elsewhere"));
    });

    it("does not move focus after a drop with the pointer", () => {
        renderList({ onReorder });
        screen.getByTestId("elsewhere").focus();

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(focusedElement()).toBe(screen.getByTestId("elsewhere"));
    });

    it("does not put focus anywhere after a drop with the pointer when nothing had it", () => {
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(focusedElement()).toBe(document.body);
    });

    it("gives focus back once for a keyboard move, not again at a later commit", () => {
        renderList({ onReorder });
        handle(2).focus();
        fireEvent.keyDown(handle(2), { key: "ArrowDown" });
        expect(focusedElement()).toBe(handle(2));
        handle(2).blur();
        layout([1, 3, 2, 4]);

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(focusedElement()).toBe(document.body);
    });
});

describe("useSortableList: locked handles", () => {
    it("locks every handle, and ignores a drag and an arrow, when disabled", () => {
        renderList({ onReorder, disabled: true });

        expect(handlesDisabled()).toEqual([true, true, true, true]);
        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        fireEvent.keyDown(handle(2), { key: "ArrowDown" });

        expect(onReorder).not.toHaveBeenCalled();
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });

    it("locks the handle of a list of one row", () => {
        renderList({ onReorder, initialIds: [1] });

        expect(handlesDisabled()).toEqual([true]);
        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        fireEvent.keyDown(handle(1), { key: "ArrowDown" });

        expect(onReorder).not.toHaveBeenCalled();
    });

    it("enables the handles again when disabled goes away", () => {
        const view = render(<Harness onReorder={onReorder} disabled />);
        expect(handlesDisabled()).toEqual([true, true, true, true]);

        view.rerender(<Harness onReorder={onReorder} />);

        expect(handlesDisabled()).toEqual([false, false, false, false]);
    });
});

describe("useSortableList: a call that settles later", () => {
    it("keeps the new order on screen and locks every handle while the call is pending", () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(rowOrder()).toEqual(["row-2", "row-3", "row-1", "row-4"]);
        expect(handlesDisabled()).toEqual([true, true, true, true]);
        expect(isReordering()).toBe(true);
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });

    it("ignores a second drag and an arrow while the call is pending", () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        layout([2, 3, 1, 4]);
        dragBy(handle(4), FOURTH_ROW_MIDDLE, FOURTH_ROW_MIDDLE - 116);
        fireEvent.keyDown(handle(2), { key: "ArrowDown" });

        expect(onReorder).toHaveBeenCalledTimes(1);
        expect(rowOrder()).toEqual(["row-2", "row-3", "row-1", "row-4"]);
    });

    it("keeps the order and enables the handles when the call fulfils", async () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        renderList({ onReorder, onError });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        await act(async () => call.resolve());

        expect(rowOrder()).toEqual(["row-2", "row-3", "row-1", "row-4"]);
        expect(handlesDisabled()).toEqual([false, false, false, false]);
        expect(isReordering()).toBe(false);
        expect(onError).not.toHaveBeenCalled();
    });

    it("brings the old order back, tells onError and enables the handles when the call is refused", async () => {
        const call = deferred();
        const refusal = new Error("The order is stale");
        onReorder.mockReturnValue(call.promise);
        renderList({ onReorder, onError });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        await act(async () => call.reject(refusal));

        expect(rowOrder()).toEqual(["row-1", "row-2", "row-3", "row-4"]);
        expect(handlesDisabled()).toEqual([false, false, false, false]);
        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError).toHaveBeenCalledWith(refusal);
        expect(onReorder).toHaveBeenCalledTimes(1);
    });

    it("can move again once the call has fulfilled", async () => {
        const call = deferred();
        onReorder.mockReturnValueOnce(call.promise);
        renderList({ onReorder, onError });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        await act(async () => call.resolve());
        layout([2, 3, 1, 4]);
        dragBy(handle(4), FOURTH_ROW_MIDDLE, FOURTH_ROW_MIDDLE - 58);

        expect(onReorder).toHaveBeenCalledTimes(2);
        expect(onReorder).toHaveBeenLastCalledWith([2, 3, 4, 1]);
    });

    it("can move again after a refusal", async () => {
        const call = deferred();
        onReorder.mockReturnValueOnce(call.promise);
        renderList({ onReorder, onError });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        await act(async () => call.reject(new Error("refused")));
        fireEvent.keyDown(handle(1), { key: "ArrowDown" });

        expect(onReorder).toHaveBeenCalledTimes(2);
        expect(onReorder).toHaveBeenLastCalledWith([2, 1, 3, 4]);
    });

    it("shows the order the parent re-read meanwhile when the call is refused", async () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        const { setIds } = renderList({ onReorder, onError });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        // The server answered 409, and the parent read the group again: it now holds the real order.
        setIds([3, 1, 2, 4]);
        expect(rowOrder()).toEqual(["row-2", "row-3", "row-1", "row-4"]);
        await act(async () => call.reject(new Error("409")));

        expect(rowOrder()).toEqual(["row-3", "row-1", "row-2", "row-4"]);
        expect(onError).toHaveBeenCalledTimes(1);
    });

    it("shows the parent's list as given when the pending order no longer names its rows", async () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        const { setIds } = renderList({ onReorder, onError });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        // The parent read the list again and a row is gone, so the order being saved fits nothing on screen.
        setIds([4, 3, 5]);

        expect(rowOrder()).toEqual(["row-4", "row-3", "row-5"]);
        await act(async () => call.resolve());
        expect(rowOrder()).toEqual(["row-4", "row-3", "row-5"]);
        expect(handlesDisabled()).toEqual([false, false, false]);
    });

    it("logs a refusal that nothing handles rather than swallowing it", async () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        renderList({ onReorder });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        await act(async () => call.reject(new Error("refused")));

        expect(warn).toHaveBeenCalledTimes(1);
        expect(rowOrder()).toEqual(["row-1", "row-2", "row-3", "row-4"]);
    });

    it("treats a synchronous throw as a refusal", () => {
        const failure = new Error("boom");
        onReorder.mockImplementation(() => {
            throw failure;
        });
        renderList({ onReorder, onError });

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        expect(onError).toHaveBeenCalledWith(failure);
        expect(rowOrder()).toEqual(["row-1", "row-2", "row-3", "row-4"]);
        expect(handlesDisabled()).toEqual([false, false, false, false]);
        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
    });

    it("treats a synchronous throw from an arrow key as a refusal too", () => {
        const failure = new Error("boom");
        onReorder.mockImplementation(() => {
            throw failure;
        });
        renderList({ onReorder, onError });

        fireEvent.keyDown(handle(2), { key: "ArrowDown" });

        expect(onError).toHaveBeenCalledWith(failure);
        expect(handlesDisabled()).toEqual([false, false, false, false]);
    });

    it("settles under React.StrictMode, as the app's root runs it, which mounts every effect twice", async () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        render(
            <React.StrictMode>
                <Harness onReorder={onReorder} onError={onError} />
            </React.StrictMode>
        );
        makeScrollable(screen.getByTestId("container"));

        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);
        expect(handlesDisabled()).toEqual([true, true, true, true]);
        await act(async () => call.resolve());

        expect(onReorder).toHaveBeenCalledTimes(1);
        expect(rowOrder()).toEqual(["row-2", "row-3", "row-1", "row-4"]);
        expect(handlesDisabled()).toEqual([false, false, false, false]);
        expect(onError).not.toHaveBeenCalled();
    });

    it("sets nothing and tells nobody when the list unmounts while a call is pending", async () => {
        const call = deferred();
        onReorder.mockReturnValue(call.promise);
        const view = render(<Harness onReorder={onReorder} onError={onError} />);
        dragBy(handle(1), FIRST_ROW_MIDDLE, FIRST_ROW_MIDDLE + 116);

        view.unmount();
        await act(async () => call.reject(new Error("refused")));

        expect(onError).not.toHaveBeenCalled();
    });
});

describe("useSortableList: what it returns", () => {
    const items: Row[] = [{ id: 1 }, { id: 2 }];

    it("lists the items as given while nothing is pending", () => {
        const view = renderHook(() => useSortableList({ items, getId, onReorder }));

        expect(view.result.current.items).toBe(items);
        expect(view.result.current.reordering).toBe(false);
    });

    it("hands out the same ref callback for the same row on every render", () => {
        const view = renderHook(() => useSortableList({ items, getId, onReorder }));
        const rowRef = view.result.current.rowRef(1);
        const buttonRef = view.result.current.handleProps(1).buttonRef;

        view.rerender();

        expect(view.result.current.rowRef(1)).toBe(rowRef);
        expect(view.result.current.handleProps(1).buttonRef).toBe(buttonRef);
        expect(view.result.current.rowRef(2)).not.toBe(rowRef);
    });

    it("forgets the ref callback of a row that unmounted", () => {
        const view = renderHook(() => useSortableList({ items, getId, onReorder }));
        const first = view.result.current.rowRef(2);
        first(document.createElement("div"));

        first(null);

        expect(view.result.current.rowRef(2)).not.toBe(first);
    });

    it("keeps the callback a row was given in place of one React is swapping out", () => {
        const view = renderHook(() => useSortableList({ items, getId, onReorder }));
        const element = document.createElement("div");
        // A row that was re-keyed: the old element detaches, which forgets the callback, and the new one attaches.
        const old = view.result.current.rowRef(2);
        old(element);
        old(null);
        old(element);
        // The next render asks again, gets a new callback, and only then does React detach the old one.
        const replacement = view.result.current.rowRef(2);
        expect(replacement).not.toBe(old);

        old(null);
        replacement(element);

        expect(view.result.current.rowRef(2)).toBe(replacement);
    });
});

describe("the shared drag test utility", () => {
    interface SeenPointer {
        type: string;
        pointerId: number;
        pointerType: string;
        button: number;
        clientX: number;
        clientY: number;
    }

    const created: HTMLElement[] = [];

    afterEach(() => {
        for (const element of created.splice(0)) element.remove();
    });

    /** A bare element that records the pointer events it receives, in order. */
    function recordingTarget(): { target: HTMLElement; seen: SeenPointer[] } {
        const target = document.createElement("div");
        document.body.appendChild(target);
        created.push(target);
        const seen: SeenPointer[] = [];
        for (const type of ["pointerdown", "pointermove", "pointerup"]) {
            target.addEventListener(type, event => {
                if (!(event instanceof PointerEvent)) throw new Error(`${type} is not a PointerEvent`);
                const { pointerId, pointerType, button, clientX, clientY } = event;
                seen.push({ type, pointerId, pointerType, button, clientX, clientY });
            });
        }
        return { target, seen };
    }

    it("plays a press, one move and a release of pointer 1 as a mouse, unless told otherwise", () => {
        const { target, seen } = recordingTarget();

        dragBy(target, 30, 90);

        expect(seen).toEqual([
            { type: "pointerdown", pointerId: 1, pointerType: "mouse", button: 0, clientX: 20, clientY: 30 },
            { type: "pointermove", pointerId: 1, pointerType: "mouse", button: 0, clientX: 20, clientY: 90 },
            { type: "pointerup", pointerId: 1, pointerType: "mouse", button: 0, clientX: 20, clientY: 90 },
        ]);
    });

    it("plays the same gesture as a finger when asked", () => {
        const { target, seen } = recordingTarget();

        dragBy(target, 30, 90, "touch");

        expect(seen.map(event => event.pointerType)).toEqual(["touch", "touch", "touch"]);
    });

    it("installs one PointerEvent class however often it is asked", () => {
        const installed = window.PointerEvent;

        installPointerEvents();

        expect(window.PointerEvent).toBe(installed);
    });

    it("lets pointer capture be called and checked without a real pointer", () => {
        const element = document.createElement("div");

        element.setPointerCapture(7);
        element.releasePointerCapture(7);

        expect(element.setPointerCapture).toHaveBeenCalledWith(7);
        expect(element.releasePointerCapture).toHaveBeenCalledWith(7);
    });

    it("gives an element its box by test id and every other element a zero box", () => {
        const known = document.createElement("div");
        known.setAttribute("data-testid", "known");
        const other = document.createElement("div");
        mockBoxes({ known: { top: 40, height: 50 } });

        expect(known.getBoundingClientRect()).toMatchObject({ top: 40, bottom: 90, height: 50, left: 0, width: 300 });
        expect(other.getBoundingClientRect()).toMatchObject({ top: 0, bottom: 0, height: 0, left: 0, width: 0 });
    });
});

describe("useSortableList: the whole row as a handle", () => {
    const onReorder = jest.fn<void, [number[]]>();
    const onOpenRow = jest.fn<void, [number]>();
    const TOUCH = { pointerType: "touch" };

    beforeEach(() => {
        jest.useFakeTimers();
        onReorder.mockReset();
        onOpenRow.mockReset();
        stubPointerCapture();
        layout([1, 2, 3, 4]);
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    function open(id: number): HTMLElement {
        return screen.getByTestId(`open-${id}`);
    }

    it("carries a row grabbed by its body with a mouse, and its trailing click opens nothing", () => {
        renderList({ onReorder, onOpenRow });
        pointerDown(open(1), FIRST_ROW_MIDDLE);
        pointerMove(open(1), FIRST_ROW_MIDDLE + 20);
        pointerMove(row(1), FOURTH_ROW_MIDDLE);
        pointerUp(row(1), FOURTH_ROW_MIDDLE);
        fireEvent.click(open(1), { detail: 1 });

        expect(onReorder.mock.calls).toEqual([[[2, 3, 4, 1]]]);
        expect(onOpenRow).not.toHaveBeenCalled();
    });

    it("still opens the row on a click that wobbles less than the threshold", () => {
        renderList({ onReorder, onOpenRow });
        pointerDown(open(1), FIRST_ROW_MIDDLE);
        pointerMove(open(1), FIRST_ROW_MIDDLE + 5);
        pointerUp(open(1), FIRST_ROW_MIDDLE + 5);
        fireEvent.click(open(1), { detail: 1 });

        expect(onOpenRow.mock.calls).toEqual([[1]]);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("opens a row clicked after a drag, and one opened from the keyboard", () => {
        renderList({ onReorder, onOpenRow });
        pointerDown(open(1), FIRST_ROW_MIDDLE);
        pointerMove(open(1), FIRST_ROW_MIDDLE + 20);
        pointerUp(row(1), FIRST_ROW_MIDDLE + 20);
        fireEvent.click(open(1), { detail: 0 });
        pointerDown(open(2), 80);
        pointerUp(open(2), 80);
        fireEvent.click(open(2), { detail: 1 });

        expect(onOpenRow.mock.calls).toEqual([[1], [2]]);
    });

    it("carries a row a finger has pressed for a moment, and keeps the page from scrolling meanwhile", () => {
        renderList({ onReorder, onOpenRow });
        pointerDown(open(1), FIRST_ROW_MIDDLE, TOUCH);
        act(() => {
            jest.advanceTimersByTime(250);
        });
        expect(fireEvent.touchMove(row(1))).toBe(false);
        // The finger's first capture was the button's; the row taking it over must not end the drag.
        fireEvent.lostPointerCapture(open(1), { pointerId: 1 });
        pointerMove(row(1), FOURTH_ROW_MIDDLE, TOUCH);
        pointerUp(row(1), FOURTH_ROW_MIDDLE, TOUCH);

        expect(onReorder.mock.calls).toEqual([[[2, 3, 4, 1]]]);
        expect(fireEvent.touchMove(row(1))).toBe(true);
    });

    it("leaves a swipe to the page: a finger that moves at once lifts nothing", () => {
        renderList({ onReorder, onOpenRow });
        pointerDown(open(1), FIRST_ROW_MIDDLE, TOUCH);
        pointerMove(open(1), FIRST_ROW_MIDDLE + 20, TOUCH);
        act(() => {
            jest.advanceTimersByTime(1000);
        });
        expect(fireEvent.touchMove(row(1))).toBe(true);
        pointerUp(open(1), FOURTH_ROW_MIDDLE, TOUCH);

        expect(dragStyleCounts()).toEqual([0, 0, 0, 0]);
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("lifts nothing when the press starts in a field of the row", () => {
        renderList({ onReorder, onOpenRow });
        const amount = screen.getByTestId("amount-1");
        pointerDown(amount, FIRST_ROW_MIDDLE);
        pointerMove(amount, FOURTH_ROW_MIDDLE);
        pointerUp(amount, FOURTH_ROW_MIDDLE);

        expect(onReorder).not.toHaveBeenCalled();
    });

    it("lifts nothing while the list is disabled", () => {
        renderList({ onReorder, onOpenRow, disabled: true });
        pointerDown(open(1), FIRST_ROW_MIDDLE);
        pointerMove(open(1), FOURTH_ROW_MIDDLE);
        pointerUp(open(1), FOURTH_ROW_MIDDLE);

        expect(onReorder).not.toHaveBeenCalled();
    });

    it("moves the row once when the grip inside it is dragged", () => {
        renderList({ onReorder, onOpenRow });
        dragBy(handle(1), FIRST_ROW_MIDDLE, FOURTH_ROW_MIDDLE);

        expect(onReorder.mock.calls).toEqual([[[2, 3, 4, 1]]]);
    });

    it("forgets a press when the list unmounts before it became a drag", () => {
        const { unmount } = render(<Harness onReorder={onReorder} onOpenRow={onOpenRow} />);
        pointerDown(open(1), FIRST_ROW_MIDDLE, TOUCH);
        unmount();

        expect(jest.getTimerCount()).toBe(0);
    });
});
