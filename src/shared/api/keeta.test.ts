import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import {
    compareKeetaHours,
    fetchKeetaStatus,
    fetchKeetaSyncs,
    mapKeetaShopToBranch,
    pushKeetaHours,
    runKeetaConnectionTest,
    syncKeetaMenu,
} from "./keeta";
import { KeetaApiError } from "../../domains/management/keeta/types";

// Uses the manual mock at __mocks__/client.ts, like dispatcher.test.ts and management.test.ts.
jest.mock("./client");

/**
 * Two decisions in keeta.ts are invisible from the component side, which mocks it wholesale:
 *
 *  - an OUTCOME body (`{ outcome: "DISABLED" }`) is the answer on 409/422/502 too, and is returned,
 *    not thrown: "the integration is off" and "Keeta refused: code N" are what the owner came to read;
 *  - anything without an outcome (a 400, a 403, a 500, a proxy page) is a KeetaApiError carrying the
 *    server's own words.
 */

const mockAuthFetch = jest.mocked(authFetch);
const BASE = `${BASE_URL}/keeta/admin`;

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
    return mockAuthFetch.mock.calls[0][1];
}

async function caught(promise: Promise<unknown>): Promise<unknown> {
    try {
        await promise;
    } catch (error) {
        return error;
    }
    throw new Error("expected the call to reject");
}

describe("keeta api: URLs and methods", () => {
    it("reads the status with a GET", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ enabled: false }));

        const status = await fetchKeetaStatus();

        expect(calledUrl()).toBe(`${BASE}/status`);
        expect(calledInit().method).toBe("GET");
        expect(status).toEqual({ enabled: false });
    });

    it("runs the connection test with a POST", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ ok: false, failure: "DISABLED" }));

        const result = await runKeetaConnectionTest();

        expect(calledUrl()).toBe(`${BASE}/connection-test`);
        expect(calledInit().method).toBe("POST");
        expect(result.failure).toBe("DISABLED");
    });

    it("maps a shop to a branch with a PUT carrying the branch id as JSON", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ shopId: 7, branchId: "b-1" }));

        await mapKeetaShopToBranch(7, "b-1");

        expect(calledUrl()).toBe(`${BASE}/shops/7/branch`);
        expect(calledInit().method).toBe("PUT");
        expect(JSON.parse(String(calledInit().body))).toEqual({ branchId: "b-1" });
        expect(new Headers(calledInit().headers).get("Content-Type")).toBe("application/json");
    });

    it("compares hours with a GET that is never retried", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "COMPARED", shopId: 7 }));

        await compareKeetaHours(7);

        expect(calledUrl()).toBe(`${BASE}/shops/7/hours`);
        expect(calledInit().method).toBe("GET");
        // A 502 here is Keeta's answer, not a blip: retrying would only call Keeta again.
        expect(mockAuthFetch.mock.calls[0][2]).toEqual({ retryDelaysMs: [] });
    });

    it.each([true, false])("pushes hours as a POST with dryRun=%s", async dryRun => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: dryRun ? "DRY_RUN" : "PUSHED", shopId: 7 }));

        await pushKeetaHours(7, dryRun);

        expect(calledUrl()).toBe(`${BASE}/shops/7/hours/push?dryRun=${dryRun}`);
        expect(calledInit().method).toBe("POST");
    });

    it("dry-runs a shop's menu by shop id", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "DRY_RUN" }));

        await syncKeetaMenu({ shopId: 7 }, true);

        expect(calledUrl()).toBe(`${BASE}/menu/sync?shopId=7&dryRun=true`);
        expect(calledInit().method).toBe("POST");
    });

    it("dry-runs a branch's menu by url-encoded branch id", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "DRY_RUN" }));

        await syncKeetaMenu({ branchId: "a b/1" }, true);

        expect(calledUrl()).toBe(`${BASE}/menu/sync?branchId=a%20b%2F1&dryRun=true`);
    });

    it("sends a menu live with dryRun=false", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "SUBMITTED", taskId: 5 }));

        await syncKeetaMenu({ shopId: 7 }, false);

        expect(calledUrl()).toBe(`${BASE}/menu/sync?shopId=7&dryRun=false`);
    });

    it("lists the newest 20 syncs of one shop by default", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await fetchKeetaSyncs(7);

        expect(calledUrl()).toBe(`${BASE}/menu/syncs?shopId=7&limit=20`);
        expect(calledInit().method).toBe("GET");
    });

    it("lists every shop's syncs when no shop is given", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await fetchKeetaSyncs();

        expect(calledUrl()).toBe(`${BASE}/menu/syncs?limit=20`);
    });
});

describe("keeta api: outcome bodies on a refusal status", () => {
    it.each([
        ["hours push", 409, "DISABLED", () => pushKeetaHours(7, false)],
        ["hours push", 422, "CLOSED_WEEK", () => pushKeetaHours(7, true)],
        ["hours push", 502, "KEETA_REJECTED", () => pushKeetaHours(7, false)],
        ["hours compare", 502, "KEETA_UNREACHABLE", () => compareKeetaHours(7)],
        ["menu sync", 409, "SHOP_NOT_MAPPED", () => syncKeetaMenu({ shopId: 7 }, true)],
        ["menu sync", 422, "INVALID", () => syncKeetaMenu({ shopId: 7 }, false)],
        ["menu sync", 502, "KEETA_REJECTED", () => syncKeetaMenu({ shopId: 7 }, false)],
    ])("returns the %s body on %i (%s) instead of throwing", async (_label, status, outcome, call) => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome, keetaCode: 107000711, keetaMessage: "no" }, status));

        const result = await call();

        expect(result).toMatchObject({ outcome, keetaCode: 107000711, keetaMessage: "no" });
    });
});

describe("keeta api: refusals without an outcome", () => {
    it("throws a KeetaApiError carrying Spring's message and the status", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ status: 403, error: "Forbidden", message: "Access Denied" }, 403));

        const error = await caught(fetchKeetaStatus());

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Access Denied", status: 403, outcome: null, keetaCode: null });
    });

    it("throws on a 400 from the sync endpoint rather than inventing an outcome", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Give exactly one of shopId and branchId" }, 400));

        const error = await caught(syncKeetaMenu({ shopId: 7 }, true));

        expect(error).toMatchObject({ message: "Give exactly one of shopId and branchId", status: 400 });
    });

    it("shows the 409 reason of a branch mapping", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Shop 7 has left the authorized list" }, 409));

        const error = await caught(mapKeetaShopToBranch(7, "b-1"));

        expect(error).toMatchObject({ message: "Shop 7 has left the authorized list", status: 409 });
    });

    it("prefers Keeta's message, then the first listed error, then Spring's message", async () => {
        mockAuthFetch
            .mockResolvedValueOnce(json({ keetaMessage: "from keeta", keetaCode: 9, errors: [{ message: "from errors" }], message: "from spring" }, 500))
            .mockResolvedValueOnce(json({ errors: [{ message: "from errors" }], message: "from spring" }, 500))
            .mockResolvedValueOnce(json({ errors: [], message: "from spring" }, 500));

        const first = await caught(fetchKeetaStatus());
        const second = await caught(fetchKeetaStatus());
        const third = await caught(fetchKeetaStatus());

        expect(first).toMatchObject({ message: "from keeta", keetaCode: 9 });
        expect(second).toMatchObject({ message: "from errors" });
        expect(third).toMatchObject({ message: "from spring" });
    });

    it("falls back to the status line when the body says nothing readable", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("<html>Bad gateway</html>", { status: 502 }));

        const error = await caught(fetchKeetaStatus());

        expect(error).toMatchObject({ message: "Request failed (HTTP 502)", status: 502, outcome: null });
    });

    it("treats an unreadable success body as a failure the owner can see", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("not json", { status: 200 }));

        const error = await caught(fetchKeetaStatus());

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Request failed (HTTP 200)", status: 200 });
    });
});

describe("keeta api: plain endpoints throw on any non-2xx", () => {
    it("throws from the sync history with the server's message", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Access Denied" }, 403));

        const error = await caught(fetchKeetaSyncs(7));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Access Denied", status: 403 });
    });

    it("throws from the connection test with the server's message", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Access Denied" }, 403));

        const error = await caught(runKeetaConnectionTest());

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Access Denied", status: 403 });
    });

    it("throws from the hours endpoints when the body has no outcome", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Internal Server Error" }, 500));

        const error = await caught(pushKeetaHours(7, false));

        expect(error).toMatchObject({ message: "Internal Server Error", status: 500, outcome: null });
    });

    it("keeps the HTTP status of a 404 branch mapping next to the server's message", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Branch not found" }, 404));

        const error = await caught(mapKeetaShopToBranch(7, "b-9"));

        expect(error).toMatchObject({ message: "Branch not found", status: 404 });
    });

    it("lets a transport failure reach the caller as it is, never turned into an answer", async () => {
        const offline = new TypeError("Failed to fetch");
        mockAuthFetch.mockRejectedValueOnce(offline);

        const error = await caught(syncKeetaMenu({ shopId: 7 }, false));

        expect(error).toBe(offline);
    });
});

describe("keeta api: a successful outcome body", () => {
    it("returns a 200 sync body untouched, including its payload and counts", async () => {
        const body = { outcome: "DRY_RUN", shopId: 7, valid: true, counts: { spus: 3 }, errors: [], warnings: [], payload: { categories: [] } };
        mockAuthFetch.mockResolvedValueOnce(json(body));

        const result = await syncKeetaMenu({ shopId: 7 }, true);

        expect(result).toEqual(body);
    });

    it("returns the hours comparison of a 200 untouched", async () => {
        const body = { outcome: "COMPARED", shopId: 7, matches: false, differingDays: ["tue"] };
        mockAuthFetch.mockResolvedValueOnce(json(body));

        const result = await compareKeetaHours(7);

        expect(result).toEqual(body);
    });
});
