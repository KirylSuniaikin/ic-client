import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import {
    compareKeetaHours,
    createKeetaGroup,
    createKeetaOption,
    deleteKeetaGroup,
    deleteKeetaOption,
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaGroupUsage,
    replaceKeetaGroupProducts,
    fetchKeetaItemAvailableTime,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaStatus,
    fetchKeetaStatuses,
    fetchKeetaSyncs,
    mapKeetaShopToBranch,
    pushKeetaHours,
    refreshKeetaToken,
    reorderKeetaOptions,
    replaceKeetaOptionGroups,
    replaceKeetaProductGroups,
    runKeetaConnectionTest,
    setKeetaItemAvailableTime,
    setKeetaOptionRelatedProduct,
    setKeetaOptionStatus,
    setKeetaProductStatus,
    syncKeetaMenu,
    updateKeetaGroup,
    updateKeetaOption,
    updateKeetaProduct,
} from "./keeta";
import { KeetaApiError } from "../../domains/management/keeta/types";
import type { GroupRequest, OptionCreateRequest, ProductUpdateRequest } from "../../domains/management/keeta/types";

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

describe("keeta api: catalog modifier URLs, methods and bodies", () => {
    const CATALOG = `${BASE}/menu/catalog`;
    const groupRequest: GroupRequest = { name: "Sauce choice", nameAr: "اختيار الصوص", minNumber: 1, maxNumber: 1, repeatable: 0 };
    const optionRequest: OptionCreateRequest = { name: "Garlic mayo", nameAr: null, keetaPrice: 0.2, source: null };
    const productRequest: ProductUpdateRequest = {
        categoryId: 2,
        name: null,
        nameAr: null,
        description: null,
        descriptionAr: null,
        keetaPrice: 3.9,
        isSpecialty: null,
        availableTime: { code: 1, values: ["11:00-15:00", "", "", "", "", "", ""] },
        allergens: ["Milk"],
        enabled: false,
        spec: "Family",
        specAr: "عائلي",
    };

    // One row per catalog function: [label, call, url, method, body sent (undefined for none)].
    const rows: [string, () => Promise<unknown>, string, string, unknown][] = [
        ["fetchKeetaCategories", () => fetchKeetaCategories(), `${CATALOG}/categories`, "GET", undefined],
        ["fetchKeetaProducts of one category", () => fetchKeetaProducts(4), `${CATALOG}/products?categoryId=4`, "GET", undefined],
        ["fetchKeetaProducts of all categories", () => fetchKeetaProducts(), `${CATALOG}/products`, "GET", undefined],
        ["fetchKeetaProduct", () => fetchKeetaProduct(12), `${CATALOG}/products/12`, "GET", undefined],
        ["updateKeetaProduct", () => updateKeetaProduct(12, productRequest), `${CATALOG}/products/12`, "PUT", productRequest],
        ["replaceKeetaProductGroups", () => replaceKeetaProductGroups(12, [3, 9, 41]), `${CATALOG}/products/12/groups`, "PUT", { groupIds: [3, 9, 41] }],
        ["fetchKeetaGroups", () => fetchKeetaGroups(), `${CATALOG}/groups`, "GET", undefined],
        ["fetchKeetaGroup", () => fetchKeetaGroup(41), `${CATALOG}/groups/41`, "GET", undefined],
        ["createKeetaGroup", () => createKeetaGroup(groupRequest), `${CATALOG}/groups`, "POST", groupRequest],
        ["updateKeetaGroup", () => updateKeetaGroup(41, groupRequest), `${CATALOG}/groups/41`, "PUT", groupRequest],
        ["fetchKeetaGroupUsage", () => fetchKeetaGroupUsage(41), `${CATALOG}/groups/41/usage`, "GET", undefined],
        ["replaceKeetaGroupProducts", () => replaceKeetaGroupProducts(7, [3, 5]), `${CATALOG}/groups/7/products`, "PUT", { productIds: [3, 5] }],
        ["createKeetaOption", () => createKeetaOption(41, optionRequest), `${CATALOG}/groups/41/options`, "POST", optionRequest],
        ["reorderKeetaOptions", () => reorderKeetaOptions(41, [502, 501]), `${CATALOG}/groups/41/options/order`, "PUT", { ids: [502, 501] }],
        [
            "updateKeetaOption",
            () => updateKeetaOption(501, { name: "Ranch", nameAr: null, keetaPrice: 0.25 }),
            `${CATALOG}/options/501`,
            "PUT",
            { name: "Ranch", nameAr: null, keetaPrice: 0.25 },
        ],
        [
            "setKeetaOptionRelatedProduct",
            () => setKeetaOptionRelatedProduct(501, { productId: 12, kind: "SKU" }),
            `${CATALOG}/options/501/related-product`,
            "PUT",
            { productId: 12, kind: "SKU" },
        ],
        [
            "setKeetaOptionRelatedProduct clearing the relation",
            () => setKeetaOptionRelatedProduct(501, { productId: null, kind: null }),
            `${CATALOG}/options/501/related-product`,
            "PUT",
            { productId: null, kind: null },
        ],
        ["replaceKeetaOptionGroups", () => replaceKeetaOptionGroups(501, [3]), `${CATALOG}/options/501/groups`, "PUT", { groupIds: [3] }],
        ["fetchKeetaItemAvailableTime", () => fetchKeetaItemAvailableTime(10), `${CATALOG}/menu-items/10/available-time`, "GET", undefined],
        [
            "setKeetaItemAvailableTime weekly",
            () => setKeetaItemAvailableTime(10, { code: 1, values: ["11:00-15:00, 18:00-23:00", "", "", "", "", "", ""] }),
            `${CATALOG}/menu-items/10/available-time`,
            "PUT",
            { availableTime: { code: 1, values: ["11:00-15:00, 18:00-23:00", "", "", "", "", "", ""] } },
        ],
        [
            "setKeetaItemAvailableTime all day",
            () => setKeetaItemAvailableTime(10, null),
            `${CATALOG}/menu-items/10/available-time`,
            "PUT",
            { availableTime: null },
        ],
    ];

    it.each(rows)("%s calls the right URL with the right method and body", async (_label, call, url, method, body) => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 1 }));

        const result = await call();

        expect(mockAuthFetch).toHaveBeenCalledTimes(1);
        expect(calledUrl()).toBe(url);
        expect(calledInit().method).toBe(method);
        const sent = calledInit().body;
        expect(sent === undefined ? undefined : JSON.parse(String(sent))).toEqual(body);
        expect(new Headers(calledInit().headers).get("Content-Type")).toBe(body === undefined ? null : "application/json");
        expect(result).toEqual({ id: 1 });
    });

    const deletes: [string, () => Promise<void>, string][] = [
        ["deleteKeetaGroup", () => deleteKeetaGroup(41), `${CATALOG}/groups/41`],
        ["deleteKeetaOption", () => deleteKeetaOption(501), `${CATALOG}/options/501`],
    ];

    it.each(deletes)("%s sends a DELETE and resolves undefined on the empty 204", async (_label, call, url) => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

        await expect(call()).resolves.toBeUndefined();

        expect(calledUrl()).toBe(url);
        expect(calledInit().method).toBe("DELETE");
    });
});

describe("keeta api: the Sell on Keeta switches", () => {
    const CATALOG = `${BASE}/menu/catalog`;

    it("reads the statuses from GET …/catalog/statuses", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ products: [], options: [] }));

        const statuses = await fetchKeetaStatuses();

        expect(calledUrl()).toBe(`${CATALOG}/statuses`);
        expect(calledInit().method).toBe("GET");
        expect(statuses).toEqual({ products: [], options: [] });
    });

    it("puts the product switch and returns the answer", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "PUSHED", enabled: false, message: "ok", shops: [] }));

        const change = await setKeetaProductStatus(12, false);

        expect(calledUrl()).toBe(`${CATALOG}/products/12/status`);
        expect(calledInit().method).toBe("PUT");
        expect(JSON.parse(String(calledInit().body))).toEqual({ enabled: false });
        expect(change.outcome).toBe("PUSHED");
    });

    it("puts the option switch and returns the answer", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "PUSHED", enabled: true, message: "ok", shops: [] }));

        const change = await setKeetaOptionStatus(501, true);

        expect(calledUrl()).toBe(`${CATALOG}/options/501/status`);
        expect(calledInit().method).toBe("PUT");
        expect(JSON.parse(String(calledInit().body))).toEqual({ enabled: true });
        expect(change.outcome).toBe("PUSHED");
    });

    it.each([
        [409, "BUSY"],
        [409, "NOT_CONNECTED"],
        [502, "FAILED"],
    ])("returns the outcome body of a %i (%s) instead of throwing", async (status, outcome) => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome, enabled: true, message: "no", shops: [] }, status));

        const change = await setKeetaProductStatus(12, false);

        expect(change).toMatchObject({ outcome, enabled: true });
    });

    it("throws a KeetaApiError with Spring's message on a 404", async () => {
        const message = "No Keeta product 12";
        mockAuthFetch.mockResolvedValueOnce(json({ status: 404, error: "Not Found", message }, 404));

        const error = await caught(setKeetaProductStatus(12, true));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status: 404, outcome: null });
    });
});

describe("keeta api: catalog modifier refusals", () => {
    it("throws a 409 from a related product on an option that opens nested groups, with the server's message", async () => {
        const message =
            "The option opens nested groups, and Keeta allows either nested groups or a related product, not both; remove the nested groups first";
        mockAuthFetch.mockResolvedValueOnce(json({ timestamp: "2026-11-27T10:00:00Z", status: 409, error: "Conflict", message, path: "/x" }, 409));

        const error = await caught(setKeetaOptionRelatedProduct(501, { productId: 12, kind: "SPU" }));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status: 409, outcome: null, keetaCode: null });
    });

    it("throws a 422 from nested groups that go too deep, with the server's message", async () => {
        const message = "That would make more than two layers of groups, and Keeta allows two";
        mockAuthFetch.mockResolvedValueOnce(json({ status: 422, error: "Unprocessable Entity", message }, 422));

        const error = await caught(replaceKeetaOptionGroups(501, [3]));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status: 422, outcome: null });
    });

    it("throws a 409 ConflictResponse body (a lost race) with its message", async () => {
        const message = "This change conflicts with another edit; reload and try again";
        mockAuthFetch.mockResolvedValueOnce(json({ message }, 409));

        const error = await caught(updateKeetaGroup(41, { name: null, nameAr: null, minNumber: 0, maxNumber: null, repeatable: 0 }));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status: 409, outcome: null });
    });

    it("throws a 422 from a selling time the rules refuse, with the server's message and status", async () => {
        const message = "Monday has periods that overlap";
        mockAuthFetch.mockResolvedValueOnce(json({ status: 422, error: "Unprocessable Entity", message, path: "/x" }, 422));

        const error = await caught(setKeetaItemAvailableTime(10, { code: 1, values: ["11:00-15:00, 14:00-18:00", "", "", "", "", "", ""] }));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status: 422, outcome: null });
    });

    it("throws the 409 of an item with no Keeta product yet, with the server's message", async () => {
        const message = "This item has no Keeta product yet, so it has no Keeta selling time to set";
        mockAuthFetch.mockResolvedValueOnce(json({ status: 409, error: "Conflict", message }, 409));

        const error = await caught(setKeetaItemAvailableTime(10, null));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status: 409 });
    });

    it("throws the 409 of a delete refused on its empty-success path, reading the refusal body", async () => {
        const message = "The minimum (2) cannot be more than the number of options in the group (1)";
        mockAuthFetch.mockResolvedValueOnce(json({ message }, 409));

        const error = await caught(deleteKeetaOption(501));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status: 409 });
    });
});

describe("refreshKeetaToken", () => {
    function jsonWith(body: unknown, status: number, headers: Record<string, string> = {}): Response {
        return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
    }

    it("sends one POST with no retry", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "REFRESHED", expiresAt: "2026-11-05T09:15:00" }));

        await refreshKeetaToken();

        expect(mockAuthFetch).toHaveBeenCalledTimes(1);
        expect(calledUrl()).toBe(`${BASE}/token/refresh`);
        expect(calledInit().method).toBe("POST");
        expect(mockAuthFetch.mock.calls[0][2]).toEqual({ retryDelaysMs: [] });
    });

    it.each([
        [200, { outcome: "REFRESHED", expiresAt: "2026-11-05T09:15:00" }],
        [409, { outcome: "LOCKED_BY_OTHER" }],
        [502, { outcome: "FAILED", lastRefreshError: "KeetaApiException: 5000 bad secret" }],
    ])("returns the %i body as is", async (status, body) => {
        mockAuthFetch.mockResolvedValueOnce(jsonWith(body, status));

        expect(await refreshKeetaToken()).toEqual(body);
    });

    it("keeps the seconds of a 429 body", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonWith({ outcome: "RATE_LIMITED", retryAfterSeconds: 42 }, 429, { "Retry-After": "30" }));

        expect(await refreshKeetaToken()).toEqual({ outcome: "RATE_LIMITED", retryAfterSeconds: 42 });
    });

    it("falls back to the Retry-After header when the body has no seconds", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonWith({ outcome: "RATE_LIMITED" }, 429, { "Retry-After": "30" }));

        expect(await refreshKeetaToken()).toEqual({ outcome: "RATE_LIMITED", retryAfterSeconds: 30 });
    });

    it("resolves a 429 proxy page as RATE_LIMITED, with the header's seconds", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("<html>slow down</html>", { status: 429, headers: { "Retry-After": "12" } }));

        expect(await refreshKeetaToken()).toEqual({ outcome: "RATE_LIMITED", retryAfterSeconds: 12 });
    });

    it("resolves a bare 429 as RATE_LIMITED with no seconds", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("", { status: 429 }));

        expect(await refreshKeetaToken()).toEqual({ outcome: "RATE_LIMITED" });
    });

    it.each([403, 500])("throws a KeetaApiError for a %i with no outcome", async status => {
        mockAuthFetch.mockResolvedValueOnce(jsonWith({ message: "Access Denied" }, status));

        const error = await caught(refreshKeetaToken());

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Access Denied", status });
    });
});
