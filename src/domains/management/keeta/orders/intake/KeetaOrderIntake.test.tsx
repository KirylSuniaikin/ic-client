import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, render, screen, within } from "@testing-library/react";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Factoryless jest.mock(): automocks; the sound is the hook's own business, the panel is tested for what it hands it.
jest.mock("../../../_shared/hooks/useAlertAudio");
jest.mock("../../../../../shared/api/keetaOrders");

import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { useAlertAudio } from "../../../_shared/hooks/useAlertAudio";
import theme, { BRAND_RED } from "../../../../../shared/utils/theme";
import { makeKeetaOrderFeed, makeKeetaOrderLine, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type { KeetaOrderComboLineTO, KeetaOrderStateTO } from "../types";
import { renderIntake } from "./keetaIntake.testutil";
import { KeetaOrderIntake } from "./KeetaOrderIntake";

const mockUseAlertAudio = jest.mocked(useAlertAudio);
const stopSound = jest.fn<void, []>();

// 12:00:10 in Bahrain: the fixture's order was received at 12:00:06, auto-accepts at 12:04:00 and is cancelled by
// Keeta at 12:05:00.
const NOW = new Date("2026-10-23T09:00:10Z");

const VIEW_ID = "756823555550101";
const OTHER_VIEW_ID = "756823555550102";

function pick(overrides: Partial<KeetaOrderComboLineTO> = {}): KeetaOrderComboLineTO {
    return {
        name: "Coca Cola",
        size: "",
        quantity: 1,
        description: "",
        note: null,
        noteTranslated: null,
        isThinDough: false,
        isGarlicCrust: false,
        unmapped: false,
        ...overrides,
    };
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function cardOf(orderViewId: string): HTMLElement {
    return screen.getByTestId(`keeta-intake-card-${orderViewId}`);
}

function linesOf(card: HTMLElement): string[] {
    return within(card).getAllByTestId("keeta-intake-line").map(line => line.textContent ?? "");
}

/** The colour the browser resolves for BRAND_RED, however it spells it: compared with what an element resolves to. */
function resolvedBrandRed(): string {
    const probe = document.createElement("span");
    probe.style.color = BRAND_RED;
    document.body.appendChild(probe);
    const resolved = window.getComputedStyle(probe).color;
    document.body.removeChild(probe);
    return resolved;
}

beforeEach(() => {
    mockUseAlertAudio.mockReturnValue({ stopSound });
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
});

afterEach(() => {
    jest.useRealTimers();
});

describe("KeetaOrderIntake: when it shows", () => {
    it("renders nothing while the integration is off", () => {
        const { container } = renderIntake(makeKeetaOrderFeed({ enabled: false, newOrders: [makeKeetaOrderState()] }));

        expect(container.innerHTML).toBe("");
        expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
    });

    it("renders nothing until the first list has answered", () => {
        const { container } = renderIntake(makeKeetaOrderFeed({ enabled: null, newOrders: [makeKeetaOrderState()] }));

        expect(container.innerHTML).toBe("");
    });

    it("renders nothing while no order is New", () => {
        const { container } = renderIntake(makeKeetaOrderFeed({ enabled: true, newOrders: [] }));

        expect(container.innerHTML).toBe("");
    });

    it("renders nothing without a feed to read, as outside the admin page", () => {
        const { container } = render(<KeetaOrderIntake />);

        expect(container.innerHTML).toBe("");
    });

    it("renders a panel with a card for the New order", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        expect(screen.getByTestId("keeta-intake-panel")).toBeTruthy();
        expect(screen.getByRole("region", { name: "New Keeta orders" })).toBe(screen.getByTestId("keeta-intake-panel"));
        expect(cardOf(VIEW_ID)).toBeTruthy();
    });

    it("floats over the page, above the full-screen dialogs and below the sheets, so that the reject sheet opens over it", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        const style = window.getComputedStyle(screen.getByTestId("keeta-intake-panel"));
        expect(style.position).toBe("fixed");
        expect(Number(style.zIndex)).toBeGreaterThan(theme.zIndex.modal);
        expect(Number(style.zIndex)).toBeLessThan(SHEET_Z_INDEX);
    });

    it("scrolls when its cards are taller than the screen, and never shrinks a card to fit", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        expect(window.getComputedStyle(screen.getByTestId("keeta-intake-panel")).overflowY).toBe("auto");
        expect(window.getComputedStyle(screen.getByTestId(`keeta-intake-card-${VIEW_ID}`)).flexShrink).toBe("0");
    });

    it("renders one card for each New order, the oldest first", () => {
        const older = makeKeetaOrderState({ orderViewId: VIEW_ID, orderId: 41, receivedAt: "2026-10-23T12:00:06" });
        const newer = makeKeetaOrderState({ orderViewId: OTHER_VIEW_ID, orderId: 42, receivedAt: "2026-10-23T12:01:30" });

        renderIntake(makeKeetaOrderFeed({ newOrders: [older, newer] }));

        const cards = screen.getAllByTestId(/^keeta-intake-card-/);
        expect(cards.map(card => card.getAttribute("data-testid"))).toEqual([
            `keeta-intake-card-${VIEW_ID}`,
            `keeta-intake-card-${OTHER_VIEW_ID}`,
        ]);
    });

    it("puts the oldest first even when the list reaches it the other way round", () => {
        const older = makeKeetaOrderState({ orderViewId: VIEW_ID, orderId: 41, receivedAt: "2026-10-23T12:00:06" });
        const newer = makeKeetaOrderState({ orderViewId: OTHER_VIEW_ID, orderId: 42, receivedAt: "2026-10-23T12:01:30" });

        renderIntake(makeKeetaOrderFeed({ newOrders: [newer, older] }));

        const cards = screen.getAllByTestId(/^keeta-intake-card-/);
        expect(cards[0].getAttribute("data-testid")).toBe(`keeta-intake-card-${VIEW_ID}`);
    });
});

describe("KeetaOrderIntake: the header", () => {
    it("names the order like the Jahez alert does: Keeta Order: # and the last four digits of Keeta's id", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ orderViewId: "756823555551234" })] }));

        expect(screen.getByText("Keeta Order: #1234")).toBeTruthy();
    });

    it("keeps the leading zeros of the number", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ orderViewId: "756823555550042" })] }));

        expect(screen.getByText("Keeta Order: #0042")).toBeTruthy();
    });

    it("shows the total in BHD, at the scale the backend sent it", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ total: "9.480" })] }));

        expect(textOf(`keeta-intake-total-${VIEW_ID}`)).toBe("Total price: 9.480 BHD");
    });

    it("leaves the total out when there is none", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ total: null })] }));

        expect(screen.queryByTestId(`keeta-intake-total-${VIEW_ID}`)).toBeNull();
        expect(cardOf(VIEW_ID).textContent).not.toContain("BHD");
    });
});

describe("KeetaOrderIntake: the items", () => {
    it("shows each line as quantity, name and size", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        expect(linesOf(cardOf(VIEW_ID))).toEqual([
            expect.stringContaining("2× Pepperoni (M)"),
            expect.stringContaining("2× Ranch Sauce Cup"),
        ]);
        expect(cardOf(VIEW_ID).textContent).not.toContain("Ranch Sauce Cup (");
    });

    it("shows the modifier rows of a line as the kitchen ticket builds them, and its note after them", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        const card = cardOf(VIEW_ID);
        ["+ Thin Dough", "+ Garlic Crust", "+ Mushroom x2", "+ Hot Honey Topping", "- NO Onion", "+ من فضلك قطعها شرائح صغيرة"].forEach(
            row => expect(within(card).getByText(row)).toBeTruthy()
        );
    });

    it("prefers the translated note, as the kitchen ticket does", () => {
        const line = makeKeetaOrderLine({ note: "من فضلك", noteTranslated: "No onions please" });

        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ lines: [line] })] }));

        expect(screen.getByText("+ No onions please")).toBeTruthy();
        expect(screen.queryByText("+ من فضلك")).toBeNull();
    });

    it("shows a line with no modifiers and no note as its headline alone", () => {
        const plain = makeKeetaOrderLine({
            name: "Coca Cola",
            size: "",
            quantity: 1,
            description: "",
            note: null,
            isThinDough: false,
            isGarlicCrust: false,
        });

        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ lines: [plain] })] }));

        expect(linesOf(cardOf(VIEW_ID))).toEqual(["1× Coca Cola"]);
    });

    it("nests the picks of a combo under their line, with their own rows and notes", () => {
        const combo = makeKeetaOrderLine({
            name: "Pizza Combo",
            size: "M",
            quantity: 1,
            description: "",
            note: null,
            isThinDough: false,
            isGarlicCrust: false,
            comboItems: [
                pick({ name: "Pepperoni", size: "M", description: "-(Onion)", isThinDough: true, note: "well done" }),
                pick({ name: "Coca Cola" }),
            ],
        });

        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ lines: [combo] })] }));

        const line = within(cardOf(VIEW_ID)).getByTestId("keeta-intake-line");
        const picks = within(line).getAllByTestId("keeta-intake-pick");
        expect(line.textContent).toContain("1× Pizza Combo (M)");
        expect(picks).toHaveLength(2);
        expect(picks[0].textContent).toContain("Pepperoni (M)");
        expect(within(picks[0]).getByText("+ Thin Dough")).toBeTruthy();
        expect(within(picks[0]).getByText("- NO Onion")).toBeTruthy();
        expect(within(picks[0]).getByText("+ well done")).toBeTruthy();
        expect(picks[1].textContent).toBe("Coca Cola");
    });

    it("marks a line and a pick the menu does not know as UNMAPPED, and nothing else", () => {
        const lines = [
            makeKeetaOrderLine({ name: "Unmapped Item", size: "", unmapped: true, description: "", note: null }),
            makeKeetaOrderLine({
                name: "Pizza Combo",
                size: "M",
                description: "",
                note: null,
                isThinDough: false,
                isGarlicCrust: false,
                comboItems: [pick({ name: "Unmapped Combo Item", unmapped: true }), pick({ name: "Coca Cola" })],
            }),
        ];

        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ lines, unmappedLines: 2 })] }));

        const card = cardOf(VIEW_ID);
        const marks = within(card).getAllByText("UNMAPPED");
        expect(marks).toHaveLength(2);
        const [unmappedLine, comboLine] = within(card).getAllByTestId("keeta-intake-line");
        expect(within(unmappedLine).getByText("UNMAPPED")).toBeTruthy();
        const [unmappedPick, mappedPick] = within(comboLine).getAllByTestId("keeta-intake-pick");
        expect(within(unmappedPick).getByText("UNMAPPED")).toBeTruthy();
        expect(within(mappedPick).queryByText("UNMAPPED")).toBeNull();
    });

    it("paints the UNMAPPED marks of a line and of a pick in the brand red, and not the name beside them", () => {
        const lines = [
            makeKeetaOrderLine({ name: "Unmapped Item", size: "", unmapped: true, description: "", note: null }),
            makeKeetaOrderLine({
                name: "Pizza Combo",
                size: "M",
                description: "",
                note: null,
                isThinDough: false,
                isGarlicCrust: false,
                comboItems: [pick({ name: "Unmapped Combo Item", unmapped: true })],
            }),
        ];

        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ lines, unmappedLines: 2 })] }));

        const brandRed = resolvedBrandRed();
        // An empty answer would make every comparison below true; the colour must have been resolved to a real one.
        expect(brandRed).toMatch(/^rgb/);
        const marks = within(cardOf(VIEW_ID)).getAllByText("UNMAPPED");
        expect(marks).toHaveLength(2);
        marks.forEach(mark => expect(window.getComputedStyle(mark).color).toBe(brandRed));
        const [unmappedLine] = within(cardOf(VIEW_ID)).getAllByTestId("keeta-intake-line");
        expect(window.getComputedStyle(unmappedLine).color).not.toBe(brandRed);
    });

    it("warns, above the buttons, how many items were not recognised", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ unmappedLines: 2 })] }));

        expect(textOf(`keeta-intake-unmapped-${VIEW_ID}`)).toBe("2 item(s) not recognised, check before accepting");
    });

    it("keeps the same wording for a single item: the copy has no plural to inflect", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ unmappedLines: 1 })] }));

        expect(textOf(`keeta-intake-unmapped-${VIEW_ID}`)).toBe("1 item(s) not recognised, check before accepting");
    });

    it("gives no warning when every item is recognised", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ unmappedLines: 0 })] }));

        expect(screen.queryByTestId(`keeta-intake-unmapped-${VIEW_ID}`)).toBeNull();
        expect(cardOf(VIEW_ID).textContent).not.toContain("not recognised");
    });

    it("says the items are not available when the state carries no lines", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ lines: null })] }));

        expect(screen.getByText("Items not available")).toBeTruthy();
        expect(within(cardOf(VIEW_ID)).queryByTestId("keeta-intake-line")).toBeNull();
    });

    it("says the items are not available, and breaks nothing, when a backend that has no lines yet sends none", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ lines: undefined, total: undefined })] }));

        expect(screen.getByText("Items not available")).toBeTruthy();
        expect(cardOf(VIEW_ID).textContent).not.toContain("BHD");
    });

    it("says the items are not available when the order has no lines at all", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState({ lines: [] })] }));

        expect(screen.getByText("Items not available")).toBeTruthy();
    });

    it("does not say the items are not available when it shows them", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        expect(screen.queryByText("Items not available")).toBeNull();
    });
});

describe("KeetaOrderIntake: the countdowns", () => {
    function renderOne(overrides: Partial<KeetaOrderStateTO> = {}): void {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState(overrides)] }));
    }

    it("counts down to the auto-accept and to Keeta's deadline, parsed as Bahrain time", () => {
        renderOne();

        expect(textOf(`keeta-intake-auto-accept-${VIEW_ID}`)).toBe("Auto-accept in 3:50");
        expect(textOf(`keeta-intake-deadline-${VIEW_ID}`)).toBe("Keeta cancels in 4:50");
    });

    it("ticks each second", () => {
        renderOne();

        act(() => {
            jest.advanceTimersByTime(1000);
        });
        expect(textOf(`keeta-intake-auto-accept-${VIEW_ID}`)).toBe("Auto-accept in 3:49");
        expect(textOf(`keeta-intake-deadline-${VIEW_ID}`)).toBe("Keeta cancels in 4:49");

        act(() => {
            jest.advanceTimersByTime(9000);
        });
        expect(textOf(`keeta-intake-auto-accept-${VIEW_ID}`)).toBe("Auto-accept in 3:40");
    });

    it("says it is auto-accepting once the auto-accept time is reached, while Keeta's countdown goes on", () => {
        renderOne();

        act(() => {
            jest.advanceTimersByTime(229_000);
        });
        expect(textOf(`keeta-intake-auto-accept-${VIEW_ID}`)).toBe("Auto-accept in 0:01");

        act(() => {
            jest.advanceTimersByTime(1000);
        });
        expect(textOf(`keeta-intake-auto-accept-${VIEW_ID}`)).toBe("Auto-accepting…");
        expect(textOf(`keeta-intake-deadline-${VIEW_ID}`)).toBe("Keeta cancels in 1:00");
    });

    it("keeps saying it is auto-accepting after the time, not a negative countdown", () => {
        renderOne();

        act(() => {
            jest.advanceTimersByTime(240_000);
        });

        expect(textOf(`keeta-intake-auto-accept-${VIEW_ID}`)).toBe("Auto-accepting…");
    });

    it("says it is past Keeta's deadline once that time is reached", () => {
        renderOne();

        act(() => {
            jest.advanceTimersByTime(290_000);
        });
        expect(textOf(`keeta-intake-deadline-${VIEW_ID}`)).toBe("Past Keeta's deadline");
    });

    it("starts at the switch for a time already in the past", () => {
        renderOne({ autoAcceptAt: "2026-10-23T12:00:00", confirmDeadline: "2026-10-23T12:00:05" });

        expect(textOf(`keeta-intake-auto-accept-${VIEW_ID}`)).toBe("Auto-accepting…");
        expect(textOf(`keeta-intake-deadline-${VIEW_ID}`)).toBe("Past Keeta's deadline");
    });

    it("shows only Keeta's countdown when the shop has auto-accept off", () => {
        renderOne({ autoAcceptAt: null });

        expect(screen.queryByTestId(`keeta-intake-auto-accept-${VIEW_ID}`)).toBeNull();
        expect(cardOf(VIEW_ID).textContent).not.toContain("Auto-accept");
        expect(textOf(`keeta-intake-deadline-${VIEW_ID}`)).toBe("Keeta cancels in 4:50");
    });

    it("shows no line for a deadline Keeta did not give", () => {
        renderOne({ confirmDeadline: null });

        expect(screen.queryByTestId(`keeta-intake-deadline-${VIEW_ID}`)).toBeNull();
        expect(textOf(`keeta-intake-auto-accept-${VIEW_ID}`)).toBe("Auto-accept in 3:50");
    });

    it("shows no line for a time that cannot be read, rather than claiming it has passed", () => {
        renderOne({ autoAcceptAt: "not a time" });

        expect(screen.queryByTestId(`keeta-intake-auto-accept-${VIEW_ID}`)).toBeNull();
    });

    it("counts each order against its own times", () => {
        const first = makeKeetaOrderState({ orderViewId: VIEW_ID, orderId: 41, autoAcceptAt: "2026-10-23T12:04:00" });
        const second = makeKeetaOrderState({
            orderViewId: OTHER_VIEW_ID,
            orderId: 42,
            receivedAt: "2026-10-23T12:01:00",
            autoAcceptAt: "2026-10-23T12:05:00",
        });

        renderIntake(makeKeetaOrderFeed({ newOrders: [first, second] }));

        expect(textOf(`keeta-intake-auto-accept-${VIEW_ID}`)).toBe("Auto-accept in 3:50");
        expect(textOf(`keeta-intake-auto-accept-${OTHER_VIEW_ID}`)).toBe("Auto-accept in 4:50");
    });
});

describe("KeetaOrderIntake: the sound", () => {
    it("hands the sound the New order that arrived last", () => {
        const older = makeKeetaOrderState({ orderViewId: VIEW_ID, orderId: 41, receivedAt: "2026-10-23T12:00:06" });
        const newer = makeKeetaOrderState({ orderViewId: OTHER_VIEW_ID, orderId: 42, receivedAt: "2026-10-23T12:01:30" });

        renderIntake(makeKeetaOrderFeed({ newOrders: [older, newer] }));

        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(newer, null);
        expect(mockUseAlertAudio.mock.calls[mockUseAlertAudio.mock.calls.length - 1][0]).toBe(newer);
    });

    it("names the newest by when it was received, not by where it stands in the list", () => {
        const older = makeKeetaOrderState({ orderViewId: VIEW_ID, orderId: 41, receivedAt: "2026-10-23T12:00:06" });
        const newer = makeKeetaOrderState({ orderViewId: OTHER_VIEW_ID, orderId: 42, receivedAt: "2026-10-23T12:01:30" });

        renderIntake(makeKeetaOrderFeed({ newOrders: [newer, older] }));

        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(newer, null);
    });

    it("breaks a tie in the second by Keeta's order id", () => {
        const lower = makeKeetaOrderState({ orderViewId: VIEW_ID, orderId: 41 });
        const higher = makeKeetaOrderState({ orderViewId: OTHER_VIEW_ID, orderId: 42 });

        renderIntake(makeKeetaOrderFeed({ newOrders: [higher, lower] }));

        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(higher, null);
    });

    it("never gives the sound a second trigger: the board's sound is a different hook", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        mockUseAlertAudio.mock.calls.forEach(call => expect(call[1]).toBeNull());
    });

    it("hands the sound the next order when one arrives, so that it starts again from the beginning", () => {
        const first = makeKeetaOrderState({ orderViewId: VIEW_ID, orderId: 41, receivedAt: "2026-10-23T12:00:06" });
        const second = makeKeetaOrderState({ orderViewId: OTHER_VIEW_ID, orderId: 42, receivedAt: "2026-10-23T12:01:30" });
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [first] }));
        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(first, null);

        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [first, second] }));

        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(second, null);
        expect(stopSound).not.toHaveBeenCalled();
    });

    it("keeps the sound going while some order still waits", () => {
        const first = makeKeetaOrderState({ orderViewId: VIEW_ID, orderId: 41, receivedAt: "2026-10-23T12:00:06" });
        const second = makeKeetaOrderState({ orderViewId: OTHER_VIEW_ID, orderId: 42, receivedAt: "2026-10-23T12:01:30" });
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [first, second] }));

        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [second] }));

        expect(stopSound).not.toHaveBeenCalled();
    });

    it("hands the sound null and stops it once the stack is empty", () => {
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));
        expect(stopSound).not.toHaveBeenCalled();

        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [] }));

        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(null, null);
        expect(stopSound).toHaveBeenCalledTimes(1);
    });

    it("stops the sound when the integration goes off with orders in the stack", () => {
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        view.rerenderWith(makeKeetaOrderFeed({ enabled: false, newOrders: [makeKeetaOrderState()] }));

        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(null, null);
        expect(stopSound).toHaveBeenCalledTimes(1);
    });

    it("does not stop a sound that was never started", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [] }));

        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(null, null);
        expect(stopSound).not.toHaveBeenCalled();
    });

    it("stops the sound when the panel goes away while orders wait, so that no loop is left that nothing can stop", () => {
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        view.unmount();

        expect(stopSound).toHaveBeenCalledTimes(1);
    });

    it("is silent for a feed that is not enabled, whatever list it holds", () => {
        renderIntake(makeKeetaOrderFeed({ enabled: false, newOrders: [makeKeetaOrderState()] }));

        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(null, null);
    });
});
