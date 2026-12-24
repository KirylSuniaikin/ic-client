import { describe, expect, it } from "@jest/globals";
import {
    MONITOR_HEALTHY_INTERVAL_MS,
    nextMonitorDelayMs,
} from "./reconnectBackoff";

describe("nextMonitorDelayMs", () => {
    it.each([
        [0, MONITOR_HEALTHY_INTERVAL_MS],
        [-1, MONITOR_HEALTHY_INTERVAL_MS],
        [1, 15_000],
        [2, 30_000],
        [3, 60_000],
        [4, 120_000],
        [5, 300_000],
        [6, 300_000],
        [7, 300_000],
    ])("streak %i -> %i ms with zero jitter", (failures, expected) => {
        expect(nextMonitorDelayMs(failures, undefined, () => 0.5)).toBeCloseTo(expected, 5);
    });

    it("applies -10% and +10% jitter bounds on failure delays", () => {
        expect(nextMonitorDelayMs(1, undefined, () => 0)).toBeCloseTo(13_500, 5);
        expect(nextMonitorDelayMs(1, undefined, () => 1)).toBeCloseTo(16_500, 5);
        expect(nextMonitorDelayMs(7, undefined, () => 1)).toBeCloseTo(330_000, 5);
    });

    it("never jitters the healthy interval and honours a custom one", () => {
        expect(nextMonitorDelayMs(0, 1234, () => 1)).toBe(1234);
        expect(nextMonitorDelayMs(0, undefined, () => 0)).toBe(MONITOR_HEALTHY_INTERVAL_MS);
    });
});
