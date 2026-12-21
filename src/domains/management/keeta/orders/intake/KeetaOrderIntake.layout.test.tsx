import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Factoryless jest.mock(): automocks; the layout has nothing to do with the sound or the API.
jest.mock("../../../_shared/hooks/useAlertAudio");
jest.mock("../../../../../shared/api/keetaOrders");

import { useAlertAudio } from "../../../_shared/hooks/useAlertAudio";
import { makeKeetaOrderFeed, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import { KeetaOrderFeedContext } from "../KeetaOrderFeedContext";
import type { KeetaOrderFeed, KeetaOrderStateTO } from "../types";
import { KeetaOrderIntake } from "./KeetaOrderIntake";
import { publishIntakeBottom, useIntakeBottom } from "./intakeFootprint";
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

describe("KeetaOrderIntake: telling the notices where it ends", () => {
    function BottomReader(): JSX.Element {
        return <span data-testid="intake-bottom">{useIntakeBottom()}</span>;
    }

    function stubPanelBottom(bottom: number): void {
        jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function getRect(this: Element): DOMRect {
            const isPanel = this.getAttribute("data-testid") === "keeta-intake-panel";
            return { x: 0, y: 0, top: 0, left: 0, right: 0, width: 0, height: 0, bottom: isPanel ? bottom : 0, toJSON: () => ({}) };
        });
    }

    /** What a reader mounted now would see; the unmounted panel's own reader is gone. */
    function readBottom(): number {
        const probe = render(<BottomReader />);
        const value = Number(probe.container.textContent);
        probe.unmount();
        return value;
    }

    function renderWithReader(feed: KeetaOrderFeed): RenderResult {
        return render(
            <KeetaOrderFeedContext.Provider value={feed}>
                <KeetaOrderIntake />
                <BottomReader />
            </KeetaOrderFeedContext.Provider>
        );
    }

    afterEach(() => {
        jest.restoreAllMocks();
        act(() => publishIntakeBottom(0));
    });

    it("publishes the panel's bottom edge", () => {
        stubPanelBottom(240);

        renderWithReader(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        expect(screen.getByTestId("intake-bottom").textContent).toBe("240");
    });

    it("publishes 0 once the panel unmounts", () => {
        stubPanelBottom(240);
        const { unmount } = renderWithReader(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));
        expect(readBottom()).toBe(240);

        unmount();

        expect(readBottom()).toBe(0);
    });

    it("publishes 0 when the panel renders nothing because no order waits", () => {
        stubPanelBottom(240);
        const view = renderWithReader(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        view.rerender(
            <KeetaOrderFeedContext.Provider value={makeKeetaOrderFeed({ newOrders: [] })}>
                <KeetaOrderIntake />
                <BottomReader />
            </KeetaOrderFeedContext.Provider>
        );

        expect(screen.getByTestId("intake-bottom").textContent).toBe("0");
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
