import { jest } from "@jest/globals";
import { fireEvent } from "@testing-library/react";
import { installPointerEvent } from "../../../shared/hooks/tapGesture.testutil";

/*
 * What a pointer drag needs from jsdom 16, which has no PointerEvent, no pointer capture and no layout.
 * Shared by the sortable hook's test and each list's test; named `.testutil.ts` so CRA's testMatch does
 * not collect it as an empty suite.
 */

/** The x every simulated pointer sits at: the rows are stacked, so only y matters. */
const POINTER_X = 20;

const BOX_WIDTH = 300;

/**
 * Without a PointerEvent class @testing-library falls back to a bare Event, which carries no
 * pointerId, pointerType or clientY, so a drag would look like a pointer standing still. This installs
 * the MouseEvent-backed stand-in the tap-guard tests already use (the same as useCardDrag.test.ts's).
 * Idempotent; call it at module scope.
 */
export function installPointerEvents(): void {
    installPointerEvent();
}

/** jsdom lacks pointer capture: calling the absent methods would throw. Call it in beforeEach. */
export function stubPointerCapture(): void {
    Element.prototype.setPointerCapture = jest.fn<void, [number]>();
    Element.prototype.releasePointerCapture = jest.fn<void, [number]>();
}

export interface MockBox {
    top: number;
    height: number;
}

/**
 * Gives each element whose data-testid is a key of `boxes` that box (left 0, width 300); every other
 * element gets a zero box. Spies on getBoundingClientRect, so restore it with jest.restoreAllMocks().
 */
export function mockBoxes(boxes: Record<string, MockBox>): void {
    const byTestId = new Map(Object.entries(boxes));
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element): DOMRect {
        const testId = this.getAttribute("data-testid");
        const box = testId === null ? undefined : byTestId.get(testId);
        const top = box?.top ?? 0;
        const height = box?.height ?? 0;
        const width = box === undefined ? 0 : BOX_WIDTH;
        return { top, bottom: top + height, left: 0, right: width, width, height, x: 0, y: top, toJSON: () => ({}) };
    });
}

/**
 * One whole drag with pointer 1: a press at `fromY`, a single move to `toY`, a release at `toY`.
 * `toY - fromY` is how far the row travels.
 */
export function dragBy(handle: HTMLElement, fromY: number, toY: number, pointerType: "mouse" | "touch" = "mouse"): void {
    fireEvent.pointerDown(handle, { pointerId: 1, pointerType, button: 0, clientX: POINTER_X, clientY: fromY });
    fireEvent.pointerMove(handle, { pointerId: 1, pointerType, clientX: POINTER_X, clientY: toY });
    fireEvent.pointerUp(handle, { pointerId: 1, pointerType, button: 0, clientX: POINTER_X, clientY: toY });
}
