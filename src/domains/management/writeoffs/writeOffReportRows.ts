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

/** "Everything" in a filter drop-down. */
export const FILTER_ANY = "";

export interface WriteOffFilters {
    /** FILTER_ANY or an inputer key. */
    inputer: string;
    /** FILTER_ANY or a WriteOffReason. */
    reason: string;
    /** Free text matched inside the item name; blank matches everything. */
    item: string;
}

export const NO_FILTERS: WriteOffFilters = { inputer: FILTER_ANY, reason: FILTER_ANY, item: "" };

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
        (filters.inputer === FILTER_ANY || row.inputerKey === filters.inputer)
        && (filters.reason === FILTER_ANY || row.entry.reason === filters.reason)
        && (item === "" || row.entry.itemName.toLowerCase().includes(item)));
}

export function hasActiveFilter(filters: WriteOffFilters): boolean {
    return filters.inputer !== FILTER_ANY || filters.reason !== FILTER_ANY || filters.item.trim() !== "";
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
