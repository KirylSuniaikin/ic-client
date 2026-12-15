import type { TableSortChoice } from "../_shared/components/TableFilterBar";
import type { ShiftRow, StaffOption } from "./types";

export type ShiftSortColumn = "date" | "name" | "hours";
export type ShiftSortDir = "asc" | "desc";
export interface ShiftSort { column: ShiftSortColumn; dir: ShiftSortDir }

export interface ShiftFilters {
    /** Typed into the search: part of a staff name, case ignored. */
    search: string;
    /** Staff ids picked in the Person filter; [] is everyone. */
    staffIds: string[];
}

export const NO_SHIFT_FILTERS: ShiftFilters = { search: "", staffIds: [] };

/** The direction a column sorts in on its first click: newest, A → Z, longest. */
const FIRST_DIR: Record<ShiftSortColumn, ShiftSortDir> = { date: "desc", name: "asc", hours: "desc" };

/** A header click: first direction, the other one, then back to the order the report loaded in. */
export function nextShiftSort(current: ShiftSort | null, column: ShiftSortColumn): ShiftSort | null {
    const first = FIRST_DIR[column];
    if (current === null || current.column !== column) return { column, dir: first };
    if (current.dir === first) return { column, dir: first === "asc" ? "desc" : "asc" };
    return null;
}

function staffName(row: ShiftRow, staffById: ReadonlyMap<number, StaffOption>): string {
    return row.staffId === null ? "" : staffById.get(row.staffId)?.username ?? "";
}

/**
 * The rows the search and the Person filter let through. A row with nobody picked yet always shows:
 * it is one being filled in (just added), and it must be seen to be finished before Save.
 */
export function filterShiftRows(
    rows: ReadonlyArray<ShiftRow>, filters: ShiftFilters, staffById: ReadonlyMap<number, StaffOption>,
): ShiftRow[] {
    const needle = filters.search.trim().toLowerCase();
    return rows.filter(row => {
        if (row.staffId === null) return true;
        if (filters.staffIds.length > 0 && !filters.staffIds.includes(String(row.staffId))) return false;
        return needle === "" || staffName(row, staffById).toLowerCase().includes(needle);
    });
}

/**
 * Rows in the picked order; no sort keeps them as they are (newest first as loaded, added rows on
 * top), so a row being edited does not jump. Stable: ties keep that order. Empty values sort last.
 */
export function sortShiftRows(
    rows: ReadonlyArray<ShiftRow>, sort: ShiftSort | null, staffById: ReadonlyMap<number, StaffOption>,
): ShiftRow[] {
    if (sort === null) return [...rows];
    const sign = sort.dir === "asc" ? 1 : -1;
    const keyOf = (row: ShiftRow): string | number | null => {
        if (sort.column === "date") return row.shiftDate === "" ? null : `${row.shiftDate} ${row.startTime ?? ""}`;
        if (sort.column === "name") return staffName(row, staffById).toLowerCase() || null;
        return row.totalHours;
    };
    return [...rows].sort((a, b) => {
        const ka = keyOf(a);
        const kb = keyOf(b);
        if (ka === null || kb === null) return ka === kb ? 0 : ka === null ? 1 : -1;
        if (typeof ka === "number" && typeof kb === "number") return sign * (ka - kb);
        return sign * String(ka).localeCompare(String(kb));
    });
}

const SORT_LABELS: Record<ShiftSortColumn, Record<ShiftSortDir, string>> = {
    date: { desc: "Newest first", asc: "Oldest first" },
    name: { asc: "Name, A → Z", desc: "Name, Z → A" },
    hours: { desc: "Longest first", asc: "Shortest first" },
};

/** "" is the report's own order (newest first as loaded). */
export const SHIFT_SORT_CHOICES: ReadonlyArray<TableSortChoice> = [
    { value: "", label: "As entered (newest first)" },
    ...(["date", "name", "hours"] as const).flatMap(column => {
        const first = FIRST_DIR[column];
        const second: ShiftSortDir = first === "asc" ? "desc" : "asc";
        return [first, second].map(dir => ({ value: `${column}:${dir}`, label: SORT_LABELS[column][dir] }));
    }),
];

export function shiftSortKey(sort: ShiftSort | null): string {
    return sort === null ? "" : `${sort.column}:${sort.dir}`;
}

export function parseShiftSortKey(value: string): ShiftSort | null {
    const [column, dir] = value.split(":");
    if ((column === "date" || column === "name" || column === "hours") && (dir === "asc" || dir === "desc")) {
        return { column, dir };
    }
    return null;
}
