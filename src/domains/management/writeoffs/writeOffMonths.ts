import { toMonthPrefix } from "../statistics/reportExport";
import type { WriteOffReportCardTO, WriteOffReportRef } from "./types";

/** One card of the spoilage list: one report. A month may hold several. */
export type WriteOffMonth = {
    /** What opens it: its report id, or its month when the server gave no id. */
    ref: WriteOffReportRef;
    yearMonth: string;
    title: string;
    isCurrent: boolean;
    /** Spoilage at cost in BD; null when the caller may not see money. */
    total: number | null;
    /** The id to delete it by, when the caller may; null otherwise. */
    deletableId: number | null;
    /** True only when the server said it holds no entry. */
    empty: boolean;
};

/**
 * One card per report, in the server's order: newest month first, then newest report.
 * `canDeleteAny` is the OWNER, who may delete a report that holds entries; anyone else only an empty one.
 */
export function toWriteOffReportCards(
    reports: WriteOffReportCardTO[], currentMonth: string | null, canDeleteAny: boolean = false,
): WriteOffMonth[] {
    return reports.map(r => ({
        ref: r.reportId,
        yearMonth: r.month,
        title: r.title,
        isCurrent: r.month === currentMonth,
        total: r.totalCost === null ? null : Number(r.totalCost),
        // The server sends the count to MANAGER and above only, the roles that may delete an empty one.
        deletableId: canDeleteAny || r.entryCount === 0 ? r.reportId : null,
        empty: r.entryCount === 0,
    }));
}

/**
 * For a server that lists months and not reports: it lists only months that have entries, plus always
 * the current one, newest first — so the first is the current month and nothing here ever invents a
 * month. A month is titled with the report name the server built (dec-26-bh-al-hidd); the bare month
 * (dec-26) when it sent none.
 */
export function toWriteOffMonths(
    yearMonths: string[], totals: Record<string, number> | null = null, titles: Record<string, string> | null = null,
): WriteOffMonth[] {
    return yearMonths.map((yearMonth, index) => ({
        ref: yearMonth,
        yearMonth,
        title: titles?.[yearMonth] || toMonthPrefix(yearMonth),
        isCurrent: index === 0,
        total: totals === null ? null : Number(totals[yearMonth] ?? 0),
        deletableId: null,
        empty: false,
    }));
}

/** "2026-12" → "December 2026". */
export function yearMonthLabel(yearMonth: string): string {
    return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" })
        .format(new Date(`${yearMonth}-01T00:00:00Z`));
}
