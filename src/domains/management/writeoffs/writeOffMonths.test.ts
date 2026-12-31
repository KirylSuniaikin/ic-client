import { describe, it, expect } from "@jest/globals";
import { toWriteOffMonths, toWriteOffReportCards, yearMonthLabel } from "./writeOffMonths";

describe("toWriteOffReportCards", () => {
    it("makes every report deletable for a caller who may delete any, still saying which are empty", () => {
        expect(toWriteOffReportCards([
            { reportId: 12, month: "2026-12", title: "dec-26-bh (2)", totalCost: 0, entryCount: 0 },
            { reportId: 9, month: "2026-12", title: "dec-26-bh", totalCost: 4.75, entryCount: 3 },
        ], "2026-12", true).map(c => [c.deletableId, c.empty])).toEqual([[12, true], [9, false]]);
    });

    it("makes one card per report, several in a month included, and marks the current month's", () => {
        expect(toWriteOffReportCards([
            { reportId: 12, month: "2026-12", title: "dec-26-bh (2)", totalCost: 0, entryCount: 0 },
            { reportId: 9, month: "2026-12", title: "dec-26-bh", totalCost: 4.75, entryCount: 3 },
            { reportId: 5, month: "2026-11", title: "nov-26-bh", totalCost: null, entryCount: null },
        ], "2026-12")).toEqual([
            { ref: 12, yearMonth: "2026-12", title: "dec-26-bh (2)", isCurrent: true, total: 0, deletableId: 12, empty: true },
            { ref: 9, yearMonth: "2026-12", title: "dec-26-bh", isCurrent: true, total: 4.75, deletableId: null, empty: false },
            { ref: 5, yearMonth: "2026-11", title: "nov-26-bh", isCurrent: false, total: null, deletableId: null, empty: false },
        ]);
    });
});

describe("yearMonthLabel", () => {
    it("names the month for people", () => {
        expect(yearMonthLabel("2026-12")).toBe("December 2026");
        expect(yearMonthLabel("2027-01")).toBe("January 2027");
    });
});

describe("toWriteOffMonths", () => {
    it("titles each month like a report and keeps the server's order", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11"]).map(m => m.title)).toEqual(["dec-26", "nov-26"]);
    });

    it("titles each month with the report name the server sent", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11"], null, { "2026-12": "dec-26-bh-al-hidd", "2026-11": "nov-26-bh-al-hidd" })
            .map(m => m.title)).toEqual(["dec-26-bh-al-hidd", "nov-26-bh-al-hidd"]);
    });

    it("falls back to the bare month for a month the server sent no name for", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11"], null, { "2026-12": "dec-26-bh-al-hidd" }).map(m => m.title))
            .toEqual(["dec-26-bh-al-hidd", "nov-26"]);
    });

    it("marks only the first (newest) month as the current one", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11", "2026-10"]).map(m => m.isCurrent)).toEqual([true, false, false]);
    });

    it("gives each month its total when the server sent totals, a missing month counting as 0", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11"], { "2026-11": 12.5 }).map(m => m.total)).toEqual([0, 12.5]);
    });

    it("gives no totals when the server sent none", () => {
        expect(toWriteOffMonths(["2026-12"]).map(m => m.total)).toEqual([null]);
    });

    it("returns nothing for no months", () => {
        expect(toWriteOffMonths([])).toEqual([]);
    });
});
