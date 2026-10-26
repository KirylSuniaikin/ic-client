import { describe, it, expect } from "@jest/globals";
import { formatAmount, formatPercent, formatUnitCost, isNegative } from "./costFormat";

describe("costFormat: formatPercent", () => {
    it("shows one decimal and a percent sign", () => {
        expect(formatPercent(28.4)).toBe("28.4%");
        expect(formatPercent(28.44)).toBe("28.4%");
        expect(formatPercent(30)).toBe("30.0%");
        expect(formatPercent(0)).toBe("0.0%");
        expect(formatPercent(-3.25)).toBe("-3.3%");
    });

    it("shows a dash, never zero, when there is no figure", () => {
        expect(formatPercent(null)).toBe("—");
        expect(formatPercent(undefined)).toBe("—");
        expect(formatPercent(Number.NaN)).toBe("—");
    });
});

describe("costFormat: formatUnitCost", () => {
    it("shows six decimals, so a cost per gram is not mistaken for one per kilogram", () => {
        expect(formatUnitCost(0.0045)).toBe("0.004500");
        expect(formatUnitCost(0.0135)).toBe("0.013500");
        expect(formatUnitCost(4.5)).toBe("4.500000");
        expect(formatUnitCost(0)).toBe("0.000000");
    });

    it("shows a dash for a figure that is not a number", () => {
        expect(formatUnitCost(Number.NaN)).toBe("—");
        expect(formatUnitCost(Number.POSITIVE_INFINITY)).toBe("—");
    });
});

describe("costFormat: formatAmount", () => {
    it("drops trailing zeros and keeps at most four decimals", () => {
        expect(formatAmount(120)).toBe("120");
        expect(formatAmount(0.5)).toBe("0.5");
        expect(formatAmount(12.3456)).toBe("12.3456");
        expect(formatAmount(12.34567)).toBe("12.3457");
        expect(formatAmount(0.0001)).toBe("0.0001");
        expect(formatAmount(0)).toBe("0");
    });

    it("shows a dash for a figure that is not a number", () => {
        expect(formatAmount(Number.NaN)).toBe("—");
    });
});

describe("costFormat: isNegative", () => {
    it("is true only below zero", () => {
        expect(isNegative(-0.001)).toBe(true);
        expect(isNegative(-12)).toBe(true);
        expect(isNegative(0)).toBe(false);
        expect(isNegative(2.6)).toBe(false);
    });

    it("is false for no figure", () => {
        expect(isNegative(null)).toBe(false);
        expect(isNegative(undefined)).toBe(false);
    });
});
