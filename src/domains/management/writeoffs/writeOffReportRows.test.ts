import { describe, it, expect } from "@jest/globals";
import {
    NO_FILTERS, filterRows, hasActiveFilter, inputerOptions, nextSort, reasonOptions, selectSortDir, sortRows,
    summariseRows, toReportRows,
} from "./writeOffReportRows";
import type { WriteOffMonthReportTO, WriteOffTO } from "./types";

function entry(id: number, overrides: Partial<WriteOffTO> = {}): WriteOffTO {
    return {
        id, itemType: "PRODUCT", itemId: 1, itemName: `Item ${id}`, quantity: 1, unit: "PIECES",
        reason: "SPOILAGE", reasonLabel: "Spoilage", reasonGroup: "WASTE", note: null,
        branchId: "b", branchName: "Main", staffId: 3, inputerName: "Ali", source: "MANUAL",
        recordedAt: "2026-12-01T10:00:00", createdAt: "2026-12-01T10:00:00", costMissingReason: null, deletable: false,
        ...overrides,
    };
}

function report(overrides: Partial<WriteOffMonthReportTO> = {}): WriteOffMonthReportTO {
    return {
        reportId: 1, month: "2026-12", from: "2026-12-01", to: "2026-12-31",
        showMoney: true, totalCost: 0, uncostedLines: 0, entries: [], entryCosts: {},
        ...overrides,
    };
}

const staffFood = { reason: "STAFF_FOOD", reasonLabel: "Staff Food", reasonGroup: "STAFF_MEALS" } as const;

describe("writeOffReportRows", () => {
    describe("toReportRows", () => {
        it("should order rows newest first, then by id highest first, when times tie", () => {
            const rows = toReportRows(report({
                entries: [
                    entry(1, { recordedAt: "2026-12-02T10:00:00" }),
                    entry(4, { recordedAt: "2026-12-03T10:00:00" }),
                    entry(7, { recordedAt: "2026-12-02T10:00:00" }),
                ],
            }));

            expect(rows.map(r => r.entry.id)).toEqual([4, 7, 1]);
        });

        it("should take the cost from entryCosts and leave it null when the entry has none", () => {
            const rows = toReportRows(report({ entries: [entry(1), entry(2)], entryCosts: { "1": 2.5 } }));

            expect(rows.find(r => r.entry.id === 1)?.cost).toBe(2.5);
            expect(rows.find(r => r.entry.id === 2)?.cost).toBeNull();
        });

        it("should key a staff member by id and an unlinked row by the typed name", () => {
            const rows = toReportRows(report({
                entries: [
                    entry(3, { staffId: 8, inputerName: "Omar" }),
                    entry(2, { staffId: null, inputerName: "Zed" }),
                    entry(1, { staffId: null, inputerName: null }),
                ],
            }));

            expect(rows.map(r => [r.inputerKey, r.inputerName])).toEqual([
                ["staff-8", "Omar"], ["name-Zed", "Zed"], ["name-", "Unknown"],
            ]);
        });
    });

    describe("filter options", () => {
        const rows = toReportRows(report({
            entries: [
                entry(1, { staffId: 8, inputerName: "omar" }),
                entry(2, { staffId: 3, inputerName: "Ali" }),
                entry(3, { staffId: 8, inputerName: "omar", ...staffFood }),
                entry(4, { staffId: null, inputerName: "Zed" }),
            ],
        }));

        it("should list each inputer once, by name, when several rows share a person", () => {
            expect(inputerOptions(rows)).toEqual([
                { key: "staff-3", label: "Ali" }, { key: "staff-8", label: "omar" }, { key: "name-Zed", label: "Zed" },
            ]);
        });

        it("should list each reason that occurs once, by label", () => {
            expect(reasonOptions(rows)).toEqual([
                { key: "SPOILAGE", label: "Spoilage" }, { key: "STAFF_FOOD", label: "Staff Food" },
            ]);
        });
    });

    describe("filterRows", () => {
        const rows = toReportRows(report({
            entries: [
                entry(1, { staffId: 8, inputerName: "Omar", itemName: "Mozzarella" }),
                entry(2, { staffId: 3, inputerName: "Ali", itemName: "Pepperoni" }),
                entry(3, { staffId: 8, inputerName: "Omar", itemName: "Pepperoni Pizza", ...staffFood }),
            ],
        }));
        const ids = (filters: Partial<typeof NO_FILTERS>): number[] =>
            filterRows(rows, { ...NO_FILTERS, ...filters }).map(r => r.entry.id).sort();

        it("should keep every row when no filter is set", () => {
            expect(ids({})).toEqual([1, 2, 3]);
        });

        it("should keep one person's rows when filtered by inputer", () => {
            expect(ids({ inputers: ["staff-8"] })).toEqual([1, 3]);
        });

        it("should keep the rows of any of the picked people", () => {
            expect(ids({ inputers: ["staff-8", "staff-3"] })).toEqual([1, 2, 3]);
        });

        it("should keep one reason's rows when filtered by reason", () => {
            expect(ids({ reasons: ["STAFF_FOOD"] })).toEqual([3]);
        });

        it("should match the item text anywhere in the name, ignoring case and outer spaces", () => {
            expect(ids({ item: "  PEPP " })).toEqual([2, 3]);
        });

        it("should require every set filter to match when several are combined", () => {
            expect(ids({ inputers: ["staff-8"], item: "pepp" })).toEqual([3]);
            expect(ids({ inputers: ["staff-3"], reasons: ["STAFF_FOOD"] })).toEqual([]);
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

    describe("sortRows", () => {
        const rows = toReportRows(report({
            entries: [
                entry(1, { itemName: "Mozzarella", quantity: 500, recordedAt: "2026-12-01T10:00:00" }),
                entry(2, { itemName: "basil", quantity: 20, recordedAt: "2026-12-03T10:00:00" }),
                entry(3, { itemName: "Dough", quantity: null, recordedAt: "2026-12-02T10:00:00" }),
            ],
            entryCosts: { "1": 1.25, "2": 0.05 },
        }));
        const order = (column: "item" | "quantity" | "cost" | "date", dir: "asc" | "desc"): number[] =>
            sortRows(rows, { column, dir }).map(r => r.entry.id);

        it("should keep the report's newest-first order when nothing is sorted", () => {
            expect(sortRows(rows, null).map(r => r.entry.id)).toEqual([2, 3, 1]);
        });

        it("should sort item names A to Z ignoring case", () => {
            expect(order("item", "asc")).toEqual([2, 3, 1]);
            expect(order("item", "desc")).toEqual([1, 3, 2]);
        });

        it("should sort by cost with an uncosted line last in both directions", () => {
            expect(order("cost", "desc")).toEqual([1, 2, 3]);
            expect(order("cost", "asc")).toEqual([2, 1, 3]);
        });

        it("should sort by quantity with a missing quantity last", () => {
            expect(order("quantity", "desc")).toEqual([1, 2, 3]);
        });

        it("should sort by date oldest first when ascending", () => {
            expect(order("date", "asc")).toEqual([1, 3, 2]);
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

    describe("summariseRows", () => {
        const rows = toReportRows(report({
            entries: [entry(1), entry(2), entry(3)],
            entryCosts: { "1": 0.1, "2": 0.2 },
        }));

        it("should total the costed rows to 3 decimals and count the uncosted one when money is shown", () => {
            expect(summariseRows(rows, true)).toEqual({ entryCount: 3, totalCost: 0.3, uncostedLines: 1 });
        });

        it("should give a zero total for no rows when money is shown", () => {
            expect(summariseRows([], true)).toEqual({ entryCount: 0, totalCost: 0, uncostedLines: 0 });
        });

        it("should give only the entry count when money is not shown", () => {
            expect(summariseRows(rows, false)).toEqual({ entryCount: 3, totalCost: null, uncostedLines: 0 });
        });
    });
});
