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

// Where the admin top bar ends when the page is at the top: the page's own 16 px padding (p-4), then the bar's
// two 8 px paddings around a 40 px control, and its 1 px border. Once the page scrolls the bar sticks to the top
// of the screen and ends higher, so this is the lowest it ever reaches.
const ADMIN_TOPBAR_BOTTOM_PX = 16 + 8 + 40 + 8 + 1;

interface Tier {
    minWidthPx: number;
    /** The declarations of the tier; read with getPropertyValue, as jsdom keeps stylesheet rules as plain CSSOM. */
    style: CSSStyleDeclaration;
}

function isMediaRule(rule: CSSRule): rule is CSSMediaRule {
    return "media" in rule && "cssRules" in rule;
}

function isStyleRule(rule: CSSRule): rule is CSSStyleRule {
    return "selectorText" in rule && "style" in rule;
}

/**
 * What the panel's `sx` set for each min-width tier, smallest first. jsdom's getComputedStyle ignores media
 * queries, so the responsive values are read off the stylesheet that emotion filled, by the panel's own class.
 */
function tiersOf(element: HTMLElement): Tier[] {
    const emotionClass = Array.from(element.classList).find(name => name.startsWith("css-"));
    const tiers: Tier[] = [];
    Array.from(document.styleSheets).forEach(sheet => {
        Array.from(sheet.cssRules)
            .filter(isMediaRule)
            .forEach(media => {
                const minWidth = /min-width:\s*(\d+)px/.exec(media.media.mediaText);
                if (minWidth === null) return;
                Array.from(media.cssRules)
                    .filter(isStyleRule)
                    .filter(rule => rule.selectorText === `.${emotionClass}`)
                    .forEach(rule => tiers.push({ minWidthPx: Number(minWidth[1]), style: rule.style }));
            });
    });
    return tiers.sort((a, b) => a.minWidthPx - b.minWidthPx);
}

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
    it("starts below the admin top bar, so that it never covers the bar's menu or branch controls", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        expect(parseFloat(window.getComputedStyle(panel()).top)).toBeGreaterThanOrEqual(ADMIN_TOPBAR_BOTTOM_PX);
    });

    it("never reaches below the bottom of the screen: its height is capped by what is left under its top", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        const style = window.getComputedStyle(panel());
        const cap = /^calc\(100dvh - (\d+)px\)$/.exec(style.maxHeight);
        expect(cap).not.toBeNull();
        expect(Number(cap?.[1])).toBeGreaterThanOrEqual(parseFloat(style.top));
    });

    it("takes the whole width less an 8 px gutter on each side on a phone", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        const phone = tiersOf(panel()).find(tier => tier.minWidthPx === 0);

        expect(phone).toBeDefined();
        expect(phone?.style.getPropertyValue("left")).toBe("8px");
        expect(phone?.style.getPropertyValue("right")).toBe("8px");
    });

    it("is a column of a set width against the right edge from the small breakpoint up", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] }));

        const tiers = tiersOf(panel());
        const wide = tiers[tiers.length - 1];

        expect(wide.minWidthPx).toBeGreaterThan(0);
        expect(wide.style.getPropertyValue("left")).toBe("auto");
        expect(wide.style.getPropertyValue("right")).toMatch(/^\d+px$/);
        expect(parseFloat(wide.style.getPropertyValue("width"))).toBeGreaterThan(0);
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
