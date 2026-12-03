import { toMonthPrefix } from "../statistics/reportExport";

export type WriteOffMonth = { yearMonth: string; title: string; isCurrent: boolean };

/**
 * The server lists only months that have entries, plus always the current one, newest first — so the
 * first is the current month and nothing here ever invents a month.
 */
export function toWriteOffMonths(yearMonths: string[]): WriteOffMonth[] {
    return yearMonths.map((yearMonth, index) => ({ yearMonth, title: toMonthPrefix(yearMonth), isCurrent: index === 0 }));
}
