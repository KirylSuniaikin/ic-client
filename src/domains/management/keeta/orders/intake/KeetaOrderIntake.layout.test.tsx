import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { screen } from "@testing-library/react";

// Factoryless jest.mock(): automocks; the layout has nothing to do with the sound or the API.
jest.mock("../../../_shared/hooks/useAlertAudio");
jest.mock("../../../../../shared/api/keetaOrders");

import { useAlertAudio } from "../../../_shared/hooks/useAlertAudio";
import { makeKeetaOrderFeed, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type { KeetaOrderStateTO } from "../types";
import { renderIntake } from "./keetaIntake.testutil";

const mockUseAlertAudio = jest.mocked(useAlertAudio);

function panel(): HTMLElement {
    return screen.getByTestId("keeta-intake-panel");
}

/** Eight orders, received a minute apart, handed over newest first. */
function longQueue(): KeetaOrderStateTO[] {
    return Array.from({ length: 8 }, (_unused, index) =>
        makeKeetaOrderState({
            orderId: 100 + index,
            orderViewId: `75682355555010${index + 1}`,
            receivedAt: `2026-10-23T12:0${index}:06`,
        })
    ).reverse();
}

beforeEach(() => {
    mockUseAlertAudio.mockReturnValue({ stopSound: jest.fn<void, []>() });
});

describe("KeetaOrderIntake: where the panel sits", () => {
    it("is an alert at the top centre of the screen, as the Jahez alert is", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        const style = window.getComputedStyle(panel());
        expect(style.position).toBe("fixed");
        expect(style.left).toBe("50%");
        expect(style.transform).toBe("translateX(-50%)");
    });

    it("is as wide as the Jahez alert: 85% of the screen, at most 600 px", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        const style = window.getComputedStyle(panel());
        expect(style.width).toBe("85vw");
        expect(style.maxWidth).toBe("600px");
    });

    it("never reaches below the bottom of the screen: its height is capped by the screen's", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        expect(window.getComputedStyle(panel()).maxHeight).toMatch(/^calc\(100dvh - \d+px\)$/);
    });
});

describe("KeetaOrderIntake: a long queue", () => {
    it("lists every waiting order, the oldest first, however many there are", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: longQueue() }));

        const cards = screen.getAllByTestId(/^keeta-intake-card-/);
        expect(cards.map(card => card.getAttribute("data-testid"))).toEqual(
            Array.from({ length: 8 }, (_unused, index) => `keeta-intake-card-75682355555010${index + 1}`)
        );
    });

    it("scrolls instead of squeezing: the panel scrolls and no card is shrunk to fit", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: longQueue() }));

        expect(window.getComputedStyle(panel()).overflowY).toBe("auto");
        screen.getAllByTestId(/^keeta-intake-card-/).forEach(card => {
            expect(window.getComputedStyle(card).flexShrink).toBe("0");
        });
    });
});
