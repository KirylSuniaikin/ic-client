import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { useSortableList } from "../hooks/useSortableList";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../sortableDrag.testutil";
import { DragHandle } from "./DragHandle";
import type { DragHandleProps } from "./DragHandle";
import { ADMIN_TEXT_MUTED } from "./adminStyles";

installPointerEvents();

const NAME = "Reorder Pepperoni Medium";

function isStyleRule(rule: CSSRule): rule is CSSStyleRule {
    return "selectorText" in rule;
}

/**
 * The declarations emotion generated for an element, or for one of its pseudo-classes. jsdom's computed
 * style does not know touch-action, so those are read from the rule itself.
 */
function generatedRule(element: Element, pseudoClass = ""): CSSStyleDeclaration {
    const generatedClass = Array.from(element.classList).find(name => name.startsWith("css-"));
    if (generatedClass === undefined) throw new Error("the element has no generated style class");
    const selector = `.${generatedClass}${pseudoClass}`;
    for (const sheet of Array.from(document.styleSheets)) {
        for (const rule of Array.from(sheet.cssRules)) {
            if (isStyleRule(rule) && rule.selectorText === selector) return rule.style;
        }
    }
    throw new Error(`no style rule was generated for ${selector}`);
}

function handlers(): Omit<DragHandleProps, "ariaLabel" | "testId" | "disabled"> {
    return {
        buttonRef: jest.fn<void, [HTMLButtonElement | null]>(),
        onPointerDown: jest.fn<void, [React.PointerEvent<HTMLElement>]>(),
        onPointerMove: jest.fn<void, [React.PointerEvent<HTMLElement>]>(),
        onPointerUp: jest.fn<void, [React.PointerEvent<HTMLElement>]>(),
        onPointerCancel: jest.fn<void, [React.PointerEvent<HTMLElement>]>(),
        onLostPointerCapture: jest.fn<void, [React.PointerEvent<HTMLElement>]>(),
        onKeyDown: jest.fn<void, [React.KeyboardEvent<HTMLElement>]>(),
    };
}

function mountHandle(props: Partial<DragHandleProps> = {}): HTMLButtonElement {
    render(<DragHandle ariaLabel={NAME} testId="handle" disabled={false} {...handlers()} {...props} />);
    const button = screen.getByTestId("handle");
    if (!(button instanceof HTMLButtonElement)) throw new Error("the handle is not a button");
    return button;
}

afterEach(() => {
    jest.restoreAllMocks();
});

describe("DragHandle", () => {
    it("is a button named exactly as the caller worded it", () => {
        mountHandle();

        expect(screen.getByRole("button", { name: NAME })).toBeTruthy();
        expect(screen.getByTestId("handle").getAttribute("aria-label")).toBe(NAME);
    });

    it("takes whatever name it is given, in any language", () => {
        mountHandle({ ariaLabel: "نقل Pepperoni Medium" });

        expect(screen.getByRole("button", { name: "نقل Pepperoni Medium" })).toBeTruthy();
    });

    it("is enabled unless it is given disabled", () => {
        expect(mountHandle().disabled).toBe(false);
    });

    it("reflects disabled", () => {
        expect(mountHandle({ disabled: true }).disabled).toBe(true);
    });

    it("passes a press and a key to the handlers it was given", () => {
        const given = handlers();
        const button = mountHandle(given);

        fireEvent.pointerDown(button, { pointerId: 1, clientY: 10 });
        fireEvent.keyDown(button, { key: "ArrowDown" });

        expect(given.onPointerDown).toHaveBeenCalledTimes(1);
        expect(given.onKeyDown).toHaveBeenCalledTimes(1);
    });

    it("passes the rest of a pointer's life to its handlers too", () => {
        const given = handlers();
        const button = mountHandle(given);

        fireEvent.pointerMove(button, { pointerId: 1, clientY: 20 });
        fireEvent.pointerUp(button, { pointerId: 1, clientY: 20 });
        fireEvent.pointerCancel(button, { pointerId: 1 });
        fireEvent.lostPointerCapture(button, { pointerId: 1 });

        expect(given.onPointerMove).toHaveBeenCalledTimes(1);
        expect(given.onPointerUp).toHaveBeenCalledTimes(1);
        expect(given.onPointerCancel).toHaveBeenCalledTimes(1);
        expect(given.onLostPointerCapture).toHaveBeenCalledTimes(1);
    });

    it("hands its button element to buttonRef", () => {
        const given = handlers();

        const button = mountHandle(given);

        expect(given.buttonRef).toHaveBeenCalledWith(button);
    });

    it("takes the touch for itself, so a finger on the handle drags and a finger anywhere else still scrolls", () => {
        const rule = generatedRule(mountHandle());

        expect(rule.getPropertyValue("touch-action")).toBe("none");
    });

    it("cannot be selected or long-pressed into a callout, and shows a grabbing hand while held", () => {
        const button = mountHandle();
        const rule = generatedRule(button);

        expect(rule.getPropertyValue("cursor")).toBe("grab");
        expect(generatedRule(button, ":active").getPropertyValue("cursor")).toBe("grabbing");
        expect(rule.getPropertyValue("user-select")).toBe("none");
        expect(rule.getPropertyValue("-webkit-user-select")).toBe("none");
        expect(rule.getPropertyValue("-webkit-touch-callout")).toBe("none");
    });

    it("is a small icon button holding a small rounded grip, one arrow's size, so a row keeps its height", () => {
        const button = mountHandle();

        expect(button.classList.contains("MuiIconButton-sizeSmall")).toBe(true);
        const grip = screen.getByTestId("DragIndicatorRoundedIcon");
        expect(grip.classList.contains("MuiSvgIcon-fontSizeSmall")).toBe(true);
    });

    it("is tinted like the other admin icons and keeps its size in a squeezed row", () => {
        const rule = generatedRule(mountHandle());

        expect(rule.getPropertyValue("color")).toBe(ADMIN_TEXT_MUTED);
        expect(rule.getPropertyValue("flex-shrink")).toBe("0");
    });
});

describe("DragHandle driven by useSortableList", () => {
    const onReorder = jest.fn<void, [number[]]>();

    /** A list the way an admin list uses the pair: the hook's props spread onto the handle of each row. */
    function MiniList(): React.JSX.Element {
        const [ids, setIds] = useState([1, 2, 3]);
        const sortable = useSortableList({
            items: ids,
            getId: id => id,
            onReorder: next => {
                onReorder(next);
                setIds(next);
            },
        });
        return (
            <div>
                {sortable.items.map(id => (
                    <div key={id} data-testid={`row-${id}`} ref={sortable.rowRef(id)}>
                        <DragHandle ariaLabel={`Reorder item ${id}`} testId={`handle-${id}`} {...sortable.handleProps(id)} />
                    </div>
                ))}
            </div>
        );
    }

    function handleOf(id: number): HTMLElement {
        return screen.getByTestId(`handle-${id}`);
    }

    function rowOrder(): string[] {
        return screen.getAllByTestId(/^row-/).map(element => element.getAttribute("data-testid") ?? "");
    }

    beforeEach(() => {
        stubPointerCapture();
        mockBoxes({ "row-1": { top: 0, height: 50 }, "row-2": { top: 58, height: 50 }, "row-3": { top: 116, height: 50 } });
    });

    it("moves a row when its handle is dragged with the mouse or a finger", () => {
        render(<MiniList />);

        dragBy(handleOf(1), 25, 25 + 116);
        expect(onReorder).toHaveBeenLastCalledWith([2, 3, 1]);
        expect(rowOrder()).toEqual(["row-2", "row-3", "row-1"]);

        mockBoxes({ "row-2": { top: 0, height: 50 }, "row-3": { top: 58, height: 50 }, "row-1": { top: 116, height: 50 } });
        dragBy(handleOf(1), 141, 141 - 116, "touch");
        expect(onReorder).toHaveBeenLastCalledWith([1, 2, 3]);
        expect(onReorder).toHaveBeenCalledTimes(2);
    });

    it("moves a row with the arrow keys and keeps the focus on its handle", () => {
        render(<MiniList />);
        handleOf(2).focus();

        fireEvent.keyDown(handleOf(2), { key: "ArrowDown" });

        expect(onReorder).toHaveBeenCalledWith([1, 3, 2]);
        expect(rowOrder()).toEqual(["row-1", "row-3", "row-2"]);
        expect(screen.getByRole("button", { name: "Reorder item 2" })).toBe(handleOf(2));
        expect(handleOf(2)).toBe(document.activeElement);
    });
});
