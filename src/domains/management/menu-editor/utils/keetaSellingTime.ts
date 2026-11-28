import type { DaySchedule, TimeRange, WorkingHoursSchedule } from "../../../../shared/api/management";
import type { KeetaAvailableTimeTO, KeetaTimeRangeTO } from "../../keeta/types";

/** Keeta's week starts on Monday; the schedule shape keys its days by name. */
export const KEETA_WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export type ScheduleDay = (typeof KEETA_WEEK_DAYS)[number];

export type KeetaDayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** The `days.` key of the `keetaAdmin` namespace that names each day; also the suffix of the day's test ids. */
export const KEETA_DAY_KEYS: Record<ScheduleDay, KeetaDayKey> = {
    Monday: "mon",
    Tuesday: "tue",
    Wednesday: "wed",
    Thursday: "thu",
    Friday: "fri",
    Saturday: "sat",
    Sunday: "sun",
};

export type SellingTimeMode = "all" | "weekly" | "ranges";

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
// Keeta's HH stops at 23, and a window may not cross midnight: a day that runs to midnight is sent as ending
// at 23:59 (the server refuses 24:00).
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

/** Whether a period's start (`isEnd` false) or end reads as a time; Save refuses a period whose text does not. */
export function isPeriodTime(text: string, isEnd: boolean): boolean {
    return parseClock(text, isEnd) !== null;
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
 * The week as Keeta's weekly `availableTime` values: seven strings, Monday first. A closed day, or an open
 * one with no period, is `""`.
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

/** The inverse of {@link scheduleToKeetaWeekly}: Keeta's Monday-first week as named days. */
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

const CLOSED_DAY: DaySchedule = { isOpen: false, shifts: [] };

/** Every day closed, with no period. */
export const EMPTY_WEEK: WorkingHoursSchedule = {
    Sunday: CLOSED_DAY,
    Monday: CLOSED_DAY,
    Tuesday: CLOSED_DAY,
    Wednesday: CLOSED_DAY,
    Thursday: CLOSED_DAY,
    Friday: CLOSED_DAY,
    Saturday: CLOSED_DAY,
};

/** The period a day gets when it is opened with none, as the store-hours dialog's default shift. */
export const DEFAULT_PERIOD: TimeRange = ["12:00", "23:59"];

/** Code 0 is stored as null, so both read as all day. */
export function modeOf(value: KeetaAvailableTimeTO | null): SellingTimeMode {
    if (value === null || value.code === 0) return "all";
    return value.code === 1 ? "weekly" : "ranges";
}

export function weekOf(value: KeetaAvailableTimeTO | null): WorkingHoursSchedule {
    return value !== null && value.code === 1 ? keetaWeeklyToSchedule(value.values) : EMPTY_WEEK;
}

function withDay(week: WorkingHoursSchedule, day: ScheduleDay, next: DaySchedule): WorkingHoursSchedule {
    return { ...week, [day]: next };
}

/** Closing a day keeps its periods, so opening it again brings them back; opening one with none adds DEFAULT_PERIOD. */
export function setDayOpen(week: WorkingHoursSchedule, day: ScheduleDay, open: boolean): WorkingHoursSchedule {
    const current = week[day];
    const shifts = open && current.shifts.length === 0 ? [DEFAULT_PERIOD] : current.shifts;
    return withDay(week, day, { isOpen: open, shifts });
}

export function addPeriod(week: WorkingHoursSchedule, day: ScheduleDay): WorkingHoursSchedule {
    const current = week[day];
    return withDay(week, day, { ...current, shifts: [...current.shifts, DEFAULT_PERIOD] });
}

export function removePeriod(week: WorkingHoursSchedule, day: ScheduleDay, index: number): WorkingHoursSchedule {
    const current = week[day];
    return withDay(week, day, { ...current, shifts: current.shifts.filter((_, at) => at !== index) });
}

/** `end` false sets the start of the period, true its end. The text is kept as typed; Save checks it. */
export function setPeriodTime(week: WorkingHoursSchedule, day: ScheduleDay, index: number, end: boolean, text: string): WorkingHoursSchedule {
    const current = week[day];
    const shifts = current.shifts.map((shift, at): TimeRange => {
        if (at !== index) return shift;
        return end ? [shift[0], text] : [text, shift[1]];
    });
    return withDay(week, day, { ...current, shifts });
}

/**
 * What the PUT sends for the chosen mode. "ranges" is never passed: the form keeps the stored value then.
 *
 * @throws AvailableTimeConversionError naming the first day that cannot be sent
 */
export function toSellingTimeRequest(mode: "all" | "weekly", week: WorkingHoursSchedule): KeetaAvailableTimeTO | null {
    return mode === "all" ? null : { code: 1, values: scheduleToKeetaWeekly(week) };
}

// The server strips each comma-separated period, so "a, b" and "a,b" store the same.
function normalisedDay(value: string | undefined): string {
    return (value ?? "")
        .split(",")
        .map(period => period.trim())
        .filter(period => period.length > 0)
        .join(",");
}

function sameRanges(a: KeetaTimeRangeTO[], b: KeetaTimeRangeTO[]): boolean {
    return (
        a.length === b.length &&
        a.every((range, index) => range.startTimestamp === b[index].startTimestamp && (range.endTimestamp ?? null) === (b[index].endTimestamp ?? null))
    );
}

/** null and {code:0} are the same; weekly values compare period by period, ignoring the spaces around them. */
export function sameSellingTime(a: KeetaAvailableTimeTO | null, b: KeetaAvailableTimeTO | null): boolean {
    const left = a === null || a.code === 0 ? null : a;
    const right = b === null || b.code === 0 ? null : b;
    if (left === null || right === null) return left === right;
    if (left.code === 1 && right.code === 1) {
        return KEETA_WEEK_DAYS.every((_, index) => normalisedDay(left.values[index]) === normalisedDay(right.values[index]));
    }
    if (left.code === 2 && right.code === 2) return sameRanges(left.available, right.available);
    return false;
}
