import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import { installPointerEvents } from "../../_shared/sortableDrag.testutil";
import { KeetaDragHandle } from "./KeetaDragHandle";
import type { KeetaDragHandleProps } from "./KeetaDragHandle";

// The grip itself is pinned in DragHandle.test.tsx; this pins the Keeta wording and that the wrapper forwards the rest.
installPointerEvents();

function handlers(): Omit<KeetaDragHandleProps, "label" | "testId" | "disabled"> {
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

function mountHandle(props: Partial<KeetaDragHandleProps> = {}): HTMLButtonElement {
    const testId = props.testId ?? "handle";
    render(<KeetaDragHandle label="Pepperoni Medium" disabled={false} {...handlers()} {...props} testId={testId} />);
    const button = screen.getByTestId(testId);
    if (!(button instanceof HTMLButtonElement)) throw new Error("the handle is not a button");
    return button;
}

afterEach(async () => {
    await i18n.changeLanguage("en");
});

describe("KeetaDragHandle", () => {
    it("is a button named after the row, with what to do with it", () => {
        mountHandle();

        expect(screen.getByRole("button", { name: "Move Pepperoni Medium: drag, or use the arrow keys" })).toBeTruthy();
    });

    it("is named in Arabic when the screen is", async () => {
        await i18n.changeLanguage("ar");

        mountHandle();

        expect(screen.getByRole("button", { name: "نقل Pepperoni Medium: اسحب، أو استخدم مفاتيح الأسهم" })).toBeTruthy();
    });

    it("leaves the handle enabled unless it is given disabled", () => {
        expect(mountHandle().disabled).toBe(false);
    });

    it("forwards disabled to the handle", () => {
        expect(mountHandle({ disabled: true }).disabled).toBe(true);
    });

    it("forwards its test id to the handle", () => {
        const button = mountHandle({ testId: "keeta-handle-7" });

        expect(button.getAttribute("data-testid")).toBe("keeta-handle-7");
    });

    it("forwards a pointer press and a key to the handlers it was given, and its button to buttonRef", () => {
        const given = handlers();
        const button = mountHandle(given);

        fireEvent.pointerDown(button, { pointerId: 1, clientY: 10 });
        fireEvent.keyDown(button, { key: "ArrowDown" });

        expect(given.onPointerDown).toHaveBeenCalledTimes(1);
        expect(given.onKeyDown).toHaveBeenCalledTimes(1);
        expect(given.buttonRef).toHaveBeenCalledWith(button);
    });
});
