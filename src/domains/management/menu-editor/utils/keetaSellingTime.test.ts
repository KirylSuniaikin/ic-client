import { describe, it, expect } from "@jest/globals";
import type { DaySchedule, WorkingHoursSchedule } from "../../../../shared/api/management";
import type { KeetaAvailableTimeTO } from "../../keeta/types";
import {
    AvailableTimeConversionError,
    DEFAULT_PERIOD,
    EMPTY_WEEK,
    KEETA_DAY_KEYS,
    KEETA_WEEK_DAYS,
    addPeriod,
    formatBahrainStamp,
    isPeriodTime,
    keetaWeeklyToSchedule,
    modeOf,
    removePeriod,
    sameSellingTime,
    scheduleToKeetaWeekly,
    setDayOpen,
    setPeriodTime,
    toSellingTimeRequest,
    weekOf,
} from "./keetaSellingTime";

const CLOSED: DaySchedule = { isOpen: false, shifts: [] };

function week(overrides: Partial<WorkingHoursSchedule>): WorkingHoursSchedule {
    return {
        Sunday: CLOSED,
        Monday: CLOSED,
        Tuesday: CLOSED,
        Wednesday: CLOSED,
        Thursday: CLOSED,
        Friday: CLOSED,
        Saturday: CLOSED,
        ...overrides,
    };
}

function open(...shifts: [string, string][]): DaySchedule {
    return { isOpen: true, shifts };
}

function conversionError(schedule: WorkingHoursSchedule): AvailableTimeConversionError {
    try {
        scheduleToKeetaWeekly(schedule);
    } catch (error) {
        if (error instanceof AvailableTimeConversionError) return error;
        throw error;
    }
    throw new Error("expected the conversion to fail");
}

describe("scheduleToKeetaWeekly", () => {
    it("lists the week Monday first, whatever order the schedule was built in", () => {
        const values = scheduleToKeetaWeekly(week({ Sunday: open(["10:00", "12:00"]), Monday: open(["09:00", "17:00"]) }));

        expect(values).toEqual(["09:00-17:00", "", "", "", "", "", "10:00-12:00"]);
    });

    it("writes a closed day as an empty string even when its shifts were kept", () => {
        const values = scheduleToKeetaWeekly(week({ Tuesday: { isOpen: false, shifts: [["09:00", "17:00"]] } }));

        expect(values[1]).toBe("");
    });

    it("writes an open day with no shifts as an empty string", () => {
        const values = scheduleToKeetaWeekly(week({ Wednesday: { isOpen: true, shifts: [] } }));

        expect(values[2]).toBe("");
    });

    it("sorts a day's shifts by start and joins them with a comma and a space", () => {
        const values = scheduleToKeetaWeekly(week({ Friday: open(["18:00", "22:00"], ["11:00", "14:00"]) }));

        expect(values[4]).toBe("11:00-14:00, 18:00-22:00");
    });

    it("sends an end of 24:00 as 23:59", () => {
        const values = scheduleToKeetaWeekly(week({ Saturday: open(["12:00", "24:00"]) }));

        expect(values[5]).toBe("12:00-23:59");
    });

    it("pads a one-digit hour so every value reads HH:mm", () => {
        const values = scheduleToKeetaWeekly(week({ Monday: open(["9:00", "9:30"]) }));

        expect(values[0]).toBe("09:00-09:30");
    });

    it("refuses an end earlier than the start and names the day", () => {
        const error = conversionError(week({ Thursday: open(["18:00", "02:00"]) }));

        expect(error.problem).toBe("END_NOT_AFTER_START");
        expect(error.day).toBe("Thursday");
        expect(error.message).toContain("Thursday");
    });

    it("refuses an end equal to the start", () => {
        const error = conversionError(week({ Monday: open(["09:00", "09:00"]) }));

        expect(error.problem).toBe("END_NOT_AFTER_START");
    });

    it("refuses a window that starts at the last minute and ends at midnight, which would end before it starts", () => {
        const error = conversionError(week({ Sunday: open(["23:59", "24:00"]) }));

        expect(error.problem).toBe("END_NOT_AFTER_START");
        expect(error.day).toBe("Sunday");
    });

    it("names the first offending day in Keeta's order, Monday before Sunday", () => {
        const error = conversionError(week({ Sunday: open(["20:00", "19:00"]), Tuesday: open(["20:00", "19:00"]) }));

        expect(error.day).toBe("Tuesday");
    });

    it.each(["abc", "25:00", "12:60", "12", "12:5", ""])("refuses %j as a start time", text => {
        const error = conversionError(week({ Monday: open([text, "23:00"]) }));

        expect(error.problem).toBe("INVALID_TIME");
        expect(error.value).toBe(text);
    });

    it("accepts 24:00 only as an end", () => {
        const error = conversionError(week({ Monday: open(["24:00", "24:00"]) }));

        expect(error.problem).toBe("INVALID_TIME");
        expect(error.value).toBe("24:00");
    });

    it("gives an all-closed week as seven empty strings", () => {
        expect(scheduleToKeetaWeekly(week({}))).toEqual(["", "", "", "", "", "", ""]);
    });
});

describe("keetaWeeklyToSchedule", () => {
    it("keys the Monday-first values by day name, Sunday last", () => {
        const schedule = keetaWeeklyToSchedule(["09:00-17:00", "", "", "", "", "", "10:00-12:00"]);

        expect(schedule.Monday).toEqual({ isOpen: true, shifts: [["09:00", "17:00"]] });
        expect(schedule.Sunday).toEqual({ isOpen: true, shifts: [["10:00", "12:00"]] });
        expect(schedule.Tuesday).toEqual({ isOpen: false, shifts: [] });
    });

    it("reads periods joined with a comma and a space or with a bare comma", () => {
        const schedule = keetaWeeklyToSchedule(["11:00-14:00, 18:00-22:00", "11:00-14:00,18:00-22:00", "", "", "", "", ""]);

        expect(schedule.Monday.shifts).toEqual([["11:00", "14:00"], ["18:00", "22:00"]]);
        expect(schedule.Tuesday.shifts).toEqual([["11:00", "14:00"], ["18:00", "22:00"]]);
    });

    it("marks a day open exactly when it has a period", () => {
        const schedule = keetaWeeklyToSchedule(["", "09:00-10:00", "", "", "", "", ""]);

        expect(schedule.Monday.isOpen).toBe(false);
        expect(schedule.Tuesday.isOpen).toBe(true);
    });

    it("treats a short list as closed on the missing days", () => {
        const schedule = keetaWeeklyToSchedule(["09:00-10:00"]);

        expect(schedule.Sunday).toEqual({ isOpen: false, shifts: [] });
    });

    it("round-trips a week through the editor's shape and back", () => {
        const values = ["09:00-12:00, 13:00-17:00", "", "10:00-23:59", "", "", "", "08:00-09:00"];

        expect(scheduleToKeetaWeekly(keetaWeeklyToSchedule(values))).toEqual(values);
    });

    it("round-trips an editor schedule through Keeta's values and back", () => {
        const schedule = week({ Monday: open(["09:00", "17:00"]), Saturday: open(["11:00", "13:00"], ["18:00", "23:00"]) });

        expect(keetaWeeklyToSchedule(scheduleToKeetaWeekly(schedule))).toEqual(schedule);
    });
});

describe("formatBahrainStamp", () => {
    it("shows an instant in Bahrain time, three hours ahead of UTC", () => {
        expect(formatBahrainStamp(Date.UTC(2026, 9, 23, 5, 44))).toBe("2026-10-23 08:44");
    });

    it("reads midnight as 00:00 of the next day, never 24:00", () => {
        expect(formatBahrainStamp(Date.UTC(2026, 9, 23, 21, 0))).toBe("2026-10-24 00:00");
    });
});

describe("KEETA_DAY_KEYS", () => {
    it("names every day of Keeta's week with its keetaAdmin days key", () => {
        expect(KEETA_WEEK_DAYS.map(day => KEETA_DAY_KEYS[day])).toEqual(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
    });
});

describe("the week operations", () => {
    it("keeps a day's periods when it is closed, so opening it again brings them back", () => {
        const start = week({ Tuesday: open(["09:00", "17:00"]) });

        const closed = setDayOpen(start, "Tuesday", false);
        expect(closed.Tuesday).toEqual({ isOpen: false, shifts: [["09:00", "17:00"]] });

        expect(setDayOpen(closed, "Tuesday", true).Tuesday).toEqual({ isOpen: true, shifts: [["09:00", "17:00"]] });
    });

    it("gives a day opened with no period the default one, 12:00 to 23:59", () => {
        const opened = setDayOpen(EMPTY_WEEK, "Wednesday", true);

        expect(DEFAULT_PERIOD).toEqual(["12:00", "23:59"]);
        expect(opened.Wednesday).toEqual({ isOpen: true, shifts: [DEFAULT_PERIOD] });
    });

    it("adds a default period after the day's last one", () => {
        const next = addPeriod(week({ Monday: open(["09:00", "11:00"]) }), "Monday");

        expect(next.Monday.shifts).toEqual([["09:00", "11:00"], DEFAULT_PERIOD]);
    });

    it("removes the period at the index only", () => {
        const next = removePeriod(week({ Monday: open(["09:00", "11:00"], ["13:00", "15:00"]) }), "Monday", 0);

        expect(next.Monday).toEqual({ isOpen: true, shifts: [["13:00", "15:00"]] });
    });

    it("sets the start or the end of one period, kept as typed", () => {
        const start = week({ Monday: open(["09:00", "11:00"], ["13:00", "15:00"]) });

        expect(setPeriodTime(start, "Monday", 1, false, "noon").Monday.shifts).toEqual([["09:00", "11:00"], ["noon", "15:00"]]);
        expect(setPeriodTime(start, "Monday", 0, true, "10:30").Monday.shifts).toEqual([["09:00", "10:30"], ["13:00", "15:00"]]);
    });

    it.each([
        ["setDayOpen", (w: WorkingHoursSchedule) => setDayOpen(w, "Monday", true)],
        ["addPeriod", (w: WorkingHoursSchedule) => addPeriod(w, "Monday")],
        ["removePeriod", (w: WorkingHoursSchedule) => removePeriod(w, "Monday", 0)],
        ["setPeriodTime", (w: WorkingHoursSchedule) => setPeriodTime(w, "Monday", 0, true, "12:00")],
    ])("%s returns a new week and leaves the other days identity-equal", (_label, operate) => {
        const start = week({ Monday: open(["09:00", "11:00"]), Friday: open(["18:00", "22:00"]) });

        const next = operate(start);

        expect(next).not.toBe(start);
        expect(next.Monday).not.toBe(start.Monday);
        for (const day of KEETA_WEEK_DAYS.filter(name => name !== "Monday")) {
            expect(next[day]).toBe(start[day]);
        }
        expect(start.Monday).toEqual(open(["09:00", "11:00"]));
    });
});

describe("modeOf and weekOf", () => {
    const WEEKLY: KeetaAvailableTimeTO = { code: 1, values: ["09:00-17:00", "", "", "", "", "", ""] };
    const RANGES: KeetaAvailableTimeTO = { code: 2, available: [{ startTimestamp: 1, endTimestamp: 2 }] };

    const MODE_CASES: [string, KeetaAvailableTimeTO | null, string][] = [
        ["null", null, "all"],
        ["code 0", { code: 0 }, "all"],
        ["code 1", WEEKLY, "weekly"],
        ["code 2", RANGES, "ranges"],
    ];

    it.each(MODE_CASES)("reads %s as the %s mode", (_label, value, mode) => {
        expect(modeOf(value)).toBe(mode);
    });

    it("reads a weekly value as its week, and every other value as the empty week", () => {
        expect(weekOf(WEEKLY).Monday).toEqual({ isOpen: true, shifts: [["09:00", "17:00"]] });
        expect(weekOf(null)).toBe(EMPTY_WEEK);
        expect(weekOf({ code: 0 })).toBe(EMPTY_WEEK);
        expect(weekOf(RANGES)).toBe(EMPTY_WEEK);
    });

    it("has every day of the empty week closed with no period", () => {
        expect(KEETA_WEEK_DAYS.every(day => !EMPTY_WEEK[day].isOpen && EMPTY_WEEK[day].shifts.length === 0)).toBe(true);
    });
});

describe("toSellingTimeRequest", () => {
    it("sends all day as null", () => {
        expect(toSellingTimeRequest("all", week({ Monday: open(["09:00", "17:00"]) }))).toBeNull();
    });

    it("sends a weekly week as code 1 with its seven values", () => {
        expect(toSellingTimeRequest("weekly", week({ Tuesday: open(DEFAULT_PERIOD) }))).toEqual({
            code: 1,
            values: ["", "12:00-23:59", "", "", "", "", ""],
        });
    });

    it("throws the conversion error of a week that cannot be sent", () => {
        expect(() => toSellingTimeRequest("weekly", week({ Monday: open(["18:00", "02:00"]) }))).toThrow(AvailableTimeConversionError);
    });
});

describe("sameSellingTime", () => {
    const weekly = (monday: string): KeetaAvailableTimeTO => ({ code: 1, values: [monday, "", "", "", "", "", ""] });

    it("treats null and code 0 as the same all day", () => {
        expect(sameSellingTime(null, { code: 0 })).toBe(true);
        expect(sameSellingTime({ code: 0 }, null)).toBe(true);
        expect(sameSellingTime(null, null)).toBe(true);
    });

    it("treats periods joined with or without a space as the same", () => {
        expect(sameSellingTime(weekly("11:00-14:00, 18:00-22:00"), weekly("11:00-14:00,18:00-22:00"))).toBe(true);
        expect(sameSellingTime(weekly(" 11:00-14:00 "), weekly("11:00-14:00"))).toBe(true);
    });

    it("tells apart different weeks, and all day from a week", () => {
        expect(sameSellingTime(weekly("11:00-14:00"), weekly("11:00-15:00"))).toBe(false);
        expect(sameSellingTime(null, weekly("11:00-14:00"))).toBe(false);
        expect(sameSellingTime(weekly("11:00-14:00"), null)).toBe(false);
    });

    it("compares date ranges bound by bound, a missing end equal to a null one", () => {
        const a: KeetaAvailableTimeTO = { code: 2, available: [{ startTimestamp: 1 }] };
        const b: KeetaAvailableTimeTO = { code: 2, available: [{ startTimestamp: 1, endTimestamp: null }] };
        const c: KeetaAvailableTimeTO = { code: 2, available: [{ startTimestamp: 1, endTimestamp: 5 }] };

        expect(sameSellingTime(a, b)).toBe(true);
        expect(sameSellingTime(a, c)).toBe(false);
        expect(sameSellingTime(a, weekly("11:00-14:00"))).toBe(false);
    });
});

describe("isPeriodTime", () => {
    it.each(["09:00", "9:00", "23:59", " 12:30 "])("reads %j as a start and as an end", text => {
        expect(isPeriodTime(text, false)).toBe(true);
        expect(isPeriodTime(text, true)).toBe(true);
    });

    it.each(["abc", "25:00", "12:60", "12", "12:5", "", "1100"])("refuses %j on either side", text => {
        expect(isPeriodTime(text, false)).toBe(false);
        expect(isPeriodTime(text, true)).toBe(false);
    });

    it("takes 24:00 as an end only", () => {
        expect(isPeriodTime("24:00", true)).toBe(true);
        expect(isPeriodTime("24:00", false)).toBe(false);
    });
});
