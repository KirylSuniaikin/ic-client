import { describe, it, expect } from "@jest/globals";
import {
    filterShiftRows, nextShiftSort, NO_SHIFT_FILTERS, parseShiftSortKey, SHIFT_SORT_CHOICES, shiftSortKey, sortShiftRows,
} from "./shiftRowView";
import type { ShiftRow, StaffOption } from "./types";

const STAFF = new Map<number, StaffOption>([
    [1, { id: 1, username: "riley.cook", role: "COOK" }],
    [2, { id: 2, username: "zara.manager", role: "MANAGER" }],
]);

function row(id: string, overrides: Partial<ShiftRow>): ShiftRow {
    return { id, shiftDate: "2026-09-01", startTime: null, endTime: null, totalHours: null, staffId: 1, ...overrides };
}

const ROWS: ShiftRow[] = [
    row("a", { shiftDate: "2026-09-03", startTime: "17:00", totalHours: 6, staffId: 2 }),
    row("b", { shiftDate: "2026-09-01", startTime: "10:00", totalHours: 8, staffId: 1 }),
    row("c", { shiftDate: "", totalHours: null, staffId: 2 }),
    row("new", { staffId: null }),
];

describe("filterShiftRows", () => {
    it("lets everything through with no filters", () => {
        expect(filterShiftRows(ROWS, NO_SHIFT_FILTERS, STAFF)).toHaveLength(4);
    });

    it("keeps the picked people and a row with nobody picked yet", () => {
        expect(filterShiftRows(ROWS, { search: "", staffIds: ["1"] }, STAFF).map(r => r.id)).toEqual(["b", "new"]);
    });

    it("searches the name, case ignored", () => {
        expect(filterShiftRows(ROWS, { search: " ZARA ", staffIds: [] }, STAFF).map(r => r.id)).toEqual(["a", "c", "new"]);
    });
});

describe("sortShiftRows", () => {
    it("keeps the given order with no sort", () => {
        expect(sortShiftRows(ROWS, null, STAFF).map(r => r.id)).toEqual(["a", "b", "c", "new"]);
    });

    it("sorts by date either way, a dateless row last", () => {
        expect(sortShiftRows(ROWS.slice(0, 3), { column: "date", dir: "asc" }, STAFF).map(r => r.id)).toEqual(["b", "a", "c"]);
        expect(sortShiftRows(ROWS.slice(0, 3), { column: "date", dir: "desc" }, STAFF).map(r => r.id)).toEqual(["a", "b", "c"]);
    });

    it("sorts by name and by hours, empty values last", () => {
        expect(sortShiftRows(ROWS, { column: "name", dir: "asc" }, STAFF).map(r => r.id)).toEqual(["b", "a", "c", "new"]);
        expect(sortShiftRows(ROWS, { column: "hours", dir: "desc" }, STAFF).map(r => r.id)).toEqual(["b", "a", "c", "new"]);
        expect(sortShiftRows(ROWS, { column: "hours", dir: "asc" }, STAFF).map(r => r.id)).toEqual(["a", "b", "c", "new"]);
    });
});

describe("nextShiftSort", () => {
    it("cycles a column through its first direction, the other, then off", () => {
        const first = nextShiftSort(null, "date");
        expect(first).toEqual({ column: "date", dir: "desc" });
        const second = nextShiftSort(first, "date");
        expect(second).toEqual({ column: "date", dir: "asc" });
        expect(nextShiftSort(second, "date")).toBeNull();
        expect(nextShiftSort(second, "name")).toEqual({ column: "name", dir: "asc" });
    });
});

describe("sort keys", () => {
    it("round-trip every choice, the report's own order being the empty key", () => {
        SHIFT_SORT_CHOICES.forEach(choice => expect(shiftSortKey(parseShiftSortKey(choice.value))).toBe(choice.value));
        expect(SHIFT_SORT_CHOICES[0]).toEqual({ value: "", label: "As entered (newest first)" });
    });
});
