import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { BASE_URL } from "./client";
import {
    advanceStationUnit,
    allDoneStationOrder,
    dismissStationUnit,
    fetchStationView,
    remakeStationUnit,
    StationConflictError,
    StationForbiddenError,
    undoStationUnit,
} from "./stations";
import { makeOrder } from "../../domains/management/stations/testFixtures";

let mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
let savedFetch: typeof globalThis.fetch;

beforeEach(() => {
    savedFetch = global.fetch;
    mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    global.fetch = mockFetch as typeof fetch;
});

afterEach(() => {
    global.fetch = savedFetch;
});

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function lastCall(): { url: string; init: RequestInit } {
    const [url, init] = mockFetch.mock.calls[0];
    return { url: String(url), init: init ?? {} };
}

describe("fetchStationView", () => {
    it("GETs the view for the branch and parses it", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse({ branchId: "b 1", generatedAt: "t", settings: { doughWidgetEnabled: true }, orders: [] }));

        const view = await fetchStationView("b 1");

        expect(lastCall().url).toBe(`${BASE_URL}/stations/view?branchId=b%201`);
        expect(view.orders).toEqual([]);
    });

    it("throws on a non-ok status", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse({}, 404));

        await expect(fetchStationView("b1")).rejects.toThrow("Load station view failed (404)");
    });
});

describe("unit actions", () => {
    it.each([
        ["advance", advanceStationUnit],
        ["undo", undoStationUnit],
        ["remake", remakeStationUnit],
    ] as const)("POSTs %s with the expected stage", async (verb, call) => {
        mockFetch.mockResolvedValueOnce(jsonResponse(makeOrder()));

        const order = await call(42, "PACKING");

        const { url, init } = lastCall();
        expect(url).toBe(`${BASE_URL}/stations/units/42/${verb}`);
        expect(init.method).toBe("POST");
        expect(init.body).toBe(JSON.stringify({ expectedStage: "PACKING" }));
        expect(order.orderId).toBe(100);
    });

    it("POSTs all-done with the stage", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse(makeOrder()));

        await allDoneStationOrder(9, "MAKELINE");

        const { url, init } = lastCall();
        expect(url).toBe(`${BASE_URL}/stations/orders/9/all-done`);
        expect(init.body).toBe(JSON.stringify({ stage: "MAKELINE" }));
    });

    it("POSTs dismiss with no body", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse(makeOrder()));

        await dismissStationUnit(5);

        const { url, init } = lastCall();
        expect(url).toBe(`${BASE_URL}/stations/units/5/dismiss`);
        expect(init.body).toBeUndefined();
    });
});

describe("403 handling", () => {
    it("throws a StationForbiddenError from the view load", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse({ message: "Stations are not enabled for this branch" }, 403));

        await expect(fetchStationView("b1")).rejects.toBeInstanceOf(StationForbiddenError);
    });

    it("throws a StationForbiddenError from an action", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse({}, 403));

        await expect(advanceStationUnit(1, "DOUGH")).rejects.toBeInstanceOf(StationForbiddenError);
    });
});

describe("409 handling", () => {
    it("throws a StationConflictError carrying the code and the fresh order", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse({ code: "STAGE_MISMATCH", message: "moved", order: makeOrder({ revision: 9 }) }, 409));

        const error = await advanceStationUnit(1, "DOUGH").catch((e: unknown) => e);

        expect(error).toBeInstanceOf(StationConflictError);
        if (!(error instanceof StationConflictError)) return;
        expect(error.code).toBe("STAGE_MISMATCH");
        expect(error.order?.revision).toBe(9);
    });

    it("carries a null order when the order is gone", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse({ code: "ORDER_NOT_LIVE", message: "gone", order: null }, 409));

        const error = await undoStationUnit(1, "DONE").catch((e: unknown) => e);

        expect(error).toBeInstanceOf(StationConflictError);
        if (!(error instanceof StationConflictError)) return;
        expect(error.order).toBeNull();
    });

    it("throws a plain error on another failure status", async () => {
        mockFetch.mockResolvedValueOnce(jsonResponse({}, 400));

        await expect(remakeStationUnit(1, "DOUGH")).rejects.toThrow("Remake unit failed (400)");
    });
});
