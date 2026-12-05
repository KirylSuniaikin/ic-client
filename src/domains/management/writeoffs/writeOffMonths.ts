import { toMonthPrefix } from "../statistics/reportExport";

export type WriteOffMonth = {
    yearMonth: string;
    title: string;
    isCurrent: boolean;
    /** Spoilage at cost in BD; null when the caller may not see money. */
    total: number | null;
};

/**
 * The server lists only months that have entries, plus always the current one, newest first — so the
 * first is the current month and nothing here ever invents a month.
 */
export function toWriteOffMonths(
    yearMonths: string[], totals: Record<string, number> | null = null,
): WriteOffMonth[] {
    return yearMonths.map((yearMonth, index) => ({
        yearMonth,
        title: toMonthPrefix(yearMonth),
        isCurrent: index === 0,
        total: totals === null ? null : Number(totals[yearMonth] ?? 0),
    }));
}
