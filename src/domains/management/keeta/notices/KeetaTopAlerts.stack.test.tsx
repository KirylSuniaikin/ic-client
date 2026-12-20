import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Factoryless jest.mock(): automocks; stacking has nothing to do with the sound or the API.
jest.mock("../../_shared/hooks/useAlertAudio");
jest.mock("../../../../shared/api/keetaOrders");

import { useAlertAudio } from "../../_shared/hooks/useAlertAudio";
import { KeetaOrderFeedContext } from "../orders/KeetaOrderFeedContext";
import { publishIntakeBottom } from "../orders/intake/intakeFootprint";
import { KeetaOrderIntake } from "../orders/intake/KeetaOrderIntake";
import { makeKeetaOrderFeed, makeKeetaOrderPush, makeKeetaOrderState, makeKeetaPushEmitter } from "../orders/keetaOrderFixtures.testutil";
import type { KeetaOrderFeed } from "../orders/types";
import { KeetaOrderNotices } from "./KeetaOrderNotices";

const INTAKE_BOTTOM_PX = 288;

function stubPanelBottom(): void {
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function getRect(this: Element): DOMRect {
        const isPanel = this.getAttribute("data-testid") === "keeta-intake-panel";
        return { x: 0, y: 0, top: 0, left: 0, right: 0, width: 0, height: 0, bottom: isPanel ? INTAKE_BOTTOM_PX : 0, toJSON: () => ({}) };
    });
}

function screenOf(feed: KeetaOrderFeed): JSX.Element {
    return (
        <KeetaOrderFeedContext.Provider value={feed}>
            <KeetaOrderIntake />
            <KeetaOrderNotices />
        </KeetaOrderFeedContext.Provider>
    );
}

function noticesTop(): string {
    return window.getComputedStyle(screen.getByTestId("keeta-notices")).top;
}

beforeEach(() => {
    jest.mocked(useAlertAudio).mockReturnValue({ stopSound: jest.fn<void, []>() });
    stubPanelBottom();
});

afterEach(() => {
    jest.restoreAllMocks();
    act(() => publishIntakeBottom(0));
});

describe("Keeta top alerts: the notices stack below the new-order panel", () => {
    it("sits 12 px below the panel while an order waits, and at 80 px once the list empties", () => {
        const emitter = makeKeetaPushEmitter();
        const waiting = makeKeetaOrderFeed({ onPush: emitter.onPush, newOrders: [makeKeetaOrderState()] });
        const view = render(screenOf(waiting));

        act(() =>
            emitter.emit(makeKeetaOrderPush({ event: "CANCEL_FAILED", message: "Keeta did not take the cancel", state: makeKeetaOrderState({ orderViewId: "756823555550202" }) }))
        );
        expect(noticesTop()).toBe(`${INTAKE_BOTTOM_PX + 12}px`);

        view.rerender(screenOf(makeKeetaOrderFeed({ onPush: emitter.onPush, newOrders: [] })));

        expect(noticesTop()).toBe("80px");
    });
});
