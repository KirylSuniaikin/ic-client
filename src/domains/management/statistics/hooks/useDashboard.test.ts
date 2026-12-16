import {jest, describe, it, expect, beforeEach} from "@jest/globals";
import {renderHook, act, waitFor} from "@testing-library/react";
import {fetchDashboardStats, fetchDeliveryAvailabilityStats} from "../../../../shared/api/management";
import {useDashboard} from "./useDashboard";
import type {DashboardMetrics, DashboardQuery, DashboardResponse, DeliveryAvailabilityStats} from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts (hoisted above the imports).
jest.mock("../../../../shared/api/management");

const mockDashboard = jest.mocked(fetchDashboardStats);
const mockAvailability = jest.mocked(fetchDeliveryAvailabilityStats);

function metrics(revenue: number): DashboardMetrics {
    return {
        revenue,
        orders: 10,
        averageOrderValue: revenue / 10,
        channels: {
            pickUp: {revenue, orders: 10},
            delivery: {revenue: 0, orders: 0},
            talabat: {revenue: 0, orders: 0},
            keeta: {revenue: 0, orders: 0},
        },
        newCustomers: 1,
        returningCustomers: 2,
        returningOrderShare: 0.5,
        ordersPerCustomer: 1.2,
        cameBackWithin30DaysShare: 0.3,
        averagePrepSeconds: 600,
    };
}

function response(revenue: number, query: DashboardQuery = QUERY): DashboardResponse {
    return {
        period: {startDate: query.startDate, finishDate: query.finishDate},
        comparePeriod: {startDate: query.compareStartDate, finishDate: query.compareFinishDate},
        total: metrics(revenue),
        previousTotal: metrics(revenue / 2),
        branches: [],
    };
}

const AVAILABILITY: DeliveryAvailabilityStats = {
    observedSeconds: 100,
    unavailableSeconds: 10,
    byReason: [{reason: "NO_COURIER", seconds: 10, occurrences: 1}],
    byHour: [],
};

const QUERY: DashboardQuery = {
    startDate: "2026-11-23",
    finishDate: "2026-11-29",
    compareStartDate: "2026-11-16",
    compareFinishDate: "2026-11-22",
};

function deferred<T>(): {promise: Promise<T>; resolve: (value: T) => void} {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(r => {
        resolve = r;
    });
    return {promise, resolve};
}

describe("useDashboard", () => {
    beforeEach(() => {
        jest.resetAllMocks();
        mockAvailability.mockResolvedValue(AVAILABILITY);
    });

    it("loads the dashboard and availability for the period and the compare period", async () => {
        mockDashboard.mockResolvedValue(response(100));

        const {result} = renderHook(() => useDashboard(["b1"], QUERY, true));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.data?.total.revenue).toBe(100);
        expect(mockDashboard).toHaveBeenCalledWith(QUERY, "b1");
        expect(mockAvailability).toHaveBeenCalledWith("2026-11-23", "2026-11-29", "b1");
        expect(mockAvailability).toHaveBeenCalledWith("2026-11-16", "2026-11-22", "b1");
        // One branch: no branch table, so no per-branch calls.
        expect(mockAvailability).toHaveBeenCalledTimes(2);
        expect(result.current.availability.current).toEqual(AVAILABILITY);
        expect(result.current.availability.previous).toEqual(AVAILABILITY);
    });

    it("fetches availability per branch when two or more are selected", async () => {
        mockDashboard.mockResolvedValue(response(100));

        const {result} = renderHook(() => useDashboard(["b1", "b2"], QUERY, true));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(mockAvailability).toHaveBeenCalledWith("2026-11-23", "2026-11-29", "b1");
        expect(mockAvailability).toHaveBeenCalledWith("2026-11-23", "2026-11-29", "b2");
        expect(Object.keys(result.current.availability.byBranch)).toEqual(["b1", "b2"]);
    });

    it("refetches when the branches or the dates change, and on reload", async () => {
        mockDashboard.mockResolvedValue(response(100));

        const {result, rerender} = renderHook(
            ({ids, query}: {ids: string[]; query: DashboardQuery}) => useDashboard(ids, query, true),
            {initialProps: {ids: ["b1"], query: QUERY}},
        );
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(mockDashboard).toHaveBeenCalledTimes(1);

        // An equal query in a new object is not a change.
        rerender({ids: ["b1"], query: {...QUERY}});
        expect(mockDashboard).toHaveBeenCalledTimes(1);

        rerender({ids: ["b2"], query: QUERY});
        await waitFor(() => expect(mockDashboard).toHaveBeenCalledTimes(2));
        expect(mockDashboard).toHaveBeenLastCalledWith(QUERY, "b2");

        const later = {...QUERY, compareStartDate: "2025-11-23", compareFinishDate: "2025-11-29"};
        rerender({ids: ["b2"], query: later});
        await waitFor(() => expect(mockDashboard).toHaveBeenCalledTimes(3));
        expect(mockDashboard).toHaveBeenLastCalledWith(later, "b2");

        act(() => result.current.reload());
        await waitFor(() => expect(mockDashboard).toHaveBeenCalledTimes(4));
        await waitFor(() => expect(result.current.loading).toBe(false));
    });

    it("ignores a response that lands after its inputs changed", async () => {
        const slow = deferred<DashboardResponse>();
        const fast = deferred<DashboardResponse>();
        mockDashboard.mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise);

        const {result, rerender} = renderHook(
            ({ids}: {ids: string[]}) => useDashboard(ids, QUERY, true),
            {initialProps: {ids: ["b1"]}},
        );
        rerender({ids: ["b2"]});

        await act(async () => fast.resolve(response(200)));
        await waitFor(() => expect(result.current.data?.total.revenue).toBe(200));

        await act(async () => slow.resolve(response(1)));
        expect(result.current.data?.total.revenue).toBe(200);
        expect(result.current.loading).toBe(false);
    });

    it("reports a dashboard failure", async () => {
        mockDashboard.mockRejectedValue(new Error("Failed to load the dashboard: HTTP 500"));

        const {result} = renderHook(() => useDashboard(["b1"], QUERY, true));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.error).toBe("Failed to load the dashboard: HTTP 500");
        expect(result.current.data).toBeNull();
        // The availability figures still arrive: one failure does not hide the other.
        expect(result.current.availability.current).toEqual(AVAILABILITY);
    });

    it("reports an availability failure separately, leaving the dashboard intact", async () => {
        mockDashboard.mockResolvedValue(response(100));
        mockAvailability.mockReset();
        mockAvailability.mockResolvedValueOnce(AVAILABILITY).mockRejectedValueOnce(new Error("HTTP 503"));

        const {result} = renderHook(() => useDashboard(["b1"], QUERY, true));

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.error).toBeNull();
        expect(result.current.availabilityError).toBe("HTTP 503");
        expect(result.current.availability.current).toEqual(AVAILABILITY);
        expect(result.current.availability.previous).toBeNull();
    });

    it("fetches nothing when disabled", () => {
        const {result} = renderHook(() => useDashboard(["b1"], QUERY, false));

        expect(mockDashboard).not.toHaveBeenCalled();
        expect(mockAvailability).not.toHaveBeenCalled();
        expect(result.current.loading).toBe(false);
    });
});
