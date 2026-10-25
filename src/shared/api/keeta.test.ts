import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import {
    compareKeetaHours,
    copyKeetaWebPrices,
    createKeetaCategory,
    createKeetaGroup,
    createKeetaOption,
    createKeetaProduct,
    deleteKeetaCategory,
    deleteKeetaGroup,
    deleteKeetaOption,
    deleteKeetaProduct,
    deleteKeetaProductPhoto,
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaGroupUsage,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaSources,
    fetchKeetaStatus,
    fetchKeetaSyncs,
    mapKeetaShopToBranch,
    pushKeetaHours,
    reorderKeetaCategories,
    reorderKeetaOptions,
    reorderKeetaProducts,
    replaceKeetaOptionGroups,
    replaceKeetaProductGroups,
    runKeetaConnectionTest,
    seedKeetaMenu,
    setKeetaOptionRelatedProduct,
    syncKeetaMenu,
    updateKeetaCategory,
    updateKeetaGroup,
    updateKeetaOption,
    updateKeetaProduct,
    uploadKeetaProductPhoto,
} from "./keeta";
import { KeetaApiError } from "../../domains/management/keeta/types";
import type {
    GroupRequest,
    OptionCreateRequest,
    ProductCreateRequest,
    ProductUpdateRequest,
} from "../../domains/management/keeta/types";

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

    it("imports our menu into the catalog with a POST and returns what was added", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ categoriesCreated: 6, productsCreated: 42, warnings: [] }));

        const result = await seedKeetaMenu();

        expect(calledUrl()).toBe(`${BASE}/menu/seed`);
        expect(calledInit().method).toBe("POST");
        expect(result.productsCreated).toBe(42);
    });

    it("copies the web prices into the empty Keeta prices with a POST", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ productsFilled: 42, optionsFilled: 57 }));

        const result = await copyKeetaWebPrices();

        expect(calledUrl()).toBe(`${BASE}/menu/prices/copy-web`);
        expect(calledInit().method).toBe("POST");
        expect(result.optionsFilled).toBe(57);
    });

    it("throws the server's words when the import is refused while another menu operation runs", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Another Keeta menu operation is running" }, 409));

        const error = await caught(seedKeetaMenu());

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message: "Another Keeta menu operation is running", status: 409 });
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

describe("keeta api: catalog editor URLs and methods", () => {
    const CATALOG = `${BASE}/menu/catalog`;
    const productRequest: ProductUpdateRequest = {
        categoryId: 3,
        name: null,
        nameAr: null,
        description: null,
        descriptionAr: null,
        keetaPrice: 4.5,
        isSpecialty: null,
        availableTime: null,
        allergens: ["Milk"],
        enabled: true,
    };

    function sentBody(): unknown {
        return JSON.parse(String(calledInit().body));
    }

    it("lists the categories with a GET", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await fetchKeetaCategories();

        expect(calledUrl()).toBe(`${CATALOG}/categories`);
        expect(calledInit().method).toBe("GET");
    });

    it("creates a category with a POST carrying the request as JSON", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 9 }, 201));

        const created = await createKeetaCategory({ name: "Desserts", nameAr: null, availableTime: null });

        expect(calledUrl()).toBe(`${CATALOG}/categories`);
        expect(calledInit().method).toBe("POST");
        expect(sentBody()).toEqual({ name: "Desserts", nameAr: null, availableTime: null });
        expect(new Headers(calledInit().headers).get("Content-Type")).toBe("application/json");
        expect(created).toEqual({ id: 9 });
    });

    it("renames a category with a PUT to its id", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 9 }));

        await updateKeetaCategory(9, { name: "Sweets", nameAr: null, availableTime: null });

        expect(calledUrl()).toBe(`${CATALOG}/categories/9`);
        expect(calledInit().method).toBe("PUT");
    });

    it("reorders the categories with the whole id list", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await reorderKeetaCategories([2, 1, 3]);

        expect(calledUrl()).toBe(`${CATALOG}/categories/order`);
        expect(calledInit().method).toBe("PUT");
        expect(sentBody()).toEqual({ ids: [2, 1, 3] });
    });

    it("deletes a category and resolves on the empty 204 answer", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

        await expect(deleteKeetaCategory(9)).resolves.toBeUndefined();

        expect(calledUrl()).toBe(`${CATALOG}/categories/9`);
        expect(calledInit().method).toBe("DELETE");
    });

    it("lists the products of one category, or all of them", async () => {
        // A fresh Response per call: a body can be read only once.
        mockAuthFetch.mockImplementation(async () => json([]));

        await fetchKeetaProducts(4);
        await fetchKeetaProducts();

        expect(mockAuthFetch.mock.calls[0][0]).toBe(`${CATALOG}/products?categoryId=4`);
        expect(mockAuthFetch.mock.calls[1][0]).toBe(`${CATALOG}/products`);
    });

    it("reads one product with a GET", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 12 }));

        await fetchKeetaProduct(12);

        expect(calledUrl()).toBe(`${CATALOG}/products/12`);
        expect(calledInit().method).toBe("GET");
    });

    it("creates a product with the menu item id next to the other fields", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 12 }, 201));
        const request: ProductCreateRequest = { ...productRequest, menuItemId: 55 };

        await createKeetaProduct(request);

        expect(calledUrl()).toBe(`${CATALOG}/products`);
        expect(calledInit().method).toBe("POST");
        expect(sentBody()).toEqual(request);
    });

    it("updates a product with a PUT to its id", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 12 }));

        await updateKeetaProduct(12, productRequest);

        expect(calledUrl()).toBe(`${CATALOG}/products/12`);
        expect(calledInit().method).toBe("PUT");
        expect(sentBody()).toEqual(productRequest);
    });

    it("reorders the products of a category with the category id and the whole id list", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await reorderKeetaProducts(4, [8, 7]);

        expect(calledUrl()).toBe(`${CATALOG}/products/order`);
        expect(calledInit().method).toBe("PUT");
        expect(sentBody()).toEqual({ categoryId: 4, ids: [8, 7] });
    });

    it("deletes a product with a DELETE", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

        await deleteKeetaProduct(12);

        expect(calledUrl()).toBe(`${CATALOG}/products/12`);
        expect(calledInit().method).toBe("DELETE");
    });

    it("replaces a product's groups with the ordered id list", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 12 }));

        await replaceKeetaProductGroups(12, [3, 1]);

        expect(calledUrl()).toBe(`${CATALOG}/products/12/groups`);
        expect(calledInit().method).toBe("PUT");
        expect(sentBody()).toEqual({ groupIds: [3, 1] });
    });

    it("reads the groups and the sources with a GET", async () => {
        mockAuthFetch.mockImplementation(async () => json([]));

        await fetchKeetaGroups();
        await fetchKeetaSources();

        expect(mockAuthFetch.mock.calls[0][0]).toBe(`${CATALOG}/groups`);
        expect(mockAuthFetch.mock.calls[1][0]).toBe(`${CATALOG}/sources`);
    });

    it("uploads a photo as multipart form data with the file part and no Content-Type header", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "UPLOADED", productId: 12 }));
        const file = new File(["bytes"], "pizza.jpg", { type: "image/jpeg" });

        await uploadKeetaProductPhoto(12, file);

        expect(calledUrl()).toBe(`${CATALOG}/products/12/photo`);
        expect(calledInit().method).toBe("POST");
        const body = calledInit().body;
        expect(body).toBeInstanceOf(FormData);
        expect((body as FormData).get("file")).toBeInstanceOf(File);
        expect(calledInit().headers).toBeUndefined();
        // A photo goes to Keeta: a repeat of it must never be sent on a transient failure.
        expect(mockAuthFetch.mock.calls[0][2]).toBeUndefined();
    });

    it("names the shop of an upload in the query string", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "UPLOADED", productId: 12 }));

        await uploadKeetaProductPhoto(12, new File(["bytes"], "pizza.png"), 101);

        expect(calledUrl()).toBe(`${CATALOG}/products/12/photo?shopId=101`);
    });

    it("deletes a photo with a DELETE and returns the product", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 12, pictureRemoved: true }));

        const product = await deleteKeetaProductPhoto(12);

        expect(calledUrl()).toBe(`${CATALOG}/products/12/photo`);
        expect(calledInit().method).toBe("DELETE");
        expect(product).toMatchObject({ pictureRemoved: true });
    });
});

describe("keeta api: catalog editor refusals", () => {
    it.each([
        [409, "NO_SHOP"],
        [409, "DISABLED"],
        [404, "SHOP_NOT_FOUND"],
        [502, "KEETA_REJECTED"],
    ])("returns the photo outcome body on %i (%s) instead of throwing", async (status, outcome) => {
        mockAuthFetch.mockResolvedValueOnce(json({ outcome, productId: 12, keetaCode: 107000711, keetaMessage: "no" }, status));

        const result = await uploadKeetaProductPhoto(12, new File(["bytes"], "pizza.jpg"));

        expect(result).toMatchObject({ outcome, keetaCode: 107000711, keetaMessage: "no" });
    });

    it.each([
        [400, "Required part 'file' is not present"],
        [415, "The photo could not be read"],
        [422, "The photo is 300x200; Keeta needs at least 600x450"],
        [404, "Product 12 not found"],
    ])("throws a photo refused before any upload (%i) with the server's message", async (status, message) => {
        mockAuthFetch.mockResolvedValueOnce(json({ message }, status));

        const error = await caught(uploadKeetaProductPhoto(12, new File(["bytes"], "pizza.jpg")));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status, outcome: null });
    });

    it("throws the 409 of a category that still holds products and keeps its message", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            json({ message: "Category 'Pizza' still holds 3 products; move or delete them first" }, 409)
        );

        const error = await caught(deleteKeetaCategory(1));

        expect(error).toMatchObject({
            message: "Category 'Pizza' still holds 3 products; move or delete them first",
            status: 409,
        });
    });

    it("throws the 422 of an invalid product with the server's message", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Keeta price may have at most 3 decimals" }, 422));

        const error = await caught(updateKeetaProduct(12, {
            categoryId: 3,
            name: null,
            nameAr: null,
            description: null,
            descriptionAr: null,
            keetaPrice: 4.1234,
            isSpecialty: null,
            availableTime: null,
            allergens: [],
            enabled: true,
        }));

        expect(error).toMatchObject({ message: "Keeta price may have at most 3 decimals", status: 422 });
    });
});

describe("keeta api: choice groups and options URLs and methods", () => {
    const CATALOG = `${BASE}/menu/catalog`;
    const groupRequest: GroupRequest = { name: "Sauces", nameAr: null, minNumber: 0, maxNumber: 2, repeatable: 1 };

    function sentBody(): unknown {
        return JSON.parse(String(calledInit().body));
    }

    it("reads one group with its options with a GET", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ group: { id: 21 }, options: [] }));

        const detail = await fetchKeetaGroup(21);

        expect(calledUrl()).toBe(`${CATALOG}/groups/21`);
        expect(calledInit().method).toBe("GET");
        expect(detail).toEqual({ group: { id: 21 }, options: [] });
    });

    it("creates a group with a POST carrying the request as JSON", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ group: { id: 30 }, options: [] }, 201));

        await createKeetaGroup(groupRequest);

        expect(calledUrl()).toBe(`${CATALOG}/groups`);
        expect(calledInit().method).toBe("POST");
        expect(sentBody()).toEqual(groupRequest);
        expect(new Headers(calledInit().headers).get("Content-Type")).toBe("application/json");
    });

    it("updates a group with a PUT to its id", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ group: { id: 30 }, options: [] }));

        await updateKeetaGroup(30, groupRequest);

        expect(calledUrl()).toBe(`${CATALOG}/groups/30`);
        expect(calledInit().method).toBe("PUT");
        expect(sentBody()).toEqual(groupRequest);
    });

    it("previews what uses a group with a GET to its usage", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ groupId: 30, products: [], options: [] }));

        await fetchKeetaGroupUsage(30);

        expect(calledUrl()).toBe(`${CATALOG}/groups/30/usage`);
        expect(calledInit().method).toBe("GET");
    });

    it("deletes a group and resolves on the empty 204 answer", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

        await expect(deleteKeetaGroup(30)).resolves.toBeUndefined();

        expect(calledUrl()).toBe(`${CATALOG}/groups/30`);
        expect(calledInit().method).toBe("DELETE");
    });

    it("creates an option in a group with the source next to the names and price", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 90 }, 201));
        const request: OptionCreateRequest = {
            name: null,
            nameAr: null,
            keetaPrice: 0.5,
            source: { kind: "EXTRA", id: 8 },
        };

        await createKeetaOption(30, request);

        expect(calledUrl()).toBe(`${CATALOG}/groups/30/options`);
        expect(calledInit().method).toBe("POST");
        expect(sentBody()).toEqual(request);
    });

    it("reorders the options of a group with the whole id list", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await reorderKeetaOptions(30, [92, 90, 91]);

        expect(calledUrl()).toBe(`${CATALOG}/groups/30/options/order`);
        expect(calledInit().method).toBe("PUT");
        expect(sentBody()).toEqual({ ids: [92, 90, 91] });
    });

    it("updates an option with a PUT to its id", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 90 }));

        await updateKeetaOption(90, { name: "Ranch", nameAr: null, keetaPrice: 0.25 });

        expect(calledUrl()).toBe(`${CATALOG}/options/90`);
        expect(calledInit().method).toBe("PUT");
        expect(sentBody()).toEqual({ name: "Ranch", nameAr: null, keetaPrice: 0.25 });
    });

    it("deletes an option with a DELETE", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

        await deleteKeetaOption(90);

        expect(calledUrl()).toBe(`${CATALOG}/options/90`);
        expect(calledInit().method).toBe("DELETE");
    });

    it.each([
        [{ productId: 12, kind: "SKU" }],
        [{ productId: null, kind: null }],
    ] as const)("sets an option's related product with %j", async request => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 90 }));

        await setKeetaOptionRelatedProduct(90, request);

        expect(calledUrl()).toBe(`${CATALOG}/options/90/related-product`);
        expect(calledInit().method).toBe("PUT");
        expect(sentBody()).toEqual(request);
    });

    it("replaces the groups an option opens with the ordered id list", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ id: 90 }));

        await replaceKeetaOptionGroups(90, [4, 2]);

        expect(calledUrl()).toBe(`${CATALOG}/options/90/groups`);
        expect(calledInit().method).toBe("PUT");
        expect(sentBody()).toEqual({ groupIds: [4, 2] });
    });
});

describe("keeta api: choice group and option refusals", () => {
    it.each([
        [422, "The minimum (5) is more than the 3 options in the group"],
        [409, "Group 'Sauces' keeps 2 options at least; lower the minimum first"],
        [404, "Choice group 30 not found"],
    ])("throws a refusal (%i) with the server's message and no outcome", async (status, message) => {
        mockAuthFetch.mockResolvedValueOnce(json({ message }, status));

        const error = await caught(updateKeetaGroup(30, { name: null, nameAr: null, minNumber: 5, maxNumber: null, repeatable: 0 }));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status, outcome: null });
    });

    it("throws the 409 of an option delete that would leave the group too small", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            json({ message: "Group 'Sauces' needs at least 2 options; lower the minimum first" }, 409)
        );

        const error = await caught(deleteKeetaOption(90));

        expect(error).toMatchObject({ message: "Group 'Sauces' needs at least 2 options; lower the minimum first", status: 409 });
    });

    it("throws the 409 of a related product on an option that opens nested groups", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "The option opens nested groups" }, 409));

        const error = await caught(setKeetaOptionRelatedProduct(90, { productId: 12, kind: "SPU" }));

        expect(error).toMatchObject({ message: "The option opens nested groups", status: 409 });
    });
});
