import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import {
    acceptKeetaOrder,
    cancelKeetaOrder,
    fetchKeetaOrder,
    fetchKeetaOrders,
    rejectKeetaOrder,
} from "./keetaOrders";
import { KeetaApiError } from "../../domains/management/keeta/types";
import { makeKeetaActionResult, makeKeetaOrderState } from "../../domains/management/keeta/orders/keetaOrderFixtures.testutil";

// Uses the manual mock at __mocks__/client.ts, like keeta.test.ts.
jest.mock("./client");

/**
 * What the POS needs of these calls that is invisible from the components, which mock the module:
 *  - an OUTCOME body (`{ outcome: "KEETA_REJECTED", ... }`) is the answer on 202/400/404/409/502 too, and is
 *    returned, not thrown: "Keeta refused: code N" is what staff came to read;
 *  - anything without an outcome (a 403, a 500, the list's plain 409) is a KeetaApiError carrying the
 *    server's own words and the status.
 */

const mockAuthFetch = jest.mocked(authFetch);
const ORDERS = `${BASE_URL}/keeta/orders`;

beforeEach(() => {
    mockAuthFetch.mockReset();
});

function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

function calledUrl(): string {
    return mockAuthFetch.mock.calls[0][0];
}

function calledInit(): RequestInit {
    return mockAuthFetch.mock.calls[0][1] ?? {};
}

function sentBody(): Record<string, unknown> {
    const parsed: unknown = JSON.parse(String(calledInit().body));
    if (typeof parsed !== "object" || parsed === null) throw new Error("expected the body to be a JSON object");
    return Object.fromEntries(Object.entries(parsed));
}

async function caught(promise: Promise<unknown>): Promise<unknown> {
    try {
        await promise;
    } catch (error) {
        return error;
    }
    throw new Error("expected the call to reject");
}

describe("keetaOrders api: URLs, methods and bodies", () => {
    it("lists a branch's orders with a GET and the branch id url-encoded", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([makeKeetaOrderState()]));

        const orders = await fetchKeetaOrders("a b/1");

        expect(calledUrl()).toBe(`${ORDERS}?branchId=a%20b%2F1`);
        expect(calledInit().method).toBe("GET");
        expect(orders).toHaveLength(1);
        expect(orders[0].orderViewId).toBe("756823555550101");
    });

    it("reads one order by our order id with a GET", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeKeetaOrderState()));

        const order = await fetchKeetaOrder(42);

        expect(calledUrl()).toBe(`${ORDERS}/42`);
        expect(calledInit().method).toBe("GET");
        expect(order.orderId).toBe(42);
    });

    it("accepts with a POST that has no body", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeKeetaActionResult()));

        const result = await acceptKeetaOrder(42);

        expect(calledUrl()).toBe(`${ORDERS}/42/accept`);
        expect(calledInit().method).toBe("POST");
        expect(calledInit().body).toBeUndefined();
        expect(result.outcome).toBe("DONE");
    });

    it("rejects with a POST carrying the cancel code and reason as JSON", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeKeetaActionResult({ action: "CANCEL" })));

        await rejectKeetaOrder(42, { cancelCode: 500000, reason: "Oven broke" });

        expect(calledUrl()).toBe(`${ORDERS}/42/reject`);
        expect(calledInit().method).toBe("POST");
        expect(sentBody()).toEqual({ cancelCode: 500000, reason: "Oven broke" });
        expect(new Headers(calledInit().headers).get("Content-Type")).toBe("application/json");
    });

    it("sends no reason key at all for a code that needs none", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeKeetaActionResult({ action: "CANCEL" })));

        await rejectKeetaOrder(42, { cancelCode: 500001 });

        expect(sentBody()).toEqual({ cancelCode: 500001 });
        expect(Object.keys(sentBody())).toEqual(["cancelCode"]);
    });

    it("cancels with a POST carrying the cancel code as JSON", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeKeetaActionResult({ action: "CANCEL" })));

        await cancelKeetaOrder(42, { cancelCode: 500003 });

        expect(calledUrl()).toBe(`${ORDERS}/42/cancel`);
        expect(calledInit().method).toBe("POST");
        expect(sentBody()).toEqual({ cancelCode: 500003 });
    });

    it("makes one attempt for a POST: it asks authFetch for no retry options", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeKeetaActionResult()));

        await acceptKeetaOrder(42);

        expect(mockAuthFetch.mock.calls[0][2]).toBeUndefined();
    });
});

describe("keetaOrders api: outcome bodies on a refusal status", () => {
    it.each([
        [202, "RETRYING", () => acceptKeetaOrder(42)],
        [202, "IN_PROGRESS", () => rejectKeetaOrder(42, { cancelCode: 500001 })],
        [400, "INVALID_REQUEST", () => rejectKeetaOrder(42, { cancelCode: 500000, reason: "x" })],
        [404, "NOT_FOUND", () => acceptKeetaOrder(42)],
        [409, "INVALID_STATE", () => cancelKeetaOrder(42, { cancelCode: 500001 })],
        [409, "DISABLED", () => acceptKeetaOrder(42)],
        [409, "NO_ACTIVE_TOKEN", () => rejectKeetaOrder(42, { cancelCode: 500002 })],
        [502, "KEETA_REJECTED", () => acceptKeetaOrder(42)],
    ])("returns the body of a %i (%s) instead of throwing", async (status, outcome, call) => {
        mockAuthFetch.mockResolvedValueOnce(
            json({ outcome, orderId: 42, action: "CONFIRM", keetaCode: 2090006004, keetaMessage: "Order status does not support this", state: null }, status)
        );

        const result = await call();

        expect(result).toMatchObject({ outcome, keetaCode: 2090006004, keetaMessage: "Order status does not support this" });
    });
});

describe("keetaOrders api: refusals without an outcome", () => {
    it("throws a KeetaApiError with the status and the server's message for a cancel that is not the caller's to make", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ status: 403, error: "Forbidden", message: "Access Denied" }, 403));

        const error = await caught(cancelKeetaOrder(42, { cancelCode: 500001 }));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Access Denied", status: 403, outcome: null });
    });

    it("throws for a 500 that has no outcome in it", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Internal Server Error" }, 500));

        const error = await caught(acceptKeetaOrder(42));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Internal Server Error", status: 500 });
    });

    it("throws a KeetaApiError with status 409 and the reason when the list says the integration is off", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            json({ status: 409, error: "Conflict", message: "The Keeta integration is switched off" }, 409)
        );

        const error = await caught(fetchKeetaOrders("branch-1"));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "The Keeta integration is switched off", status: 409 });
    });

    it("throws for an order that is not an Open-API Keeta order", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ status: 404, message: "Not a Keeta Open API order" }, 404));

        const error = await caught(fetchKeetaOrder(7));

        expect(error).toMatchObject({ message: "Not a Keeta Open API order", status: 404 });
    });

    it("falls back to the status line when the body says nothing readable", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("<html>Bad gateway</html>", { status: 502 }));

        const error = await caught(acceptKeetaOrder(42));

        expect(error).toMatchObject({ message: "Request failed (HTTP 502)", status: 502, outcome: null });
    });

    it("lets a transport failure reach the caller as it is, never turned into an answer", async () => {
        const offline = new TypeError("Failed to fetch");
        mockAuthFetch.mockRejectedValueOnce(offline);

        const error = await caught(acceptKeetaOrder(42));

        expect(error).toBe(offline);
    });
});
