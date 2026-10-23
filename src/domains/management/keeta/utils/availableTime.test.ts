import { describe, it, expect } from "@jest/globals";
import type { DaySchedule, WorkingHoursSchedule } from "../../../../shared/api/management";
import {
    AvailableTimeConversionError,
    formatBahrainStamp,
    keetaWeeklyToSchedule,
    scheduleToKeetaWeekly,
} from "./availableTime";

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
