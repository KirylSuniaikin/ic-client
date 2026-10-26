import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import {
    archiveExtra,
    archiveMenuItem,
    archiveTopping,
    createExtra,
    createIngredient,
    createMenuItem,
    createTopping,
    deleteIngredient,
    fetchExtra,
    fetchExtras,
    fetchIngredients,
    fetchMenuCategories,
    fetchMenuItem,
    fetchMenuItems,
    fetchToppings,
    previewMenuCost,
    reorderExtras,
    reorderMenuItems,
    reorderToppings,
    restoreExtra,
    restoreMenuItem,
    restoreTopping,
    updateExtra,
    updateIngredient,
    updateMenuItem,
    updateTopping,
    uploadMenuPhoto,
} from "./menuAdmin";
import { MENU_ADMIN_ERROR_CODES, MenuAdminApiError, hasErrorCode } from "../../domains/management/menu-editor/types";
import type {
    CostPreviewRequest,
    ExtraGroupRequest,
    IngredientRequest,
    ItemGroupSaveRequest,
    ToppingRequest,
} from "../../domains/management/menu-editor/types";
import {
    makeCostPreview,
    makeExtraGroup,
    makeGroup,
    makeGroupSummary,
    makeIngredient,
    makeMenuPhoto,
    makeTopping,
} from "../../domains/management/menu-editor/menuEditorFixtures.testutil";

// Uses the manual mock at __mocks__/client.ts, like keeta.test.ts and management.test.ts.
jest.mock("./client");

/**
 * Two decisions in menuAdmin.ts are invisible from the component side, which mocks it wholesale:
 *
 *  - a refusal is read ONCE from `{ message, code }` and thrown as a MenuAdminApiError, so a sheet can put
 *    NAME_TAKEN beside the name field and show every other message as it is;
 *  - a body that cannot be read (a proxy's HTML page, a blank message) still says which status failed.
 */

const mockAuthFetch = jest.mocked(authFetch);
const BASE = `${BASE_URL}/admin/menu`;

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

function contentType(): string | null {
    return new Headers(calledInit().headers).get("Content-Type");
}

/** The JSON the call sent; undefined when it sent no body. */
function sentBody(): unknown {
    const body = calledInit().body;
    return body === undefined ? undefined : JSON.parse(String(body));
}

async function caught(promise: Promise<unknown>): Promise<unknown> {
    try {
        await promise;
    } catch (error) {
        return error;
    }
    throw new Error("expected the call to reject");
}

const ITEM_REQUEST: ItemGroupSaveRequest = {
    category: "Sides",
    name: "Cheesy Garlic Baguette",
    nameAr: null,
    description: null,
    descriptionAr: null,
    bestSeller: false,
    photoId: null,
    clearPhoto: false,
    sizes: [{ menuItemId: null, size: null, price: 1.8, keetaPrice: 1.9, recipe: [{ componentId: 7, amount: 120, deletable: false, showToCustomer: true }] }],
    visibleBranchIds: [],
};
const COST_REQUEST: CostPreviewRequest = {
    sizes: [{ key: "S", price: 3.5, keetaPrice: null, lines: [{ componentId: 7, amount: 120 }] }],
};
const INGREDIENT_REQUEST: IngredientRequest = {
    name: "Mozzarella",
    unit: "GRAMS",
    label: null,
    labelAr: null,
    defaultDeletable: false,
    defaultShowToCustomer: true,
    productId: 70,
    manualCost: 4.5,
};
const EXTRA_REQUEST: ExtraGroupRequest = {
    name: "Extra Cheese",
    nameAr: null,
    photoId: null,
    clearPhoto: false,
    sizes: [{ extraId: null, size: "S", price: 0.3, keetaPrice: 0.35, available: false }],
};
const TOPPING_REQUEST: ToppingRequest = {
    name: "Ranch Drizzle",
    nameAr: null,
    price: 0.3,
    keetaPrice: null,
    available: false,
    photoId: null,
    clearPhoto: false,
};

interface Endpoint {
    name: string;
    run: () => Promise<unknown>;
    method: "GET" | "POST" | "PUT" | "DELETE";
    path: string;
    /** The JSON the call must send; absent when it sends no body. */
    body?: unknown;
    answer: unknown;
    status?: number;
}

const GROUP = makeGroup();
const SUMMARY = makeGroupSummary();
const INGREDIENT = makeIngredient();
const EXTRA = makeExtraGroup();
const TOPPING = makeTopping();

const ENDPOINTS: Endpoint[] = [
    { name: "fetchMenuCategories", run: () => fetchMenuCategories(), method: "GET", path: "/categories", answer: [] },
    { name: "fetchMenuItem", run: () => fetchMenuItem(10), method: "GET", path: "/items/10", answer: GROUP },
    { name: "createMenuItem", run: () => createMenuItem(ITEM_REQUEST), method: "POST", path: "/items", body: ITEM_REQUEST, answer: GROUP, status: 201 },
    { name: "updateMenuItem", run: () => updateMenuItem(10, ITEM_REQUEST), method: "PUT", path: "/items/10", body: ITEM_REQUEST, answer: GROUP },
    { name: "archiveMenuItem", run: () => archiveMenuItem(10), method: "POST", path: "/items/10/archive", answer: GROUP },
    { name: "restoreMenuItem", run: () => restoreMenuItem(10), method: "POST", path: "/items/10/restore", answer: GROUP },
    {
        name: "reorderMenuItems",
        run: () => reorderMenuItems({ category: "Pizzas", groupIds: [11, 10] }),
        method: "PUT",
        path: "/items/order",
        body: { category: "Pizzas", groupIds: [11, 10] },
        answer: [SUMMARY],
    },
    { name: "previewMenuCost", run: () => previewMenuCost(COST_REQUEST), method: "POST", path: "/cost-preview", body: COST_REQUEST, answer: makeCostPreview() },
    { name: "fetchIngredients", run: () => fetchIngredients(), method: "GET", path: "/ingredients", answer: [INGREDIENT] },
    { name: "createIngredient", run: () => createIngredient(INGREDIENT_REQUEST), method: "POST", path: "/ingredients", body: INGREDIENT_REQUEST, answer: INGREDIENT },
    { name: "updateIngredient", run: () => updateIngredient(7, INGREDIENT_REQUEST), method: "PUT", path: "/ingredients/7", body: INGREDIENT_REQUEST, answer: INGREDIENT },
    { name: "fetchExtra", run: () => fetchExtra(20), method: "GET", path: "/extras/20", answer: EXTRA },
    { name: "createExtra", run: () => createExtra(EXTRA_REQUEST), method: "POST", path: "/extras", body: EXTRA_REQUEST, answer: EXTRA },
    { name: "updateExtra", run: () => updateExtra(20, EXTRA_REQUEST), method: "PUT", path: "/extras/20", body: EXTRA_REQUEST, answer: EXTRA },
    { name: "archiveExtra", run: () => archiveExtra(20), method: "POST", path: "/extras/20/archive", answer: EXTRA },
    { name: "restoreExtra", run: () => restoreExtra(20), method: "POST", path: "/extras/20/restore", answer: EXTRA },
    { name: "reorderExtras", run: () => reorderExtras([21, 20]), method: "PUT", path: "/extras/order", body: { groupIds: [21, 20] }, answer: [EXTRA] },
    { name: "createTopping", run: () => createTopping(TOPPING_REQUEST), method: "POST", path: "/toppings", body: TOPPING_REQUEST, answer: TOPPING },
    { name: "updateTopping", run: () => updateTopping(30, TOPPING_REQUEST), method: "PUT", path: "/toppings/30", body: TOPPING_REQUEST, answer: TOPPING },
    { name: "archiveTopping", run: () => archiveTopping(30), method: "POST", path: "/toppings/30/archive", answer: TOPPING },
    { name: "restoreTopping", run: () => restoreTopping(30), method: "POST", path: "/toppings/30/restore", answer: TOPPING },
    { name: "reorderToppings", run: () => reorderToppings([31, 30]), method: "PUT", path: "/toppings/order", body: { ids: [31, 30] }, answer: [TOPPING] },
];

describe("menuAdmin api: methods, URLs, headers and bodies", () => {
    it.each(ENDPOINTS)("$name sends $method $path and returns the parsed answer", async endpoint => {
        mockAuthFetch.mockResolvedValueOnce(json(endpoint.answer, endpoint.status));

        const result = await endpoint.run();

        expect(calledUrl()).toBe(`${BASE}${endpoint.path}`);
        expect(calledInit().method).toBe(endpoint.method);
        expect(result).toEqual(endpoint.answer);
        // GETs keep authFetch's default retry and writes get none: both are its defaults, never overridden here.
        expect(mockAuthFetch.mock.calls[0][2]).toBeUndefined();
        expect(sentBody()).toEqual(endpoint.body);
        // A body travels with a JSON Content-Type; a call without one carries no headers at all.
        expect(contentType()).toBe(endpoint.body === undefined ? null : "application/json");
        expect(calledInit().headers === undefined).toBe(endpoint.body === undefined);
    });

    it("reads the items of every category, hiding the archived ones, when no query is given", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([SUMMARY]));

        const items = await fetchMenuItems();

        expect(calledUrl()).toBe(`${BASE}/items?includeArchived=false`);
        expect(calledInit().method).toBe("GET");
        expect(items).toEqual([SUMMARY]);
    });

    it("asks for the archived items too when told to", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await fetchMenuItems({ includeArchived: true });

        expect(calledUrl()).toBe(`${BASE}/items?includeArchived=true`);
    });

    it("encodes the category of an items read", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await fetchMenuItems({ category: "Brick Pizzas", includeArchived: false });

        expect(calledUrl()).toBe(`${BASE}/items?includeArchived=false&category=Brick%20Pizzas`);
    });

    it("encodes every character of a category that could cut the query short", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await fetchMenuItems({ category: "Sides & Sauces=1" });

        expect(calledUrl()).toBe(`${BASE}/items?includeArchived=false&category=Sides%20%26%20Sauces%3D1`);
    });

    it("asks for the archived items of one category", async () => {
        mockAuthFetch.mockResolvedValueOnce(json([]));

        await fetchMenuItems({ category: "Pizzas", includeArchived: true });

        expect(calledUrl()).toBe(`${BASE}/items?includeArchived=true&category=Pizzas`);
        expect(calledInit().method).toBe("GET");
    });

    it.each([
        { name: "extras", run: fetchExtras, path: "extras" },
        { name: "drizzles", run: fetchToppings, path: "toppings" },
    ])("reads the $name without the archived ones by default and with them on request", async ({ run, path }) => {
        mockAuthFetch.mockImplementation(async () => json([]));

        await run();
        await run(true);

        expect(mockAuthFetch.mock.calls[0][0]).toBe(`${BASE}/${path}?includeArchived=false`);
        expect(mockAuthFetch.mock.calls[1][0]).toBe(`${BASE}/${path}?includeArchived=true`);
        expect(mockAuthFetch.mock.calls[1][1].method).toBe("GET");
    });

    it("deletes an ingredient with a DELETE and resolves with nothing on a 204", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

        const result = await deleteIngredient(7);

        expect(calledUrl()).toBe(`${BASE}/ingredients/7`);
        expect(calledInit().method).toBe("DELETE");
        expect(result).toBeUndefined();
    });

    it("uploads a photo as multipart form data with the file part and no Content-Type header", async () => {
        const photo = makeMenuPhoto();
        mockAuthFetch.mockResolvedValueOnce(json(photo));
        const file = new File(["bytes"], "pizza.jpg", { type: "image/jpeg" });

        const result = await uploadMenuPhoto(file);

        expect(calledUrl()).toBe(`${BASE}/photos`);
        expect(calledInit().method).toBe("POST");
        const body = calledInit().body;
        if (!(body instanceof FormData)) throw new Error("the upload body is not form data");
        expect(body.get("file")).toBeInstanceOf(File);
        // The browser writes the multipart boundary itself, so a Content-Type of ours would break the upload.
        expect(calledInit().headers).toBeUndefined();
        expect(result).toEqual(photo);
    });
});

describe("menuAdmin api: refusals", () => {
    it("throws the status, the code and the words of a refusal", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "An item named Margherita already exists", code: "NAME_TAKEN" }, 409));

        const error = await caught(createMenuItem(ITEM_REQUEST));

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({
            name: "MenuAdminApiError",
            status: 409,
            code: "NAME_TAKEN",
            message: "An item named Margherita already exists",
        });
        expect(hasErrorCode(error, "NAME_TAKEN")).toBe(true);
        expect(hasErrorCode(error, "IN_USE")).toBe(false);
    });

    it("throws a refusal that carries no code with code null", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Unknown item" }, 404));

        const error = await caught(fetchMenuItem(99));

        expect(error).toMatchObject({ status: 404, code: null, message: "Unknown item" });
        expect(hasErrorCode(error, "NAME_TAKEN")).toBe(false);
    });

    it("throws a refused delete with the server's words", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Used by 4 recipe lines", code: "IN_USE" }, 409));

        const error = await caught(deleteIngredient(7));

        expect(error).toMatchObject({ status: 409, code: "IN_USE", message: "Used by 4 recipe lines" });
    });

    it("falls back to the status line when the message is blank", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "   ", code: "INVALID" }, 422));

        const error = await caught(updateMenuItem(10, ITEM_REQUEST));

        expect(error).toMatchObject({ status: 422, code: "INVALID", message: "Request failed (HTTP 422)" });
    });

    it("falls back to the status line, and no code, for a body that is not JSON", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("<html>Bad gateway</html>", { status: 502 }));

        const error = await caught(fetchMenuCategories());

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({ status: 502, code: null, message: "Request failed (HTTP 502)" });
    });

    it("ignores a code that is not a string or is blank", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Nope", code: 7 }, 400));
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Nope", code: " " }, 400));

        const numeric = await caught(fetchMenuCategories());
        const blank = await caught(fetchMenuCategories());

        expect(numeric).toMatchObject({ code: null });
        expect(blank).toMatchObject({ code: null });
    });

    it("throws the status line for a refusal with an empty body", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 403 }));

        const error = await caught(archiveMenuItem(10));

        expect(error).toMatchObject({ status: 403, code: null, message: "Request failed (HTTP 403)" });
    });

    it.each([
        { label: "a JSON array", body: ["boom"], code: null },
        { label: "a JSON string", body: "boom", code: null },
        { label: "JSON null", body: null, code: null },
        { label: "a message that is not text", body: { message: 7, code: "INVALID" }, code: "INVALID" },
    ])("falls back to the status line, and keeps only a usable code, for $label", async ({ body, code }) => {
        mockAuthFetch.mockResolvedValueOnce(json(body, 500));

        const error = await caught(fetchMenuCategories());

        expect(error).toMatchObject({ status: 500, code, message: "Request failed (HTTP 500)" });
    });

    it("reads the body of a refusal once, as text, never as JSON", async () => {
        const refusal = json({ message: "Nope", code: "INVALID" }, 422);
        const readText = jest.spyOn(refusal, "text");
        const readJson = jest.spyOn(refusal, "json");
        mockAuthFetch.mockResolvedValueOnce(refusal);

        await caught(createMenuItem(ITEM_REQUEST));

        expect(readText).toHaveBeenCalledTimes(1);
        expect(readJson).not.toHaveBeenCalled();
    });

    it("throws the refusal of a write with the status and code the server gave", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "The list changed", code: "STALE_LIST" }, 409));

        const error = await caught(reorderMenuItems({ category: "Pizzas", groupIds: [10] }));

        expect(error).toMatchObject({ name: "MenuAdminApiError", status: 409, code: "STALE_LIST", message: "The list changed" });
        expect(hasErrorCode(error, "STALE_LIST")).toBe(true);
    });

    it("throws when a success answer cannot be read", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("<html>ok</html>", { status: 200 }));

        const error = await caught(fetchMenuItem(10));

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({ status: 200, code: null, message: "Request failed (HTTP 200)" });
    });

    it("lets a rejection of authFetch reach the caller unchanged", async () => {
        const failure = new TypeError("Failed to fetch");
        mockAuthFetch.mockRejectedValueOnce(failure);

        const error = await caught(fetchIngredients());

        expect(error).toBe(failure);
    });

    it("lets a rejection of authFetch reach the caller unchanged on a delete", async () => {
        const failure = new Error("Unauthorized");
        mockAuthFetch.mockRejectedValueOnce(failure);

        const error = await caught(deleteIngredient(7));

        expect(error).toBe(failure);
    });
});

describe("hasErrorCode", () => {
    it("names the eight codes the contract lists", () => {
        expect([...MENU_ADMIN_ERROR_CODES]).toEqual([
            "NAME_TAKEN",
            "NAME_LOCKED",
            "NOT_ARCHIVABLE",
            "ARCHIVED",
            "IN_USE",
            "STALE_LIST",
            "PHOTO_HOSTING_OFF",
            "INVALID",
        ]);
    });

    it.each(MENU_ADMIN_ERROR_CODES)("is true for a refusal that carries %s, and for no other code", code => {
        const error = new MenuAdminApiError(409, code, "Refused");

        expect(MENU_ADMIN_ERROR_CODES.filter(candidate => hasErrorCode(error, candidate))).toEqual([code]);
    });

    it("is false for a refusal that carries no code", () => {
        const error = new MenuAdminApiError(502, null, "Request failed (HTTP 502)");

        expect(MENU_ADMIN_ERROR_CODES.some(code => hasErrorCode(error, code))).toBe(false);
    });

    it("is false for anything that is not a MenuAdminApiError", () => {
        expect(hasErrorCode(new Error("NAME_TAKEN"), "NAME_TAKEN")).toBe(false);
        expect(hasErrorCode({ code: "NAME_TAKEN" }, "NAME_TAKEN")).toBe(false);
        expect(hasErrorCode(null, "NAME_TAKEN")).toBe(false);
    });

    it("is true only for the code the error carries", () => {
        const error = new MenuAdminApiError(409, "STALE_LIST", "The list changed");

        expect(hasErrorCode(error, "STALE_LIST")).toBe(true);
        expect(hasErrorCode(error, "NAME_TAKEN")).toBe(false);
        expect(error.name).toBe("MenuAdminApiError");
    });
});
