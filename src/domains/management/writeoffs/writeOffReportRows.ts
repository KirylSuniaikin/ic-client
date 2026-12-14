import type { SortDir } from "../accounting/entryView";
import type { WriteOffMonthReportTO, WriteOffReason, WriteOffTO } from "./types";

/** One line of the spoilage table: the sheet's Item, Weight/Unit, Reason, Inputer name, Date, Cost. */
export interface WriteOffReportRow {
    entry: WriteOffTO;
    /** Who recorded it; what the Inputer filter matches on. */
    inputerKey: string;
    inputerName: string;
    /** BD at cost. Null when the entry could not be costed, and always null below MANAGER. */
    cost: number | null;
}

/** The column filters, set from the table headers. An empty list matches everything. */
export interface WriteOffFilters {
    /** Inputer keys; a row matches any of them. */
    inputers: string[];
    /** WriteOffReasons; a row matches any of them. */
    reasons: string[];
    /** Free text matched inside the item name; blank matches everything. */
    item: string;
}

export const NO_FILTERS: WriteOffFilters = { inputers: [], reasons: [], item: "" };

export type WriteOffSortColumn = "item" | "quantity" | "reason" | "inputer" | "date" | "cost";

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

function inputerKeyOf(entry: WriteOffTO): string {
    return entry.staffId !== null ? `staff-${entry.staffId}` : `name-${entry.inputerName ?? ""}`;
}

/** The report's entries as table rows, newest first. The server already decided what the caller may see. */
export function toReportRows(report: WriteOffMonthReportTO): WriteOffReportRow[] {
    return report.entries
        .map(entry => ({
            entry,
            inputerKey: inputerKeyOf(entry),
            inputerName: entry.inputerName ?? "Unknown",
            cost: report.entryCosts[String(entry.id)] ?? null,
        }))
        .sort((a, b) => b.entry.recordedAt.localeCompare(a.entry.recordedAt) || b.entry.id - a.entry.id);
}

function byLabel(a: WriteOffFilterOption, b: WriteOffFilterOption): number {
    return a.label.localeCompare(b.label, "en", { sensitivity: "base" });
}

/** Everyone who recorded a row, by name. */
export function inputerOptions(rows: WriteOffReportRow[]): WriteOffFilterOption[] {
    const people = new Map<string, string>();
    rows.forEach(row => people.set(row.inputerKey, row.inputerName));
    return [...people.entries()].map(([key, label]) => ({ key, label })).sort(byLabel);
}

/** Every reason that occurs in the rows, by label. */
export function reasonOptions(rows: WriteOffReportRow[]): WriteOffFilterOption[] {
    const reasons = new Map<WriteOffReason, string>();
    rows.forEach(row => reasons.set(row.entry.reason, row.entry.reasonLabel));
    return [...reasons.entries()].map(([key, label]) => ({ key, label })).sort(byLabel);
}

/** The rows matching every filter that is set, like stacked column filters in a sheet. */
export function filterRows(rows: WriteOffReportRow[], filters: WriteOffFilters): WriteOffReportRow[] {
    const item = filters.item.trim().toLowerCase();
    return rows.filter(row =>
        (filters.inputers.length === 0 || filters.inputers.includes(row.inputerKey))
        && (filters.reasons.length === 0 || filters.reasons.includes(row.entry.reason))
        && (item === "" || row.entry.itemName.toLowerCase().includes(item)));
}

export function hasActiveFilter(filters: WriteOffFilters): boolean {
    return filters.inputers.length > 0 || filters.reasons.length > 0 || filters.item.trim() !== "";
}

function compareText(a: string, b: string): number {
    return a.localeCompare(b, "en", { sensitivity: "base", numeric: true });
}

/** The value a column sorts by; null (no quantity, uncosted) always goes last. */
function sortValue(row: WriteOffReportRow, column: WriteOffSortColumn): string | number | null {
    switch (column) {
        case "item": return row.entry.itemName;
        case "quantity": return row.entry.quantity;
        case "reason": return row.entry.reasonLabel;
        case "inputer": return row.inputerName;
        case "date": return row.entry.recordedAt;
        case "cost": return row.cost;
    }
}

/**
 * The rows in the order of the sorted column; ties, and no sort at all, keep the report's own
 * newest-first order. Empty values (an uncosted line in Cost) sit at the bottom in both directions.
 */
export function sortRows(rows: WriteOffReportRow[], sort: WriteOffSort | null): WriteOffReportRow[] {
    if (sort === null) return rows;
    const sign = sort.dir === "asc" ? 1 : -1;
    return rows
        .map((row, index) => ({ row, index }))
        .sort((a, b) => {
            const va = sortValue(a.row, sort.column);
            const vb = sortValue(b.row, sort.column);
            if (va === null || vb === null) {
                if (va !== vb) return va === null ? 1 : -1;
                return a.index - b.index;
            }
            const cmp = typeof va === "number" && typeof vb === "number"
                ? va - vb
                : compareText(String(va), String(vb));
            return cmp !== 0 ? sign * cmp : a.index - b.index;
        })
        .map(({ row }) => row);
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

/** What the rows on screen add up to. An uncosted entry is counted, never summed as zero. */
export function summariseRows(rows: WriteOffReportRow[], showMoney: boolean): WriteOffRowsSummary {
    if (!showMoney) return { entryCount: rows.length, totalCost: null, uncostedLines: 0 };
    let total = 0;
    let uncosted = 0;
    rows.forEach(row => {
        if (row.cost === null) uncosted += 1;
        else total += row.cost;
    });
    return { entryCount: rows.length, totalCost: Math.round(total * 1000) / 1000, uncostedLines: uncosted };
}
