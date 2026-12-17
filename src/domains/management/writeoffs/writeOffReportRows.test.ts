import { describe, it, expect } from "@jest/globals";
import {
    NO_FILTERS, hasActiveFilter, nextSort, parseSortKey, pruneFilters, selectSortDir, sortChoices, sortKey, toReportRows,
} from "./writeOffReportRows";
import type { WriteOffTO } from "./types";

function entry(id: number, overrides: Partial<WriteOffTO> = {}): WriteOffTO {
    return {
        id, itemType: "PRODUCT", itemId: 1, itemName: `Item ${id}`, quantity: 1, unit: "PIECES",
        reason: "SPOILAGE", reasonLabel: "Spoilage", reasonGroup: "WASTE", note: null,
        branchId: "b", branchName: "Main", staffId: 3, inputerName: "Ali", source: "MANUAL",
        recordedAt: "2026-12-01T10:00:00", createdAt: "2026-12-01T10:00:00", costMissingReason: null, deletable: false,
        ...overrides,
    };
}

describe("writeOffReportRows", () => {
    describe("toReportRows", () => {
        it("should keep the server's order", () => {
            const rows = toReportRows({ entries: [entry(1), entry(4), entry(7)], entryCosts: {} });

            expect(rows.map(r => r.entry.id)).toEqual([1, 4, 7]);
        });

        it("should take the cost from entryCosts and leave it null when the entry has none", () => {
            const rows = toReportRows({ entries: [entry(1), entry(2)], entryCosts: { "1": 2.5 } });

            expect(rows.find(r => r.entry.id === 1)?.cost).toBe(2.5);
            expect(rows.find(r => r.entry.id === 2)?.cost).toBeNull();
        });

        it("should name a row with no inputer Unknown", () => {
            const rows = toReportRows({ entries: [entry(1, { staffId: null, inputerName: null })], entryCosts: {} });

            expect(rows[0].inputerName).toBe("Unknown");
        });
    });

    describe("pruneFilters", () => {
        const inputers = [{ key: "staff-3", label: "Ali" }];
        const reasons = [{ key: "SPOILAGE", label: "Spoilage" }];

        it("should drop a person or reason the month no longer has and keep the item text", () => {
            const filters = { inputers: ["staff-3", "staff-8"], reasons: ["STAFF_FOOD"], item: "dough" };

            expect(pruneFilters(filters, inputers, reasons)).toEqual({ inputers: ["staff-3"], reasons: [], item: "dough" });
        });

        it("should return the same object when nothing is dropped", () => {
            const filters = { inputers: ["staff-3"], reasons: ["SPOILAGE"], item: "" };

            expect(pruneFilters(filters, inputers, reasons)).toBe(filters);
        });
    });

    describe("hasActiveFilter", () => {
        it("should be false when nothing is set and for a blank item text", () => {
            expect(hasActiveFilter(NO_FILTERS)).toBe(false);
            expect(hasActiveFilter({ ...NO_FILTERS, item: "   " })).toBe(false);
        });

        it("should be true when any filter is set", () => {
            expect(hasActiveFilter({ ...NO_FILTERS, inputers: ["staff-3"] })).toBe(true);
            expect(hasActiveFilter({ ...NO_FILTERS, reasons: ["SPOILAGE"] })).toBe(true);
            expect(hasActiveFilter({ ...NO_FILTERS, item: "x" })).toBe(true);
        });
    });

    describe("nextSort / selectSortDir", () => {
        it("should cycle a number column biggest first, then smallest first, then off", () => {
            const first = nextSort(null, "cost");
            expect(first).toEqual({ column: "cost", dir: "desc" });
            const second = nextSort(first, "cost");
            expect(second).toEqual({ column: "cost", dir: "asc" });
            expect(nextSort(second, "cost")).toBeNull();
        });

        it("should start a text column A to Z and replace another column's sort", () => {
            expect(nextSort({ column: "cost", dir: "desc" }, "item")).toEqual({ column: "item", dir: "asc" });
        });

        it("should turn a popover sort off when the active direction is picked again", () => {
            expect(selectSortDir({ column: "item", dir: "asc" }, "item", "asc")).toBeNull();
            expect(selectSortDir({ column: "item", dir: "asc" }, "item", "desc")).toEqual({ column: "item", dir: "desc" });
        });
    });

    describe("sortKey / parseSortKey / sortChoices", () => {
        it("should round-trip a sort through its key, with \"\" for the report's own order", () => {
            expect(sortKey(null)).toBe("");
            expect(sortKey({ column: "cost", dir: "desc" })).toBe("cost:desc");
            expect(parseSortKey("cost:desc")).toEqual({ column: "cost", dir: "desc" });
            expect(parseSortKey("")).toBeNull();
            expect(parseSortKey("price:desc")).toBeNull();
            expect(parseSortKey("item:up")).toBeNull();
        });

        it("should offer Cost only with money", () => {
            expect(sortChoices(true, null).map(c => c.value)).toContain("cost:desc");
            expect(sortChoices(false, null).map(c => c.value)).not.toContain("cost:desc");
        });

        it("should add a header-set sort the list does not have, so the picker shows it", () => {
            const choices = sortChoices(true, { column: "cost", dir: "asc" });
            expect(choices[choices.length - 1]).toEqual({ value: "cost:asc", label: "Cost, low → high" });
            expect(sortChoices(true, { column: "cost", dir: "desc" })).toHaveLength(sortChoices(true, null).length);
        });
    });
});
