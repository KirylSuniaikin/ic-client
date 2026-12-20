import { jest, describe, it, expect, beforeEach, afterEach, beforeAll } from "@jest/globals";

// Uses the manual mock at __mocks__/client.ts.
// A factoryless jest.mock() has no babel-jest hoisting restrictions.
jest.mock("./client");

import { authFetch, reportIfServerError, reportNetworkError } from "./client";
import {
    createOrder,
    deleteOrder,
    updateAvailability,
    fetchBaseAppInfo,
    fetchPublicBranches,
    getAllActiveOrders,
    getHistory,
    updateOrderStatus,
} from "./public";
import type { IBranch } from "../../domains/management/inventory/types";
import { ItemsUnavailableError, BranchClosedError } from "../../domains/order/types";
import type { CreateOrderRequest, AvailabilityChange } from "../../domains/order/types";
import { CLIENT_PLATFORM_HEADER, CLIENT_PLATFORM_WEB } from "./clientPlatform";

const mockAuthFetch = jest.mocked(authFetch);
// authFetch already reports 5xx/network failures internally (see client.test.ts,
// tested against the real implementation) — these mocks only verify that
// fetchBaseAppInfo's raw `fetch` call site (the one path in public.ts that does NOT
// go through authFetch) is wired to the same shared helpers.
const mockReportIfServerError = jest.mocked(reportIfServerError);
const mockReportNetworkError = jest.mocked(reportNetworkError);

beforeAll(() => {
    Object.defineProperty(window, "location", {
        writable: true,
        configurable: true,
        value: { href: "" },
    });
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

beforeEach(() => {
    mockAuthFetch.mockReset();
    mockReportIfServerError.mockReset();
    mockReportNetworkError.mockReset();
});

afterEach(() => {
    jest.clearAllMocks();
});

// ── createOrder ───────────────────────────────────────────────────────────────

describe("createOrder", () => {
    const order: CreateOrderRequest = {
        tel: null,
        customer_name: null,
        type: "Dine In",
        payment_type: "CASH",
        branchId: "branch-1",
        notes: "",
        items: [],
        amount_paid: 0,
    };

    it("throws ItemsUnavailableError when the server responds with 409", async () => {
        const body = JSON.stringify({ message: "items unavailable", unavailableIds: [1, 2] });
        mockAuthFetch.mockResolvedValueOnce(
            new Response(body, { status: 409, headers: { "Content-Type": "application/json" } })
        );

        await expect(createOrder(order)).rejects.toThrow(ItemsUnavailableError);
    });

    it("includes unavailable item IDs in the ItemsUnavailableError", async () => {
        const body = JSON.stringify({ message: "unavailable", unavailableIds: [3, 5] });
        mockAuthFetch.mockResolvedValueOnce(
            new Response(body, { status: 409, headers: { "Content-Type": "application/json" } })
        );

        let caught: unknown;
        try {
            await createOrder(order);
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeInstanceOf(ItemsUnavailableError);
        expect((caught as ItemsUnavailableError).unavailableIds).toEqual([3, 5]);
    });

    it("throws BranchClosedError when the server responds with 423", async () => {
        const body = JSON.stringify({ message: "We're sorry, this branch is closed right now." });
        mockAuthFetch.mockResolvedValueOnce(
            new Response(body, { status: 423, headers: { "Content-Type": "application/json" } })
        );

        let caught: unknown;
        try {
            await createOrder(order);
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeInstanceOf(BranchClosedError);
        expect((caught as BranchClosedError).message).toBe("We're sorry, this branch is closed right now.");
    });

    it("throws a generic Error on non-ok status other than 409", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ message: "Server error" }), {
                status: 500,
                headers: { "Content-Type": "application/json" },
            })
        );

        await expect(createOrder(order)).rejects.toThrow(Error);
    });

    it("calls authFetch with POST method", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ id: 1 }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            })
        );

        await createOrder(order);

        const [, init] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(init.method).toBe("POST");
    });

    it("calls the create_order endpoint", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ id: 1 }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            })
        );

        await createOrder(order);

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("create_order");
    });

    it("serialises the order as JSON in the request body", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ id: 1 }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            })
        );

        await createOrder(order);

        const [, init] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        const parsed = JSON.parse(init.body as string) as CreateOrderRequest;
        expect(parsed.type).toBe("Dine In");
    });
});

// ── deleteOrder ───────────────────────────────────────────────────────────────

describe("deleteOrder", () => {
    it("calls authFetch with DELETE method", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 200 }));

        await deleteOrder("order-123");

        const [, init] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(init.method).toBe("DELETE");
    });

    it("encodes the orderId in the query string", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 200 }));

        await deleteOrder("order/with/slash");

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain(encodeURIComponent("order/with/slash"));
    });

    it("throws when the server responds with a non-ok status", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 404 }));

        await expect(deleteOrder("missing-order")).rejects.toThrow();
    });
});

// ── updateAvailability ────────────────────────────────────────────────────────

describe("updateAvailability", () => {
    const changes: AvailabilityChange[] = [{ id: 1, available: false }];

    it("calls authFetch with PUT method", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("ok", { status: 200 }));

        await updateAvailability(changes, "branch-1");

        const [, init] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(init.method).toBe("PUT");
    });

    it("includes branchId in the request body", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("ok", { status: 200 }));

        await updateAvailability(changes, "branch-42");

        const [, init] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        const parsed = JSON.parse(init.body as string) as { branchId: string };
        expect(parsed.branchId).toBe("branch-42");
    });

    it("includes doughInventory when provided", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("ok", { status: 200 }));

        await updateAvailability(changes, "branch-1", { S: 5, M: 3, L: 2, Brick: 1 });

        const [, init] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        const parsed = JSON.parse(init.body as string) as { doughInventory: unknown };
        expect(parsed.doughInventory).toEqual({ S: 5, M: 3, L: 2, Brick: 1 });
    });

    it("sends doughInventory as null when omitted", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("ok", { status: 200 }));

        await updateAvailability(changes, "branch-1");

        const [, init] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        const parsed = JSON.parse(init.body as string) as { doughInventory: unknown };
        expect(parsed.doughInventory).toBeNull();
    });

    it("throws when the server responds with a non-ok status", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 500 }));

        await expect(updateAvailability(changes, "branch-1")).rejects.toThrow();
    });
});

// ── fetchBaseAppInfo ──────────────────────────────────────────────────────────

describe("fetchBaseAppInfo", () => {
    // fetchBaseAppInfo uses raw fetch (not authFetch) because it is a public endpoint.
    let mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    let savedFetch: typeof globalThis.fetch;
    const realRandom = Math.random;

    beforeEach(() => {
        savedFetch = global.fetch;
        mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
        // Cast: jest.Mock carries extra mock methods beyond the fetch call signature;
        // structurally compatible at the call site.
        global.fetch = mockFetch as typeof fetch;
        // Zero jitter: retries sleep 0 ms, so retry paths run on real timers without waiting.
        Math.random = () => 0;
    });

    afterEach(() => {
        global.fetch = savedFetch;
        Math.random = realRandom;
        localStorage.clear();
    });

    it("throws when the server responds with a non-ok status", async () => {
        mockFetch.mockResolvedValueOnce(new Response(null, { status: 500 }));

        await expect(fetchBaseAppInfo(null, "branch-1")).rejects.toThrow("Ошибка: 500");

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockReportNetworkError).not.toHaveBeenCalled();
    });

    it("calls GET on the get_base_app_info endpoint", async () => {
        mockFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 })
        );

        await fetchBaseAppInfo(null, "branch-xyz");

        const [url] = mockFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("get_base_app_info");
    });

    it("appends userId to the query string when provided", async () => {
        mockFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 })
        );

        await fetchBaseAppInfo("user-42", "branch-xyz");

        const [url] = mockFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("userId=user-42");
    });

    it("does not include userId in the query string when not provided", async () => {
        mockFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 })
        );

        await fetchBaseAppInfo(null, "branch-xyz");

        const [url] = mockFetch.mock.calls[0] as [string, RequestInit];
        expect(url).not.toContain("userId=");
    });

    it("includes the provided branchId in the query string", async () => {
        mockFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 })
        );

        await fetchBaseAppInfo(null, "branch-xyz");

        const [url] = mockFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("branchId=branch-xyz");
    });

    it("falls back to the default branch when branchId is empty", async () => {
        mockFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 })
        );

        await fetchBaseAppInfo(null, "");

        const [url] = mockFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("branchId=2e8c35f7-d75e-4442-b496-cbb929842c10");
    });

    // ── failed-API-call reporting (ST6) ───────────────────────────────────────

    it("wires a 500 response into reportIfServerError", async () => {
        mockFetch.mockResolvedValueOnce(new Response(null, { status: 500 }));

        await expect(fetchBaseAppInfo(null, "branch-1")).rejects.toThrow();

        expect(mockReportIfServerError).toHaveBeenCalledTimes(1);
        const [response, url, method] = mockReportIfServerError.mock.calls[0] as [Response, string, string];
        expect(response.status).toBe(500);
        expect(url).toContain("get_base_app_info");
        expect(method).toBe("GET");
    });

    it("still delegates a 200 response to reportIfServerError (the helper itself decides whether to report)", async () => {
        mockFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 })
        );

        await fetchBaseAppInfo(null, "branch-1");

        expect(mockReportIfServerError).toHaveBeenCalledTimes(1);
        expect(mockReportIfServerError.mock.calls[0][0].status).toBe(200);
    });

    // Retries: covers a transient mobile-network blip or a cold-started backend on the very
    // first request of a session (shared fetchWithRetryPolicy, jitter pinned to 0 above).

    it("retries three times, then wires the final rejection into reportNetworkError and re-throws it", async () => {
        const networkError = new Error("offline");
        mockFetch.mockRejectedValue(networkError);

        await expect(fetchBaseAppInfo(null, "branch-1")).rejects.toBe(networkError);

        // Original attempt + 3 retries.
        expect(mockFetch).toHaveBeenCalledTimes(4);
        expect(mockReportNetworkError).toHaveBeenCalledTimes(1);
        const [error, url, method] = mockReportNetworkError.mock.calls[0] as [unknown, string, string];
        expect(error).toBe(networkError);
        expect(url).toContain("get_base_app_info");
        expect(method).toBe("GET");
    }, 10000);

    it("succeeds on a retry after one transient failure, without reporting a network error", async () => {
        mockFetch
            .mockRejectedValueOnce(new Error("Load failed"))
            .mockResolvedValueOnce(new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 }));

        const result = await fetchBaseAppInfo(null, "branch-1");

        expect(result).toEqual({ menu: [], workingHours: null });
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(mockReportNetworkError).not.toHaveBeenCalled();
    }, 10000);

    it.each([502, 503, 504])("retries a %d response up to 3 times, then throws and reports 5xx once", async (status) => {
        mockFetch.mockImplementation(() => Promise.resolve(new Response(null, { status })));

        await expect(fetchBaseAppInfo(null, "branch-1")).rejects.toThrow();

        expect(mockFetch).toHaveBeenCalledTimes(4);
        expect(mockReportIfServerError).toHaveBeenCalledTimes(1);
        expect(mockReportNetworkError).not.toHaveBeenCalled();
    });

    it("does not retry a 404 response", async () => {
        mockFetch.mockResolvedValueOnce(new Response(null, { status: 404 }));

        await expect(fetchBaseAppInfo(null, "branch-1")).rejects.toThrow();

        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("succeeds after a transient 503", async () => {
        mockFetch
            .mockResolvedValueOnce(new Response(null, { status: 503 }))
            .mockResolvedValueOnce(new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 }));

        await fetchBaseAppInfo(null, "branch-1");

        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("sends no Authorization header", async () => {
        localStorage.setItem("jwt_token", "should-not-be-sent");
        mockFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 })
        );

        await fetchBaseAppInfo(null, "branch-xyz");

        const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
        expect(new Headers(init?.headers).has("Authorization")).toBe(false);
    });

    it("never redirects or clears the token on a 401", async () => {
        localStorage.setItem("jwt_token", "keep-me");
        window.location.href = "";
        mockFetch.mockResolvedValueOnce(new Response(null, { status: 401 }));

        await expect(fetchBaseAppInfo(null, "branch-xyz")).rejects.toThrow("Ошибка: 401");

        expect(window.location.href).toBe("");
        expect(localStorage.getItem("jwt_token")).toBe("keep-me");
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("sends X-Client-Platform: web", async () => {
        mockFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ menu: [], workingHours: null }), { status: 200 })
        );

        await fetchBaseAppInfo(null, "branch-xyz");

        const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
        const headers = new Headers(init?.headers);
        expect(headers.get(CLIENT_PLATFORM_HEADER)).toBe(CLIENT_PLATFORM_WEB);
    });

    // ── menu photos: only our own uploads may beat the bundled images ─────────────

    type MenuItemFixture = Awaited<ReturnType<typeof fetchBaseAppInfo>>["menu"][number];

    function menuItem(name: string, photo: string): MenuItemFixture {
        return {
            id: 1, name, category: "Pizzas", available: true, is_best_seller: false,
            photo, price: 3.5, size: "M", description: "",
        };
    }

    async function fetchBaseInfoWith(body: Record<string, unknown>): Promise<Awaited<ReturnType<typeof fetchBaseAppInfo>>> {
        mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }));

        return fetchBaseAppInfo(null, "branch-1");
    }

    async function fetchMenuPhotos(name: string, photo: string): Promise<string[]> {
        const result = await fetchBaseInfoWith({ menu: [menuItem(name, photo)], workingHours: null });

        return result.menu.map((item) => item.photo);
    }

    it("keeps our own uploaded photo over the bundled image", async () => {
        const ownPhoto = "https://api.ic-pizza.com/api/public/menu-photos/42.webp";

        expect(await fetchMenuPhotos("Margherita", ownPhoto)).toEqual([ownPhoto]);
    });

    it("replaces a legacy postimg link with the bundled image", async () => {
        const photos = await fetchMenuPhotos("Margherita", "https://i.postimg.cc/abc123/legacy.jpg");

        expect(photos).toEqual(["/menuImages/Margherita-Pizza.webp"]);
    });

    it("keeps a postimg link on an item the bundled map does not know", async () => {
        const legacyLink = "https://i.postimg.cc/abc123/legacy.jpg";

        expect(await fetchMenuPhotos("Chef's Special Pizza", legacyLink)).toEqual([legacyLink]);
    });

    it("maps every item of the menu on its own name and photo", async () => {
        const ownPhoto = "https://api.ic-pizza.com/api/public/menu-photos/42.webp";
        const legacyLink = "https://i.postimg.cc/abc123/legacy.jpg";
        const result = await fetchBaseInfoWith({
            menu: [
                menuItem("Margherita", ownPhoto),
                menuItem("Pepperoni", legacyLink),
                menuItem("Chef's Special Pizza", legacyLink),
                menuItem("Chef's Other Pizza", ownPhoto),
            ],
            workingHours: null,
        });

        expect(result.menu.map((item) => item.photo)).toEqual([
            ownPhoto,
            "/menuImages/Pepperoni-Pizza.webp",
            legacyLink,
            ownPhoto,
        ]);
    });

    it("takes the bundled image for an empty photo only when the map knows the name", async () => {
        const result = await fetchBaseInfoWith({
            menu: [menuItem("Margherita", ""), menuItem("Chef's Special Pizza", "")],
            workingHours: null,
        });

        expect(result.menu.map((item) => item.photo)).toEqual(["/menuImages/Margherita-Pizza.webp", ""]);
    });

    // Extras and drizzles are not mapped at all. The rows with a legacy link carry names the bundled
    // map knows, so their photo would change if these lists ever went through the map.
    it("leaves the photos of extras and drizzles untouched", async () => {
        const legacyLink = "https://i.postimg.cc/abc123/legacy.jpg";
        const ownPhoto = "https://api.ic-pizza.com/api/public/menu-photos/44.webp";
        const extraIngr = [
            { id: 1, name: "Pepperoni", size: "M", price: 0.5, photo: legacyLink },
            { id: 2, name: "Mushrooms", size: "M", price: 0.5, photo: ownPhoto },
        ];
        const toppings = [
            { id: 3, name: "Ranch Sauce", price: 0.3, photo: legacyLink },
            { id: 4, name: "Chili Oil", price: 0.3, photo: ownPhoto },
        ];

        const result = await fetchBaseInfoWith({ menu: [], extraIngr, toppings, workingHours: null });

        expect(result.extraIngr).toEqual(extraIngr);
        expect(result.toppings).toEqual(toppings);
    });
});

// ── fetchPublicBranches ───────────────────────────────────────────────────────

describe("fetchPublicBranches", () => {
    // fetchPublicBranches uses raw fetch (not authFetch) — the customer branch picker is an
    // anonymous, unauthenticated screen and must never be gated by authFetch's 401 redirect.
    let mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    let savedFetch: typeof globalThis.fetch;

    const branches: IBranch[] = [
        {
            id: "branch-1",
            externalId: "ext-1",
            branchNo: 1,
            branchName: "Seef",
            locale: "en",
            latitude: 26.2285,
            longitude: 50.586,
        },
        {
            id: "branch-2",
            externalId: "ext-2",
            branchNo: 2,
            branchName: "Karlin",
            locale: "en",
            latitude: null,
            longitude: null,
        },
    ];

    beforeEach(() => {
        savedFetch = global.fetch;
        mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
        // Cast: jest.Mock carries extra mock methods beyond the fetch call signature;
        // structurally compatible at the call site.
        global.fetch = mockFetch as typeof fetch;
    });

    afterEach(() => {
        global.fetch = savedFetch;
    });

    it("throws when the server responds with a non-ok status", async () => {
        mockFetch.mockResolvedValueOnce(new Response(null, { status: 503 }));

        await expect(fetchPublicBranches()).rejects.toThrow();
    });

    it("calls GET on the branch/fetch_branches endpoint without authFetch", async () => {
        mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(branches), { status: 200 }));

        await fetchPublicBranches();

        expect(mockAuthFetch).not.toHaveBeenCalled();
        const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("branch/fetch_branches");
        expect(init.method).toBe("GET");
    });

    // The backend leaves switched-off branches (the Saar test branch) out unless asked; the
    // storefront must never ask.
    it("does not ask for inactive branches", async () => {
        mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(branches), { status: 200 }));

        await fetchPublicBranches();

        const [url] = mockFetch.mock.calls[0] as [string, RequestInit];
        expect(url).not.toContain("includeInactive");
    });

    it("returns the parsed array of branches, including nullable coordinates", async () => {
        mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(branches), { status: 200 }));

        const result = await fetchPublicBranches();

        expect(result).toEqual(branches);
    });

    it("throws when the response is HTML instead of JSON", async () => {
        mockFetch.mockResolvedValueOnce(new Response("<!DOCTYPE html><html></html>", { status: 200 }));

        await expect(fetchPublicBranches()).rejects.toThrow();
    });

    it("wires a fetch rejection into reportNetworkError and re-throws it", async () => {
        const networkError = new Error("offline");
        mockFetch.mockRejectedValueOnce(networkError);

        await expect(fetchPublicBranches()).rejects.toBe(networkError);

        expect(mockReportNetworkError).toHaveBeenCalledTimes(1);
    });

    it("sends X-Client-Platform: web", async () => {
        mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(branches), { status: 200 }));

        await fetchPublicBranches();

        const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
        const headers = new Headers(init?.headers);
        expect(headers.get(CLIENT_PLATFORM_HEADER)).toBe(CLIENT_PLATFORM_WEB);
    });
});

// ── getAllActiveOrders ────────────────────────────────────────────────────────

describe("getAllActiveOrders", () => {
    it("throws when the server responds with a non-ok status", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 500 }));

        await expect(getAllActiveOrders("branch-1")).rejects.toThrow();
    });

    it("includes branchId in the request URL", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify([]), { status: 200 })
        );

        await getAllActiveOrders("branch-abc");

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("branch-abc");
    });

    it("calls the get_all_active_orders endpoint", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify([]), { status: 200 })
        );

        await getAllActiveOrders("branch-1");

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("get_all_active_orders");
    });
});

// ── getHistory ────────────────────────────────────────────────────────────────

describe("getHistory", () => {
    it("throws when the server responds with a non-ok status", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 500 }));

        await expect(getHistory({ branchId: "branch-1", page: 0 })).rejects.toThrow();
    });

    it("includes branchId, page, and size in the request URL", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: false }), { status: 200 })
        );

        await getHistory({ branchId: "branch-xyz", page: 1, size: 20 });

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("get_history");
        expect(url).toContain("branchId=branch-xyz");
        expect(url).toContain("page=1");
        expect(url).toContain("size=20");
    });

    it("omits size from the URL when not provided", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: false }), { status: 200 })
        );

        await getHistory({ branchId: "branch-xyz", page: 0 });

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).not.toContain("size=");
    });

    it("includes the orderId query param when filtering by orderId", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: false }), { status: 200 })
        );

        await getHistory({ branchId: "branch-1", page: 0, filter: { type: "orderId", value: 12345678 } });

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("orderId=12345678");
        expect(url).not.toContain("externalId=");
        expect(url).not.toContain("customerName=");
    });

    it("includes the externalId query param when filtering by externalId", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: false }), { status: 200 })
        );

        // 2^53 + 1: the first whole number a JavaScript number cannot hold, so only a string keeps it exact.
        await getHistory({ branchId: "branch-1", page: 0, filter: { type: "externalId", value: "9007199254740993" } });

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(new URLSearchParams(url.split("?")[1]).get("externalId")).toBe("9007199254740993");
        expect(url).not.toContain("orderId=");
        expect(url).not.toContain("customerName=");
    });

    it("includes the customerName query param when filtering by customerName", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: false }), { status: 200 })
        );

        await getHistory({ branchId: "branch-1", page: 0, filter: { type: "customerName", value: "John" } });

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("customerName=John");
        expect(url).not.toContain("orderId=");
        expect(url).not.toContain("externalId=");
    });

    it("omits the filter query param entirely when filter type is none", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: false }), { status: 200 })
        );

        await getHistory({ branchId: "branch-1", page: 0, filter: { type: "none" } });

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).not.toContain("orderId=");
        expect(url).not.toContain("externalId=");
        expect(url).not.toContain("customerName=");
    });

    it("sends a date range as the stats endpoint's start_date and finish_date", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: false }), { status: 200 })
        );

        await getHistory({ branchId: "branch-1", page: 0, dateRange: { startDate: "2026-10-15", finishDate: "2026-10-19" } });

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("start_date=2026-10-15");
        expect(url).toContain("finish_date=2026-10-19");
    });

    it("sends the date range alongside the search filter", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: false }), { status: 200 })
        );

        await getHistory({
            branchId: "branch-1",
            page: 2,
            filter: { type: "customerName", value: "John" },
            dateRange: { startDate: "2026-10-15", finishDate: "2026-10-15" },
        });

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).toContain("page=2");
        expect(url).toContain("customerName=John");
        expect(url).toContain("start_date=2026-10-15");
        expect(url).toContain("finish_date=2026-10-15");
    });

    it("omits start_date and finish_date when no date range is given", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: false }), { status: 200 })
        );

        await getHistory({ branchId: "branch-1", page: 0, dateRange: null });

        const [url] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(url).not.toContain("start_date=");
        expect(url).not.toContain("finish_date=");
    });

    it("returns the parsed orders and hasMore from the response body", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ orders: [], hasMore: true }), { status: 200 })
        );

        const result = await getHistory({ branchId: "branch-1", page: 0 });

        expect(result).toEqual({ orders: [], hasMore: true });
    });
});

// ── updateOrderStatus ─────────────────────────────────────────────────────────

describe("updateOrderStatus", () => {
    it("calls authFetch with POST method", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 200 }));

        await updateOrderStatus({ orderId: "1", jahezOrderId: null, orderStatus: "Ready", reason: null });

        const [, init] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        expect(init.method).toBe("POST");
    });

    it("serialises orderStatus in the request body", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 200 }));

        await updateOrderStatus({ orderId: "1", jahezOrderId: null, orderStatus: "Ready", reason: null });

        const [, init] = mockAuthFetch.mock.calls[0] as [string, RequestInit];
        const parsed = JSON.parse(init.body as string) as { orderStatus: string };
        expect(parsed.orderStatus).toBe("Ready");
    });

    it("resolves without throwing when the server responds with 200", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 200 }));

        await expect(
            updateOrderStatus({ orderId: "1", jahezOrderId: null, orderStatus: "Ready", reason: null })
        ).resolves.not.toThrow();
    });

    it("opts into authFetch's retry on a transient network blip", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 200 }));

        await updateOrderStatus({ orderId: "1", jahezOrderId: null, orderStatus: "Ready", reason: null });

        const [, , options] = mockAuthFetch.mock.calls[0] as [string, RequestInit, { retryDelaysMs?: number[] } | undefined];
        expect(options?.retryDelaysMs).toBeDefined();
        expect(options?.retryDelaysMs?.length).toBeGreaterThan(0);
    });
});
