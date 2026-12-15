import type { SortDir } from "../accounting/entryView";
import type { WriteOffEntriesSortColumn, WriteOffReportEntriesTO, WriteOffTO } from "./types";

/** One line of the spoilage table: the sheet's Item, Weight/Unit, Reason, Inputer name, Date, Cost. */
export interface WriteOffReportRow {
    entry: WriteOffTO;
    inputerName: string;
    /** BD at cost. Null when the entry could not be costed, and always null below MANAGER. */
    cost: number | null;
}

/**
 * The filters, set from the filter bar above the table and applied by the server. An empty list
 * matches everything. The bar picks one person and one reason at a time; the server takes lists.
 */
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

const SORT_COLUMNS: readonly WriteOffSortColumn[] = ["item", "quantity", "reason", "inputer", "date", "cost"];

const SORT_LABELS: Record<WriteOffSortColumn, Record<SortDir, string>> = {
    item: { asc: "Item, A → Z", desc: "Item, Z → A" },
    quantity: { asc: "Weight, low → high", desc: "Weight, high → low" },
    reason: { asc: "Reason, A → Z", desc: "Reason, Z → A" },
    inputer: { asc: "Person, A → Z", desc: "Person, Z → A" },
    date: { asc: "Oldest first", desc: "Date, newest first" },
    cost: { asc: "Cost, low → high", desc: "Cost, high → low" },
};

export interface WriteOffSortChoice { value: string; label: string }

/** The sort as a "column:dir" key for the phone's Sort by list; "" is the report's own order, newest first. */
export function sortKey(sort: WriteOffSort | null): string {
    return sort === null ? "" : `${sort.column}:${sort.dir}`;
}

/** The sort a "column:dir" key names; null for "" or anything else the server does not sort by. */
export function parseSortKey(key: string): WriteOffSort | null {
    const [column, dir] = key.split(":");
    const known = SORT_COLUMNS.find(c => c === column);
    return known !== undefined && (dir === "asc" || dir === "desc") ? { column: known, dir } : null;
}

/**
 * The phone's Sort by choices: the report's own order, then each server sort column in its first
 * direction, Cost only with money. A sort set from a column header that is not in the list (the
 * other direction) is added, so the list always shows what the table is sorted by.
 */
export function sortChoices(showMoney: boolean, current: WriteOffSort | null): WriteOffSortChoice[] {
    const choices: WriteOffSortChoice[] = [
        { value: "", label: "Newest first" },
        ...SORT_COLUMNS
            .filter(column => column !== "date" && (showMoney || column !== "cost"))
            .map(column => ({ value: sortKey({ column, dir: FIRST_SORT_DIR[column] }), label: SORT_LABELS[column][FIRST_SORT_DIR[column]] })),
        { value: sortKey({ column: "date", dir: "asc" }), label: SORT_LABELS.date.asc },
    ];
    if (current !== null && !choices.some(c => c.value === sortKey(current))) {
        choices.push({ value: sortKey(current), label: SORT_LABELS[current.column][current.dir] });
    }
    return choices;
}

/** A direction picked in a filter popover; picking the active one again turns the sort off. */
export function selectSortDir(current: WriteOffSort | null, column: WriteOffSortColumn, dir: SortDir): WriteOffSort | null {
    return current !== null && current.column === column && current.dir === dir ? null : { column, dir };
}
