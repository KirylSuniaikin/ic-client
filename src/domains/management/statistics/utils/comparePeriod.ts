import {addDays, differenceInCalendarDays, endOfDay, getDaysInMonth, startOfDay, subMonths, subYears} from "date-fns";
import type {CompareMode, CompareSelection} from "../types";

// Pure date maths behind the date-range picker's "Compare to" control: given the range the
// manager picked and how they want it compared, which days is the trend measured against.
// Computed here, on the client, and sent to the backend as an explicit compare range -- so the
// server never has to know what "the same week of last month" means, and the label under the
// stats (built from the range the server echoes back) always names the days actually compared.

export type CalendarRange = {
    startDate: Date;
    endDate: Date;
};

export const DEFAULT_COMPARE_SELECTION: CompareSelection = {mode: "previousPeriod"};

export const COMPARE_MODE_OPTIONS: ReadonlyArray<{mode: CompareMode; label: string}> = [
    {mode: "previousPeriod", label: "Previous period"},
    {mode: "sameWeekdayLastWeek", label: "Same weekday last week"},
    {mode: "sameWeekOfPreviousMonth", label: "Same week of previous month"},
    {mode: "samePeriodLastYear", label: "Same period last year"},
    {mode: "custom", label: "Custom range"},
];

// Inclusive day count, by calendar date rather than elapsed hours: a range that crosses a DST
// change is still N days long.
function rangeLengthInDays(range: CalendarRange): number {
    return differenceInCalendarDays(range.endDate, range.startDate) + 1;
}

// Shifts both ends by the same number of days and normalises to whole days, the same
// startOfDay/endOfDay shape the picker itself produces.
function shiftByDays(range: CalendarRange, days: number): CalendarRange {
    return {startDate: startOfDay(addDays(range.startDate, days)), endDate: endOfDay(addDays(range.endDate, days))};
}

// A range of `lengthInDays` whole days starting on `start`.
function rangeFrom(start: Date, lengthInDays: number): CalendarRange {
    return {startDate: startOfDay(start), endDate: endOfDay(addDays(start, lengthInDays - 1))};
}

/**
 * The same weekday in the same week-of-month, one month earlier. "Week of month" is which
 * occurrence of that weekday the date is (the 8th..14th are the 2nd), so the 2nd Sunday of
 * November maps to the 2nd Sunday of October. A 5th occurrence with no 5th one the month before
 * falls back to that month's last occurrence of the weekday.
 */
export function sameWeekdayOfPreviousMonth(date: Date): Date {
    const occurrence = Math.ceil(date.getDate() / 7);
    const previousMonth = subMonths(new Date(date.getFullYear(), date.getMonth(), 1), 1);
    const firstWeekdayOffset = (date.getDay() - previousMonth.getDay() + 7) % 7;
    const daysInPreviousMonth = getDaysInMonth(previousMonth);

    let dayOfMonth = 1 + firstWeekdayOffset + (occurrence - 1) * 7;
    while (dayOfMonth > daysInPreviousMonth) {
        dayOfMonth -= 7;
    }
    return new Date(previousMonth.getFullYear(), previousMonth.getMonth(), dayOfMonth);
}

/**
 * The range the selected one is compared against.
 *
 * - previousPeriod: the equal-length window ending the day before the range starts.
 * - sameWeekdayLastWeek: the whole range moved back 7 days.
 * - sameWeekOfPreviousMonth: the range's first day mapped with {@link sameWeekdayOfPreviousMonth},
 *   keeping the range's length -- so the weekday mix of the two windows is identical.
 * - samePeriodLastYear: the same calendar dates one year earlier (29 Feb becomes 28 Feb).
 * - custom: the manager's own range; while none has been picked yet, the previous period.
 */
export function resolveComparisonRange(range: CalendarRange, selection: CompareSelection): CalendarRange {
    const length = rangeLengthInDays(range);

    switch (selection.mode) {
        case "sameWeekdayLastWeek":
            return shiftByDays(range, -7);
        case "sameWeekOfPreviousMonth":
            return rangeFrom(sameWeekdayOfPreviousMonth(range.startDate), length);
        case "samePeriodLastYear":
            return {startDate: startOfDay(subYears(range.startDate, 1)), endDate: endOfDay(subYears(range.endDate, 1))};
        case "custom":
            if (selection.customRange) {
                return {
                    startDate: startOfDay(selection.customRange.startDate),
                    endDate: endOfDay(selection.customRange.endDate),
                };
            }
            return shiftByDays(range, -length);
        case "previousPeriod":
        default:
            return shiftByDays(range, -length);
    }
}
