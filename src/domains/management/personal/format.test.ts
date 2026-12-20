import { describe, it, expect } from "@jest/globals";
import { formatHours, formatIssuedLabel, formatMonthLabel, formatMonthName, formatPeriodRange } from "./format";

describe("formatHours", () => {
    it("prints a true zero as 0 h", () => {
        expect(formatHours(0)).toBe("0 h");
    });
    it("drops trailing zeros", () => {
        expect(formatHours(8)).toBe("8 h");
        expect(formatHours(12.5)).toBe("12.5 h");
    });
    it("rounds to two decimals", () => {
        expect(formatHours(7.256)).toBe("7.26 h");
    });
});

describe("formatPeriodRange", () => {
    it("prints both bounds from the response", () => {
        expect(formatPeriodRange("2026-11-01", "2026-11-11")).toBe("1 Nov – 11 Nov 2026");
    });
    it("falls back to the raw strings when a bound is unparseable", () => {
        expect(formatPeriodRange("nope", "2026-11-11")).toBe("nope – 2026-11-11");
    });
});

describe("formatMonthLabel", () => {
    it("prints the long month and year", () => {
        expect(formatMonthLabel("2026-11")).toBe("November 2026");
    });
    it("returns an unparseable value unchanged", () => {
        expect(formatMonthLabel("nope")).toBe("nope");
    });
});

describe("formatMonthName", () => {
    it("prints the long month without the year", () => {
        expect(formatMonthName("2026-12")).toBe("December");
    });
    it("returns an unparseable value unchanged", () => {
        expect(formatMonthName("nope")).toBe("nope");
    });
});

describe("formatIssuedLabel", () => {
    it("prefixes the issue date", () => {
        expect(formatIssuedLabel("2026-12-03T10:00:00Z")).toBe("Issued Dec 3, 2026");
    });
    it("is empty for an unparseable timestamp", () => {
        expect(formatIssuedLabel("nope")).toBe("");
    });
});
