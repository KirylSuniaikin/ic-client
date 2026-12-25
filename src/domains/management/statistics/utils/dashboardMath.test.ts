import {describe, it, expect} from "@jest/globals";
import {endOfDay, startOfDay} from "date-fns";
import {
    averagePerOrder,
    buildDashboardQuery,
    buildNoCourierGrid,
    channelSegments,
    describeChange,
    formatShare,
    noCourierShare,
    relativeChange,
    segmentLabelFits,
    sortByValue,
    visibleChannelKeys,
    worstIndices,
} from "./dashboardMath";
import type {DashboardChannels, DeliveryAvailabilityStats} from "../types";

describe("buildDashboardQuery", () => {
    it("sends the picked days and the days the compare selection resolves to", () => {
        const range = {startDate: startOfDay(new Date(2026, 10, 23)), endDate: endOfDay(new Date(2026, 10, 29))};
        expect(buildDashboardQuery(range, {mode: "previousPeriod"})).toEqual({
            startDate: "2026-11-23",
            finishDate: "2026-11-29",
            compareStartDate: "2026-11-16",
            compareFinishDate: "2026-11-22",
        });
        expect(buildDashboardQuery(range, {mode: "samePeriodLastYear"}).compareStartDate).toBe("2025-11-23");
    });
});

describe("describeChange", () => {
    it("expresses a percent change, rounded, with the direction", () => {
        expect(describeChange(112, 100)).toEqual({direction: "up", label: "12%", tone: "good"});
        expect(describeChange(80, 100)).toEqual({direction: "down", label: "20%", tone: "bad"});
    });

    it("says 'new' with no baseline and nothing when both periods are empty", () => {
        expect(describeChange(5, 0)?.label).toBe("new");
        expect(describeChange(0, 0)).toBeNull();
    });

    it("expresses share changes in percentage points", () => {
        expect(describeChange(0.42, 0.408, "points")).toEqual({direction: "up", label: "1.2 pts", tone: "good"});
    });

    it("expresses prep changes in minutes", () => {
        expect(describeChange(720, 630, "minutes", false)).toEqual({direction: "up", label: "1.5 min", tone: "bad"});
    });

    it("colours a rise red where a rise is bad, and a fall green", () => {
        expect(describeChange(0.2, 0.1, "points", false)?.tone).toBe("bad");
        expect(describeChange(0.1, 0.2, "points", false)?.tone).toBe("good");
    });

    it("calls a change that prints as zero flat", () => {
        expect(describeChange(0.4001, 0.4, "points")).toEqual({direction: "flat", label: "0.0 pts", tone: "neutral"});
        expect(describeChange(100, 100)?.direction).toBe("flat");
    });
});

describe("relativeChange", () => {
    it("is null without a usable baseline", () => {
        expect(relativeChange(10, 0)).toBeNull();
        expect(relativeChange(null, 5)).toBeNull();
        expect(relativeChange(15, 10)).toBeCloseTo(0.5);
    });
});

describe("worstIndices", () => {
    it("marks the lowest value when higher is better and the highest when it is not", () => {
        expect(Array.from(worstIndices([5, 2, 9], true))).toEqual([1]);
        expect(Array.from(worstIndices([5, 2, 9], false))).toEqual([2]);
    });

    it("ignores nulls and marks every tie", () => {
        expect(Array.from(worstIndices([null, 3, 3, 7], true))).toEqual([1, 2]);
    });

    it("marks nothing with fewer than two values or when all are equal", () => {
        expect(worstIndices([4, null], true).size).toBe(0);
        expect(worstIndices([4, 4], true).size).toBe(0);
    });
});

describe("sortByValue", () => {
    const rows = [{n: "b", v: 2}, {n: "a", v: null}, {n: "c", v: 5}];

    it("sorts both ways and always sinks missing values", () => {
        expect(sortByValue(rows, r => r.v, "desc").map(r => r.n)).toEqual(["c", "b", "a"]);
        expect(sortByValue(rows, r => r.v, "asc").map(r => r.n)).toEqual(["b", "c", "a"]);
    });

    it("sorts strings alphabetically", () => {
        expect(sortByValue(rows, r => r.n, "asc").map(r => r.n)).toEqual(["a", "b", "c"]);
    });
});

describe("channelSegments", () => {
    const channels: DashboardChannels = {
        pickUp: {revenue: 30, orders: 3},
        delivery: {revenue: 0, orders: 0},
        talabat: {revenue: 50, orders: 5},
        keeta: {revenue: 20, orders: 2},
    };

    it("sizes segments by orders and leaves out channels with none", () => {
        const segments = channelSegments(channels);
        expect(segments.map(s => s.key)).toEqual(["pickUp", "talabat", "keeta"]);
        expect(segments.map(s => s.share)).toEqual([0.3, 0.5, 0.2]);
        expect(segments[1]).toMatchObject({orders: 5, revenue: 50});
    });

    it("is empty when there were no orders", () => {
        const none = {...channels, pickUp: {revenue: 0, orders: 0}, talabat: {revenue: 0, orders: 0}, keeta: {revenue: 0, orders: 0}};
        expect(channelSegments(none)).toEqual([]);
    });
});

describe("Jahez, which is only there some of the time", () => {
    const without: DashboardChannels = {
        pickUp: {revenue: 30, orders: 3},
        delivery: {revenue: 0, orders: 0},
        talabat: {revenue: 0, orders: 0},
        keeta: {revenue: 0, orders: 0},
    };
    const withJahez: DashboardChannels = {...without, jahez: {revenue: 10, orders: 1}};

    it("is listed only when a reading has Jahez orders", () => {
        const regular = ["pickUp", "delivery", "talabat", "keeta"];
        expect(visibleChannelKeys([without])).toEqual(regular);
        expect(visibleChannelKeys([{...without, jahez: {revenue: 0, orders: 0}}])).toEqual(regular);
        expect(visibleChannelKeys([without, withJahez])).toEqual([...regular, "jahez"]);
    });

    it("takes its share of the mix bar, and a response without the field still draws", () => {
        expect(channelSegments(withJahez).map(s => [s.key, s.share])).toEqual([["pickUp", 0.75], ["jahez", 0.25]]);
        expect(channelSegments(without).map(s => s.key)).toEqual(["pickUp"]);
    });
});

describe("segmentLabelFits", () => {
    it("fits a label in a wide segment and not in a sliver", () => {
        expect(segmentLabelFits(0.5, "42", 220)).toBe(true);
        expect(segmentLabelFits(0.05, "42", 220)).toBe(false);
        expect(segmentLabelFits(0.1, "1234", 220)).toBe(false);
    });
});

describe("noCourierShare", () => {
    const stats: DeliveryAvailabilityStats = {
        observedSeconds: 1000,
        unavailableSeconds: 400,
        byReason: [
            {reason: "DELIVERY_DISABLED", seconds: 300, occurrences: 1},
            {reason: "NO_COURIER", seconds: 100, occurrences: 2},
        ],
        byHour: [],
    };

    it("divides NO_COURIER time by observed time only", () => {
        expect(noCourierShare(stats)).toBeCloseTo(0.1);
    });

    it("is null with nothing observed or no stats, never zero", () => {
        expect(noCourierShare({...stats, observedSeconds: 0})).toBeNull();
        expect(noCourierShare(null)).toBeNull();
    });

    it("is zero when time was observed and no courier was ever missing", () => {
        expect(noCourierShare({...stats, byReason: []})).toBe(0);
    });
});

describe("buildNoCourierGrid", () => {
    it("keeps only observed cells and orders days Monday-first", () => {
        const grid = buildNoCourierGrid([
            {dayOfWeek: 7, hour: 20, noCourierSeconds: 900, observedSeconds: 3600},
            {dayOfWeek: 1, hour: 13, noCourierSeconds: 0, observedSeconds: 3600},
            {dayOfWeek: 2, hour: 4, noCourierSeconds: 0, observedSeconds: 0},
            {dayOfWeek: 9, hour: 12, noCourierSeconds: 10, observedSeconds: 10},
        ]);
        expect(grid.days.map(d => d.name)).toEqual(["Monday", "Sunday"]);
        expect(grid.hours).toEqual([13, 20]);
        expect(grid.cells.get("7-20")).toBeCloseTo(0.25);
        expect(grid.cells.get("1-13")).toBe(0);
        expect(grid.maxShare).toBeCloseTo(0.25);
    });
});

describe("formatting", () => {
    it("formats shares and averages", () => {
        expect(formatShare(0.4567)).toBe("45.7%");
        expect(averagePerOrder(10, 4)).toBe(2.5);
        expect(averagePerOrder(10, 0)).toBeNull();
    });
});
