import { currentCalendarMonth, toMonthPrefix } from "../statistics/reportExport";
import type { ShiftDateRange } from "../shift/types";

// The first month with spoilage data; earlier months would only be empty cards.
export const FIRST_WRITE_OFF_MONTH = "2025-11";

export type WriteOffMonth = { yearMonth: string; title: string };

function monthIndex(yearMonth: string): number {
    const [year, month] = yearMonth.split("-").map(Number);
    return year * 12 + (month - 1);
}

function fromMonthIndex(index: number): string {
    const year = Math.floor(index / 12);
    return `${String(year).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Every month from the first data month to `now`'s, newest first, titled like a report ("dec-26"). */
export function listWriteOffMonths(now: Date): WriteOffMonth[] {
    const first = monthIndex(FIRST_WRITE_OFF_MONTH);
    const last = Math.max(first, monthIndex(currentCalendarMonth(now)));
    const months: WriteOffMonth[] = [];
    for (let i = last; i >= first; i--) {
        const yearMonth = fromMonthIndex(i);
        months.push({ yearMonth, title: toMonthPrefix(yearMonth) });
    }
    return months;
}

/** First and last calendar day of "YYYY-MM", as the by-staff endpoint's inclusive range. */
export function monthDateRange(yearMonth: string): ShiftDateRange {
    const [year, month] = yearMonth.split("-").map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    return { from: `${yearMonth}-01`, to: `${yearMonth}-${String(lastDay).padStart(2, "0")}` };
}
