import {describe, it, expect} from "@jest/globals";
import {endOfDay, format, startOfDay} from "date-fns";
import {resolveComparisonRange, sameWeekdayOfPreviousMonth} from "./comparePeriod";
import type {CompareSelection} from "../types";

// Ranges as the picker produces them: start of the first day to end of the last.
function range(start: string, end: string): {startDate: Date; endDate: Date} {
    return {startDate: startOfDay(day(start)), endDate: endOfDay(day(end))};
}

function day(iso: string): Date {
    const [year, month, date] = iso.split("-").map(Number);
    return new Date(year, month - 1, date);
}

function resolved(start: string, end: string, selection: CompareSelection): [string, string] {
    const result = resolveComparisonRange(range(start, end), selection);
    return [format(result.startDate, "yyyy-MM-dd"), format(result.endDate, "yyyy-MM-dd")];
}

describe("resolveComparisonRange", () => {
    describe("previous period", () => {
        it("compares a single day with the day before", () => {
            expect(resolved("2026-11-29", "2026-11-29", {mode: "previousPeriod"})).toEqual(["2026-11-28", "2026-11-28"]);
        });

        it("compares a range with the equal-length window just before it", () => {
            expect(resolved("2026-11-23", "2026-11-29", {mode: "previousPeriod"})).toEqual(["2026-11-16", "2026-11-22"]);
        });

        it("counts days by calendar date across a month boundary", () => {
            expect(resolved("2026-03-01", "2026-03-31", {mode: "previousPeriod"})).toEqual(["2026-01-29", "2026-02-28"]);
        });

        it("returns whole days, start of the first to end of the last", () => {
            const result = resolveComparisonRange(range("2026-11-29", "2026-11-29"), {mode: "previousPeriod"});

            expect(result.startDate).toEqual(startOfDay(day("2026-11-28")));
            expect(result.endDate).toEqual(endOfDay(day("2026-11-28")));
        });
    });

    describe("same weekday last week", () => {
        it("compares a single day with the same weekday seven days earlier", () => {
            expect(resolved("2026-11-29", "2026-11-29", {mode: "sameWeekdayLastWeek"})).toEqual(["2026-11-22", "2026-11-22"]);
        });

        it("shifts a whole range back seven days, across a month boundary", () => {
            expect(resolved("2026-12-01", "2026-12-03", {mode: "sameWeekdayLastWeek"})).toEqual(["2026-11-24", "2026-11-26"]);
        });

        it("lands on 29 Feb in a leap year", () => {
            expect(resolved("2028-03-07", "2028-03-07", {mode: "sameWeekdayLastWeek"})).toEqual(["2028-02-29", "2028-02-29"]);
        });
    });

    describe("same week of previous month", () => {
        it("maps the 2nd week of November to the 2nd week of October, keeping the weekdays", () => {
            // Sun 8 Nov - Sat 14 Nov 2026 -> 2nd Sunday of October is the 11th.
            expect(resolved("2026-11-08", "2026-11-14", {mode: "sameWeekOfPreviousMonth"})).toEqual(["2026-10-11", "2026-10-17"]);
        });

        it("keeps the range's length when the previous month is shorter", () => {
            // Tue 3 Mar - Mon 9 Mar 2026 -> 1st Tuesday of February is the 3rd.
            expect(resolved("2026-03-03", "2026-03-09", {mode: "sameWeekOfPreviousMonth"})).toEqual(["2026-02-03", "2026-02-09"]);
        });

        it("maps January back into December of the previous year", () => {
            // Wed 14 Jan 2026 is the 2nd Wednesday -> 2nd Wednesday of Dec 2025 is the 10th.
            expect(resolved("2026-01-14", "2026-01-14", {mode: "sameWeekOfPreviousMonth"})).toEqual(["2025-12-10", "2025-12-10"]);
        });
    });

    describe("same period last year", () => {
        it("compares the same calendar dates one year earlier", () => {
            expect(resolved("2026-11-01", "2026-11-30", {mode: "samePeriodLastYear"})).toEqual(["2025-11-01", "2025-11-30"]);
        });

        it("maps 29 Feb of a leap year to 28 Feb", () => {
            expect(resolved("2028-02-29", "2028-02-29", {mode: "samePeriodLastYear"})).toEqual(["2027-02-28", "2027-02-28"]);
        });

        it("keeps the end of a leap-year February on the last day of last year's February", () => {
            expect(resolved("2028-02-01", "2028-02-29", {mode: "samePeriodLastYear"})).toEqual(["2027-02-01", "2027-02-28"]);
        });
    });

    describe("custom range", () => {
        it("uses the picked range as given", () => {
            const selection: CompareSelection = {mode: "custom", customRange: range("2025-12-24", "2025-12-26")};

            expect(resolved("2026-11-23", "2026-11-29", selection)).toEqual(["2025-12-24", "2025-12-26"]);
        });

        it("falls back to the previous period while no custom range has been picked", () => {
            expect(resolved("2026-11-23", "2026-11-29", {mode: "custom"})).toEqual(["2026-11-16", "2026-11-22"]);
        });
    });
});

describe("sameWeekdayOfPreviousMonth", () => {
    it.each([
        ["2026-11-01", "2026-10-04", "1st Sunday -> 1st Sunday"],
        ["2026-11-08", "2026-10-11", "2nd Sunday -> 2nd Sunday"],
        ["2026-11-29", "2026-10-25", "5th Sunday -> October's last (4th) Sunday"],
        ["2026-11-30", "2026-10-26", "5th Monday -> October's last (4th) Monday"],
        ["2026-03-31", "2026-02-24", "5th Tuesday -> last Tuesday of a 28-day February"],
        ["2028-03-29", "2028-02-23", "5th Wednesday -> last Wednesday of a leap-year February"],
        ["2026-12-31", "2026-11-26", "5th Thursday -> November's last (4th) Thursday"],
        ["2026-08-31", "2026-07-27", "5th Monday -> July's own 5th Monday"],
        ["2026-01-14", "2025-12-10", "2nd Wednesday of January -> 2nd Wednesday of last December"],
    ])("maps %s to %s (%s)", (date, expected) => {
        expect(format(sameWeekdayOfPreviousMonth(day(date)), "yyyy-MM-dd")).toBe(expected);
    });
});
