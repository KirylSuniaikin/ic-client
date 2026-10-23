import type { DaySchedule, TimeRange, WorkingHoursSchedule } from "../../../../shared/api/management";

/** Keeta's week starts on Monday; the schedule dialog keys its days by name. */
export const KEETA_WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export type ScheduleDay = (typeof KEETA_WEEK_DAYS)[number];

/** The `days.` key of the `keetaAdmin` namespace that names each day. */
export const SCHEDULE_DAY_LABEL_KEYS: Record<ScheduleDay, string> = {
    Monday: "days.mon",
    Tuesday: "days.tue",
    Wednesday: "days.wed",
    Thursday: "days.thu",
    Friday: "days.fri",
    Saturday: "days.sat",
    Sunday: "days.sun",
};

export type AvailableTimeProblem = "INVALID_TIME" | "END_NOT_AFTER_START";

/**
 * A schedule that cannot be sent to Keeta. It carries the problem and the day rather than a sentence so
 * the caller words it in the owner's language.
 */
export class AvailableTimeConversionError extends Error {
    readonly problem: AvailableTimeProblem;
    readonly day: ScheduleDay;
    /** The text that was not a time (`INVALID_TIME` only). */
    readonly value: string | null;

    constructor(problem: AvailableTimeProblem, day: ScheduleDay, value: string | null = null) {
        super(`${day}: ${problem === "INVALID_TIME" ? `"${value ?? ""}" is not a time` : "the end must be later than the start"}`);
        this.name = "AvailableTimeConversionError";
        this.problem = problem;
        this.day = day;
        this.value = value;
    }
}

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
// Keeta's HH stops at 23, and a window may not cross midnight (K7, unverified): a day that runs to
// midnight is sent as ending at 23:59.
const LAST_MINUTE_OF_DAY = MINUTES_PER_DAY - 1;

const CLOCK_PATTERN = /^(\d{1,2}):(\d{2})$/;
const PERIOD_PATTERN = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/;

/** Minutes after midnight, or null when the text is not `H:mm`/`HH:mm`. Only an end may be `24:00`. */
function parseClock(text: string, isEnd: boolean): number | null {
    const match = CLOCK_PATTERN.exec(text.trim());
    if (match === null) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (minutes > 59) return null;
    if (hours === 24) return isEnd && minutes === 0 ? MINUTES_PER_DAY : null;
    return hours > 23 ? null : hours * MINUTES_PER_HOUR + minutes;
}

function formatClock(minutes: number): string {
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    return `${String(hours).padStart(2, "0")}:${String(minutes % MINUTES_PER_HOUR).padStart(2, "0")}`;
}

interface Period {
    start: number;
    end: number;
}

function toPeriod(day: ScheduleDay, [startText, endText]: TimeRange): Period {
    const start = parseClock(startText, false);
    if (start === null) throw new AvailableTimeConversionError("INVALID_TIME", day, startText);
    const parsedEnd = parseClock(endText, true);
    if (parsedEnd === null) throw new AvailableTimeConversionError("INVALID_TIME", day, endText);
    const end = parsedEnd === MINUTES_PER_DAY ? LAST_MINUTE_OF_DAY : parsedEnd;
    if (end <= start) throw new AvailableTimeConversionError("END_NOT_AFTER_START", day);
    return { start, end };
}

function dayToPeriods(day: ScheduleDay, schedule: DaySchedule | undefined): string {
    if (schedule === undefined || !schedule.isOpen || schedule.shifts.length === 0) return "";
    return schedule.shifts
        .map(shift => toPeriod(day, shift))
        .sort((a, b) => a.start - b.start)
        .map(period => `${formatClock(period.start)}-${formatClock(period.end)}`)
        .join(", ");
}

/**
 * The store-hours editor's week as Keeta's weekly `availableTime` values: seven strings, Monday first.
 * A closed day, or an open one with no shift, is `""`.
 *
 * @throws AvailableTimeConversionError naming the first day that cannot be sent
 */
export function scheduleToKeetaWeekly(schedule: WorkingHoursSchedule): string[] {
    return KEETA_WEEK_DAYS.map(day => dayToPeriods(day, schedule[day]));
}

// The server validates every weekly value it stores, so a period that does not read `HH:mm-HH:mm` cannot
// come back from it; one is skipped rather than invented into a shift.
function periodsToShifts(value: string): TimeRange[] {
    return value
        .split(",")
        .map(period => PERIOD_PATTERN.exec(period.trim()))
        .flatMap((match): TimeRange[] => (match === null ? [] : [[match[1], match[2]]]));
}

function periodsToDay(value: string | undefined): DaySchedule {
    const shifts = periodsToShifts(value ?? "");
    return { isOpen: shifts.length > 0, shifts };
}

/** The inverse of {@link scheduleToKeetaWeekly}: Keeta's Monday-first week as the editor's named days. */
export function keetaWeeklyToSchedule(values: string[]): WorkingHoursSchedule {
    const at = (day: ScheduleDay): DaySchedule => periodsToDay(values[KEETA_WEEK_DAYS.indexOf(day)]);
    return {
        Sunday: at("Sunday"),
        Monday: at("Monday"),
        Tuesday: at("Tuesday"),
        Wednesday: at("Wednesday"),
        Thursday: at("Thursday"),
        Friday: at("Friday"),
        Saturday: at("Saturday"),
    };
}

/** An epoch-millisecond range bound as `2026-10-23 08:44` in Bahrain time, the store's own clock. */
export function formatBahrainStamp(epochMs: number): string {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Bahrain",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(new Date(epochMs));
    const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find(candidate => candidate.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
}
