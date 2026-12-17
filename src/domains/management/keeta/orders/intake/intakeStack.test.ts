import { describe, it, expect } from "@jest/globals";
import { makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type { KeetaOrderStateTO } from "../types";
import { compareByArrival, newestOf, oldestFirst } from "./intakeStack";

function order(orderViewId: string, receivedAt: string): KeetaOrderStateTO {
    return makeKeetaOrderState({ orderViewId, receivedAt });
}

describe("compareByArrival", () => {
    it("puts the order received first first", () => {
        const earlier = order("756823555550102", "2026-10-23T12:00:06");
        const later = order("756823555550101", "2026-10-23T12:00:07");

        expect(compareByArrival(earlier, later)).toBeLessThan(0);
        expect(compareByArrival(later, earlier)).toBeGreaterThan(0);
    });

    it("breaks a tie in the second by Keeta's order id", () => {
        const lower = order("756823555550101", "2026-10-23T12:00:06");
        const higher = order("756823555550102", "2026-10-23T12:00:06");

        expect(compareByArrival(lower, higher)).toBeLessThan(0);
        expect(compareByArrival(higher, lower)).toBeGreaterThan(0);
    });

    it("reads a shorter id as the smaller one before it compares characters", () => {
        const short = order("99", "2026-10-23T12:00:06");
        const long = order("100", "2026-10-23T12:00:06");

        expect(compareByArrival(short, long)).toBeLessThan(0);
        expect(compareByArrival(long, short)).toBeGreaterThan(0);
    });

    it("finds the same order equal to itself", () => {
        const same = order("756823555550101", "2026-10-23T12:00:06");

        expect(compareByArrival(same, same)).toBe(0);
    });
});

describe("oldestFirst", () => {
    it("lists the orders oldest first, whatever order it is given them in", () => {
        const first = order("756823555550101", "2026-10-23T12:00:06");
        const second = order("756823555550102", "2026-10-23T12:00:06");
        const third = order("756823555550103", "2026-10-23T12:01:30");

        expect(oldestFirst([third, second, first])).toEqual([first, second, third]);
    });

    it("hands back the very same order objects, and leaves the list it was given as it was", () => {
        const first = order("756823555550101", "2026-10-23T12:00:06");
        const second = order("756823555550102", "2026-10-23T12:01:30");
        const given = [second, first];

        const sorted = oldestFirst(given);

        expect(sorted[0]).toBe(first);
        expect(sorted[1]).toBe(second);
        expect(given).toEqual([second, first]);
    });
});

describe("newestOf", () => {
    it("is null for an empty stack", () => {
        expect(newestOf([])).toBeNull();
    });

    it("is the order received last, wherever it stands in the list", () => {
        const first = order("756823555550101", "2026-10-23T12:00:06");
        const last = order("756823555550102", "2026-10-23T12:01:30");
        const middle = order("756823555550103", "2026-10-23T12:00:45");

        expect(newestOf([last, first, middle])).toBe(last);
        expect(newestOf([first, middle, last])).toBe(last);
    });

    it("is the order with the greater id when two arrived in the same second", () => {
        const lower = order("756823555550101", "2026-10-23T12:00:06");
        const higher = order("756823555550102", "2026-10-23T12:00:06");

        expect(newestOf([higher, lower])).toBe(higher);
        expect(newestOf([lower, higher])).toBe(higher);
    });

    it("is the only order of a stack of one", () => {
        const only = order("756823555550101", "2026-10-23T12:00:06");

        expect(newestOf([only])).toBe(only);
    });
});
