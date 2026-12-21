import { describe, it, expect } from "@jest/globals";
import {
    currentCalendarMonth,
    inCanonicalOrder,
    isYearMonth,
    previousCalendarMonth,
    reportExportFallbackFilename,
    toMonthPrefix,
} from "./reportExport";
import type { ReportExportType } from "./types";

describe("toMonthPrefix", () => {
    it.each([
        ["2026-11", "nov-26"],
        ["2025-01", "jan-25"],
        ["2030-12", "dec-30"],
    ])("%s -> %s", (input, expected) => {
        expect(toMonthPrefix(input)).toBe(expected);
    });
});

describe("previousCalendarMonth / currentCalendarMonth", () => {
    it("rolls January back to December of the previous year", () => {
        expect(previousCalendarMonth(new Date(2026, 0, 15))).toBe("2025-12");
    });

    it("returns the month before for any other month", () => {
        expect(previousCalendarMonth(new Date(2026, 10, 30))).toBe("2026-10");
    });

    it("formats the current month as yyyy-MM", () => {
        expect(currentCalendarMonth(new Date(2026, 2, 1))).toBe("2026-03");
    });
});

describe("isYearMonth", () => {
    it.each(["2026-01", "2026-12", "1999-09"])("accepts %s", (value) => {
        expect(isYearMonth(value)).toBe(true);
    });

    it.each(["", "2026-13", "2026-00", "2026-1", "26-11", "2026-11-01", "nov-26"])("rejects %s", (value) => {
        expect(isYearMonth(value)).toBe(false);
    });
});

describe("inCanonicalOrder", () => {
    it("returns the selected types in SHIFTS, CONSUMPTION, PURCHASE, ACCOUNTING, BUSINESS_STATS order", () => {
        const selected = new Set<ReportExportType>(["BUSINESS_STATS", "ACCOUNTING", "SHIFTS", "PURCHASE"]);

        expect(inCanonicalOrder(selected)).toEqual(["SHIFTS", "PURCHASE", "ACCOUNTING", "BUSINESS_STATS"]);
    });

    it("returns an empty array when nothing is selected", () => {
        expect(inCanonicalOrder(new Set())).toEqual([]);
    });
});

describe("reportExportFallbackFilename", () => {
    it("names a single report as an Excel file with its slug", () => {
        expect(reportExportFallbackFilename("2026-11", ["BUSINESS_STATS"])).toBe("nov-26-business-stats.xlsx");
    });

    it("names two or more reports as a ZIP", () => {
        expect(reportExportFallbackFilename("2026-11", ["SHIFTS", "CONSUMPTION"])).toBe("nov-26-reports.xlsx");
    });

    it("treats duplicates of one type as a single report", () => {
        expect(reportExportFallbackFilename("2026-11", ["SHIFTS", "SHIFTS"])).toBe("nov-26-shifts.xlsx");
    });
});
