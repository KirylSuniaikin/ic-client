import {format} from "date-fns";
import {CHANNEL_KEYS, type ChannelKey} from "../../_shared/channelColors";
import {resolveComparisonRange, type CalendarRange} from "./comparePeriod";
import {DAYS_OF_WEEK} from "./deliveryHourGrid";
import type {
    CompareSelection,
    DashboardChannel,
    DashboardChannels,
    DashboardQuery,
    DeliveryAvailabilityHourBucket,
    DeliveryAvailabilityStats,
} from "../types";

// Pure maths behind the Performance dashboard, kept out of the components so it can be tested
// without rendering anything.

/** The dates the dashboard is asked for: the picked range and the range "Compare to" resolves to. */
export function buildDashboardQuery(range: CalendarRange, selection: CompareSelection): DashboardQuery {
    const comparison = resolveComparisonRange(range, selection);
    return {
        startDate: format(range.startDate, "yyyy-MM-dd"),
        finishDate: format(range.endDate, "yyyy-MM-dd"),
        compareStartDate: format(comparison.startDate, "yyyy-MM-dd"),
        compareFinishDate: format(comparison.endDate, "yyyy-MM-dd"),
    };
}

/**
 * How a change is expressed:
 * - percent: relative change of a count or an amount ("▲ 12%");
 * - points: absolute change of a 0..1 share, in percentage points ("▲ 1.2 pts") — a relative change
 *   of a percentage ("returning share up 4%") is a figure nobody can read correctly;
 * - minutes: absolute change of a duration given in seconds ("▲ 1.5 min").
 */
export type ChangeUnit = "percent" | "points" | "minutes";

export type ChangeDirection = "up" | "down" | "flat";
export type ChangeTone = "good" | "bad" | "neutral";

export type Change = {
    direction: ChangeDirection;
    /** Magnitude only; the arrow carries the sign. */
    label: string;
    tone: ChangeTone;
};

function toneFor(direction: ChangeDirection, higherIsBetter: boolean): ChangeTone {
    if (direction === "flat") return "neutral";
    return (direction === "up") === higherIsBetter ? "good" : "bad";
}

/**
 * The ▲/▼ between two readings, or null when there is nothing to say (both periods empty).
 *
 * `higherIsBetter` is false for prep time and the no-courier share: a rise there is bad news and
 * must be coloured red, not green.
 */
export function describeChange(
    current: number,
    previous: number,
    unit: ChangeUnit = "percent",
    higherIsBetter: boolean = true,
): Change | null {
    if (unit === "percent") {
        if (previous === 0 && current === 0) return null;
        if (previous === 0) return {direction: "up", label: "new", tone: toneFor("up", higherIsBetter)};
        const deltaPct = ((current - previous) / Math.abs(previous)) * 100;
        const rounded = Math.abs(Math.round(deltaPct));
        const direction: ChangeDirection = current === previous ? "flat" : current > previous ? "up" : "down";
        return {direction, label: `${rounded}%`, tone: toneFor(direction, higherIsBetter)};
    }

    const delta = unit === "points" ? (current - previous) * 100 : (current - previous) / 60;
    const magnitude = Math.abs(delta).toFixed(1);
    // Flat by what is printed, so "▲ 0.0 pts" in green can never appear.
    const direction: ChangeDirection = magnitude === "0.0" ? "flat" : delta > 0 ? "up" : "down";
    const suffix = unit === "points" ? "pts" : "min";
    return {direction, label: `${magnitude} ${suffix}`, tone: toneFor(direction, higherIsBetter)};
}

/** Relative change as a signed fraction, or null when it cannot be computed. Used for sorting. */
export function relativeChange(current: number | null, previous: number | null): number | null {
    if (current === null || previous === null || previous === 0) return null;
    return (current - previous) / Math.abs(previous);
}

/**
 * The rows holding the worst value of one column. Empty when fewer than two rows have a value or
 * every value is equal: with nothing to compare against, "worst" would just be noise in red.
 */
export function worstIndices(values: ReadonlyArray<number | null>, higherIsBetter: boolean): Set<number> {
    const present = values
        .map((value, index) => ({value, index}))
        .filter((entry): entry is {value: number; index: number} => entry.value !== null && !Number.isNaN(entry.value));
    if (present.length < 2) return new Set();

    const numbers = present.map(entry => entry.value);
    const worst = higherIsBetter ? Math.min(...numbers) : Math.max(...numbers);
    const best = higherIsBetter ? Math.max(...numbers) : Math.min(...numbers);
    if (worst === best) return new Set();

    return new Set(present.filter(entry => entry.value === worst).map(entry => entry.index));
}

export type SortDirection = "asc" | "desc";

/**
 * A sorted copy; rows without a value always sink to the bottom, whichever way the column is
 * sorted, so a branch with no data never reads as the best or the worst. Stable for equal values.
 */
export function sortByValue<T>(
    rows: ReadonlyArray<T>,
    valueOf: (row: T) => number | string | null,
    direction: SortDirection,
): T[] {
    const sign = direction === "asc" ? 1 : -1;
    return rows
        .map((row, index) => ({row, index, value: valueOf(row)}))
        .sort((a, b) => {
            if (a.value === null && b.value === null) return a.index - b.index;
            if (a.value === null) return 1;
            if (b.value === null) return -1;
            const cmp = typeof a.value === "string" || typeof b.value === "string"
                ? String(a.value).localeCompare(String(b.value))
                : a.value - b.value;
            return cmp === 0 ? a.index - b.index : sign * cmp;
        })
        .map(entry => entry.row);
}

const NO_ORDERS: DashboardChannel = {revenue: 0, orders: 0};

export function channelReading(channels: DashboardChannels, key: ChannelKey): DashboardChannel {
    return channels[key] ?? NO_ORDERS;
}

/**
 * The channels to list: the regular four always, Jahez only when any of the given readings has a
 * Jahez order. Jahez is switched on and off, so an empty card would sit there most of the year.
 */
export function visibleChannelKeys(readings: ReadonlyArray<DashboardChannels>): ChannelKey[] {
    return CHANNEL_KEYS.filter(key =>
        key !== "jahez" || readings.some(channels => channelReading(channels, key).orders > 0));
}

export type ChannelSegment = {
    key: ChannelKey;
    orders: number;
    revenue: number;
    /** Share of the branch's orders, 0..1. Also the segment's width. */
    share: number;
};

/**
 * One segment per channel that had orders, sized by ORDER count: the bar answers "where did the
 * orders come from", and its labels print the same order numbers the widths are drawn from.
 * Channels with no orders are left out rather than drawn as zero-width slivers.
 */
export function channelSegments(channels: DashboardChannels): ChannelSegment[] {
    const totalOrders = CHANNEL_KEYS.reduce((sum, key) => sum + channelReading(channels, key).orders, 0);
    if (totalOrders <= 0) return [];
    return CHANNEL_KEYS
        .map(key => ({key, ...channelReading(channels, key)}))
        .filter(({orders}) => orders > 0)
        .map(({key, orders, revenue}) => ({key, orders, revenue, share: orders / totalOrders}));
}

// Rough width of one digit of the 12 px bold label, plus the segment's inner padding. Erring wide
// means a borderline label moves to the tooltip instead of being clipped.
const LABEL_CHAR_PX = 8;
const LABEL_PADDING_PX = 8;

/** Whether `label` fits inside a segment of `share` of a bar `barWidthPx` wide. */
export function segmentLabelFits(share: number, label: string, barWidthPx: number): boolean {
    return share * barWidthPx >= label.length * LABEL_CHAR_PX + LABEL_PADDING_PX;
}

/**
 * The NO_COURIER share of observed open time, 0..1. Null when there is nothing to divide by — no
 * open time observed, or the stats never loaded — because "0% no courier" would claim the riders
 * were always there.
 */
export function noCourierShare(stats: DeliveryAvailabilityStats | null): number | null {
    if (stats === null || stats.observedSeconds <= 0) return null;
    const noCourier = stats.byReason.find(bucket => bucket.reason === "NO_COURIER")?.seconds ?? 0;
    return noCourier / stats.observedSeconds;
}

export type NoCourierGrid = {
    days: Array<{iso: number; name: string}>;
    hours: number[];
    /** Keyed `${dayOfWeek}-${hour}`; the share (0..1) of that cell's observed time, or null if unobserved. */
    cells: Map<string, number | null>;
    /** The largest share in the grid, the top of the colour ramp. */
    maxShare: number;
};

/**
 * Folds availability's weekday × hour buckets into a grid of no-courier shares. Only hours and
 * weekdays with observed open time get a row or a column: a closed hour has no share to report.
 */
export function buildNoCourierGrid(byHour: ReadonlyArray<DeliveryAvailabilityHourBucket>): NoCourierGrid {
    const cells = new Map<string, number | null>();
    const hours = new Set<number>();
    const dayIsos = new Set<number>();
    let maxShare = 0;

    for (const bucket of byHour) {
        if (DAYS_OF_WEEK[bucket.dayOfWeek - 1] === undefined) continue;
        if (bucket.observedSeconds <= 0) continue;
        const share = bucket.noCourierSeconds / bucket.observedSeconds;
        cells.set(`${bucket.dayOfWeek}-${bucket.hour}`, share);
        hours.add(bucket.hour);
        dayIsos.add(bucket.dayOfWeek);
        maxShare = Math.max(maxShare, share);
    }

    return {
        days: DAYS_OF_WEEK
            .map((name, index) => ({name, iso: index + 1}))
            .filter(day => dayIsos.has(day.iso)),
        hours: Array.from(hours).sort((a, b) => a - b),
        cells,
        maxShare,
    };
}

/** A 0..1 share as "12.3%". */
export function formatShare(share: number): string {
    return `${(share * 100).toFixed(1)}%`;
}

/** Revenue over orders, or null when there were no orders (never a division by zero). */
export function averagePerOrder(revenue: number, orders: number): number | null {
    return orders > 0 ? revenue / orders : null;
}
