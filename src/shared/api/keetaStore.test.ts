import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import { fetchKeetaShops, fetchKeetaShopState, pauseKeetaShop, resumeKeetaShop } from "./keetaStore";
import { KeetaApiError } from "../../domains/management/keeta/types";
import { makeStore } from "../../domains/management/keeta/keetaFixtures.testutil";

// Uses the manual mock at __mocks__/client.ts, like keeta.test.ts.
jest.mock("./client");

/**
 * Pause and resume answer an OUTCOME body on 404/409/502 as well as on 200, and the body is returned, not
 * thrown: "Keeta refused: code N" and "another pause is running" are what the manager came to read. A 403
 * has no outcome in it and is thrown as a KeetaApiError.
 */

const mockAuthFetch = jest.mocked(authFetch);
const SHOPS = `${BASE_URL}/keeta/shops`;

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

async function caught(promise: Promise<unknown>): Promise<unknown> {
    try {
        await promise;
    } catch (error) {
        return error;
    }
    throw new Error("expected the call to reject");
}

describe("keetaStore api: URLs and methods", () => {
    it("lists a branch's shops with a GET and the branch id url-encoded", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([makeStore().state]));

        const shops = await fetchKeetaShops("a b/1");

        expect(calledUrl()).toBe(`${SHOPS}?branchId=a%20b%2F1`);
        expect(calledInit().method).toBe("GET");
        expect(shops).toHaveLength(1);
        expect(shops[0].shopId).toBe(101);
    });

    it("reads one shop's state with a GET", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeStore({ pausedByUs: true, pausedBy: "amira" }).state));

        const state = await fetchKeetaShopState(101);

        expect(calledUrl()).toBe(`${SHOPS}/101/state`);
        expect(calledInit().method).toBe("GET");
        expect(state.pausedBy).toBe("amira");
    });

    it("pauses with a POST that has no body, and returns the state it answers with", async () => {
        const state = makeStore({ pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-23T12:00:00" }).state;
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "PAUSED", shopId: 101, state }));

        const result = await pauseKeetaShop(101);

        expect(calledUrl()).toBe(`${SHOPS}/101/pause`);
        expect(calledInit().method).toBe("POST");
        expect(calledInit().body).toBeUndefined();
        expect(result).toEqual({ outcome: "PAUSED", shopId: 101, state });
    });

    it("resumes with a POST that has no body", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "RESUMED", shopId: 101, state: makeStore().state }));

        const result = await resumeKeetaShop(101);

        expect(calledUrl()).toBe(`${SHOPS}/101/resume`);
        expect(calledInit().method).toBe("POST");
        expect(result.outcome).toBe("RESUMED");
    });

    it("makes one attempt for a POST: it asks authFetch for no retry options", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "PAUSED", shopId: 101 }));

        await pauseKeetaShop(101);

        expect(mockAuthFetch.mock.calls[0][2]).toBeUndefined();
    });
});

describe("keetaStore api: outcome bodies on a refusal status", () => {
    it.each([
        [404, "SHOP_NOT_FOUND", () => pauseKeetaShop(101)],
        [409, "SHOP_NOT_MAPPED", () => resumeKeetaShop(101)],
        [409, "DISABLED", () => pauseKeetaShop(101)],
        [409, "NO_ACTIVE_TOKEN", () => resumeKeetaShop(101)],
        [409, "BUSY", () => pauseKeetaShop(101)],
        [502, "KEETA_REJECTED", () => pauseKeetaShop(101)],
        [502, "KEETA_UNREACHABLE", () => resumeKeetaShop(101)],
    ])("returns the body of a %i (%s) instead of throwing", async (status, outcome, call) => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome, shopId: 101, keetaCode: 107000711, keetaMessage: "no" }, status));

        const result = await call();

        expect(result).toEqual({ outcome, shopId: 101, keetaCode: 107000711, keetaMessage: "no" });
    });
});

describe("keetaStore api: refusals without an outcome", () => {
    it("throws a KeetaApiError with the status and the server's message for a caller who is not a manager", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ status: 403, error: "Forbidden", message: "Access Denied" }, 403));

        const error = await caught(fetchKeetaShops("branch-1"));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Access Denied", status: 403, outcome: null });
    });

    it("throws for a pause that was not the caller's to make", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ status: 403, message: "Access Denied" }, 403));

        const error = await caught(pauseKeetaShop(101));

        expect(error).toMatchObject({ message: "Access Denied", status: 403 });
    });

    it("throws for a 500 that has no outcome in it", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Internal Server Error" }, 500));

        const error = await caught(fetchKeetaShopState(101));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Internal Server Error", status: 500 });
    });

    it("lets a transport failure reach the caller as it is, never turned into an answer", async () => {
        const offline = new TypeError("Failed to fetch");
        mockAuthFetch.mockRejectedValueOnce(offline);

        const error = await caught(resumeKeetaShop(101));

        expect(error).toBe(offline);
    });
});
