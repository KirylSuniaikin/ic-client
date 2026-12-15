import type { SortDir } from "../accounting/entryView";
import type { WriteOffEntriesSortColumn, WriteOffReportEntriesTO, WriteOffTO } from "./types";

/** One line of the spoilage table: the sheet's Item, Weight/Unit, Reason, Inputer name, Date, Cost. */
export interface WriteOffReportRow {
    entry: WriteOffTO;
    inputerName: string;
    /** BD at cost. Null when the entry could not be costed, and always null below MANAGER. */
    cost: number | null;
}

/** The column filters, set from the table headers and applied by the server. An empty list matches everything. */
export interface WriteOffFilters {
    /** Inputer keys ("staff-<id>" / "name-<typed name>", as the server's options carry them); a row matches any. */
    inputers: string[];
    /** WriteOffReasons; a row matches any of them. */
    reasons: string[];
    /** Free text matched inside the item name; blank matches everything. */
    item: string;
}

export const NO_FILTERS: WriteOffFilters = { inputers: [], reasons: [], item: "" };

export type WriteOffSortColumn = WriteOffEntriesSortColumn;

/** One sorted column at a time; null keeps the report's own order, newest first. */
export interface WriteOffSort { column: WriteOffSortColumn; dir: SortDir }

/** The direction a column sorts in on its first click: names A→Z, numbers and dates biggest first. */
export const FIRST_SORT_DIR: Record<WriteOffSortColumn, SortDir> = {
    item: "asc", reason: "asc", inputer: "asc", quantity: "desc", date: "desc", cost: "desc",
};

export interface WriteOffFilterOption {
    key: string;
    label: string;
}

export interface WriteOffRowsSummary {
    entryCount: number;
    /** Null when the caller is not shown money. */
    totalCost: number | null;
    /** Entries in no total; 0 when the caller is not shown money. */
    uncostedLines: number;
}

/** One page of entries as table rows, in the server's order. The server already decided what the caller may see. */
export function toReportRows(page: Pick<WriteOffReportEntriesTO, "entries" | "entryCosts">): WriteOffReportRow[] {
    return page.entries.map(entry => ({
        entry,
        inputerName: entry.inputerName ?? "Unknown",
        cost: page.entryCosts[String(entry.id)] ?? null,
    }));
}

/**
 * The filters without a person or reason the month no longer has (deleted, or another month), so
 * a pick nobody can see in the checklist never leaves an empty table nobody can explain. Returns
 * the same object when nothing is dropped.
 */
export function pruneFilters(
    filters: WriteOffFilters, inputers: WriteOffFilterOption[], reasons: WriteOffFilterOption[],
): WriteOffFilters {
    const keptInputers = filters.inputers.filter(key => inputers.some(option => option.key === key));
    const keptReasons = filters.reasons.filter(key => reasons.some(option => option.key === key));
    if (keptInputers.length === filters.inputers.length && keptReasons.length === filters.reasons.length) return filters;
    return { inputers: keptInputers, reasons: keptReasons, item: filters.item };
}

export function hasActiveFilter(filters: WriteOffFilters): boolean {
    return filters.inputers.length > 0 || filters.reasons.length > 0 || filters.item.trim() !== "";
}

/** A header click on a sort-only column: off → its first direction → the other → off. */
export function nextSort(current: WriteOffSort | null, column: WriteOffSortColumn): WriteOffSort | null {
    const first = FIRST_SORT_DIR[column];
    if (current === null || current.column !== column) return { column, dir: first };
    if (current.dir === first) return { column, dir: first === "asc" ? "desc" : "asc" };
    return null;
}

/** A direction picked in a filter popover; picking the active one again turns the sort off. */
export function selectSortDir(current: WriteOffSort | null, column: WriteOffSortColumn, dir: SortDir): WriteOffSort | null {
    return current !== null && current.column === column && current.dir === dir ? null : { column, dir };
}
