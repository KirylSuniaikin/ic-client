import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import {
    archiveExtra,
    archiveMenuItem,
    archiveTopping,
    createExtra,
    createIngredient,
    createMenuCategory,
    createMenuItem,
    createTopping,
    deleteIngredient,
    deleteMenuCategory,
    dryRunKeeta,
    fetchKeetaLiveMenu,
    fetchAggregators,
    fetchExtra,
    fetchExtras,
    fetchIngredients,
    fetchMenuCategories,
    fetchMenuItem,
    fetchMenuItems,
    fetchToppings,
    previewMenuCost,
    pushKeeta,
    renameMenuCategory,
    reorderExtras,
    reorderMenuCategories,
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
    uploadRecipePhoto,
} from "./menuAdmin";
import { MENU_ADMIN_ERROR_CODES, MenuAdminApiError, hasErrorCode } from "../../domains/management/menu-editor/types";
import type {
    CategoryCreateRequest,
    CategoryRenameRequest,
    CostPreviewRequest,
    ExtraGroupRequest,
    IngredientRequest,
    ItemGroupSaveRequest,
    ToppingRequest,
} from "../../domains/management/menu-editor/types";
import {
    BUILT_IN_CATEGORIES,
    makeAggregators,
    makeCategory,
    makeCostPreview,
    makeExtraGroup,
    makeGroup,
    makeGroupSummary,
    makeIngredient,
    makeLiveMenu,
    makeMenuPhoto,
    makeTopping,
} from "../../domains/management/menu-editor/menuEditorFixtures.testutil";
import { makeIssue, makeSyncReport } from "../../domains/management/keeta/keetaFixtures.testutil";
import type { KeetaSyncOutcome, KeetaSyncReportTO } from "../../domains/management/keeta/types";

// Uses the manual mock at __mocks__/client.ts, like keeta.test.ts and management.test.ts.
jest.mock("./client");

/**
 * Three decisions in menuAdmin.ts are invisible from the component side, which mocks it wholesale:
 *
 *  - a refusal is read ONCE from `{ message, code }` and thrown as a MenuAdminApiError, so a sheet can put
 *    NAME_TAKEN beside the name field and show every other message as it is;
 *  - a body that cannot be read (a proxy's HTML page, a blank message) still says which status failed;
 *  - the Keeta sync calls (dry run, push) return a body that carries an `outcome` whatever its status, because
 *    the outcome IS the answer ("shop not linked", "Keeta refused the menu"); only a refusal without one is
 *    thrown, and it keeps its `code`.
 */

const mockAuthFetch = jest.mocked(authFetch);
const BASE = `${BASE_URL}/admin/menu`;
const RECIPES_BASE = `${BASE_URL}/recipes`;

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
    isNew: false,
    photoId: null,
    clearPhoto: false,
    sizes: [{ menuItemId: null, size: null, price: 1.8, keetaPrice: 1.9, recipe: [{ componentId: 7, amount: 120, deletable: false, showToCustomer: true }] }],
    visibleBranchIds: [],
    onKeeta: true,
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
    /** The admin menu's base unless the call is shared with the recipe editor. */
    base?: string;
    /** The JSON the call must send; absent when it sends no body. */
    body?: unknown;
    answer: unknown;
    status?: number;
}

const CATEGORY_REQUEST: CategoryCreateRequest = { name: "Wraps", nameAr: "لفائف", sizes: "SML", removableShown: true };
const RENAME_REQUEST: CategoryRenameRequest = { name: "Rolls", nameAr: "لفائف" };
const CATEGORY = makeCategory();

const GROUP = makeGroup();
const SUMMARY = makeGroupSummary();
const INGREDIENT = makeIngredient();
const EXTRA = makeExtraGroup();
const TOPPING = makeTopping();

const ENDPOINTS: Endpoint[] = [
    { name: "fetchMenuCategories", run: () => fetchMenuCategories(), method: "GET", path: "/categories", answer: [] },
    { name: "createMenuCategory", run: () => createMenuCategory(CATEGORY_REQUEST), method: "POST", path: "/categories", body: CATEGORY_REQUEST, answer: CATEGORY, status: 201 },
    { name: "renameMenuCategory", run: () => renameMenuCategory(9, RENAME_REQUEST), method: "PUT", path: "/categories/9", body: RENAME_REQUEST, answer: { ...CATEGORY, category: "Rolls" } },
    {
        name: "reorderMenuCategories",
        run: () => reorderMenuCategories([9, 1]),
        method: "PUT",
        path: "/categories/order",
        body: { ids: [9, 1] },
        answer: [CATEGORY, BUILT_IN_CATEGORIES[0]],
    },
    // A 204 carries no body: the call resolves with nothing.
    { name: "deleteMenuCategory", run: () => deleteMenuCategory(9), method: "DELETE", path: "/categories/9", answer: undefined, status: 204 },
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
    { name: "previewMenuCost", run: () => previewMenuCost(COST_REQUEST), method: "POST", base: RECIPES_BASE, path: "/cost-preview",body: COST_REQUEST, answer: makeCostPreview() },
    { name: "fetchIngredients", run: () => fetchIngredients(), method: "GET", base: RECIPES_BASE, path: "/ingredients", answer: [INGREDIENT] },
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
    { name: "fetchAggregators", run: () => fetchAggregators(), method: "GET", path: "/aggregators", answer: makeAggregators() },
    { name: "dryRunKeeta", run: () => dryRunKeeta({ shopId: 101 }), method: "POST", path: "/aggregators/keeta/dry-run?shopId=101", answer: makeSyncReport() },
    { name: "pushKeeta", run: () => pushKeeta(101), method: "POST", path: "/aggregators/keeta/push?shopId=101", answer: makeSyncReport({ outcome: "SUBMITTED", taskId: 777 }) },
    { name: "fetchKeetaLiveMenu", run: () => fetchKeetaLiveMenu(101), method: "GET", path: "/aggregators/keeta/live-menu?shopId=101", answer: makeLiveMenu() },
];

describe("menuAdmin api: methods, URLs, headers and bodies", () => {
    it.each(ENDPOINTS)("$name sends $method $path and returns the parsed answer", async endpoint => {
        mockAuthFetch.mockResolvedValueOnce(json(endpoint.answer, endpoint.status));

        const result = await endpoint.run();

        expect(calledUrl()).toBe(`${endpoint.base ?? BASE}${endpoint.path}`);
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

        const result = await uploadMenuPhoto(file, false);

        expect(calledUrl()).toBe(`${BASE}/photos`);
        expect(calledInit().method).toBe("POST");
        const body = calledInit().body;
        if (!(body instanceof FormData)) throw new Error("the upload body is not form data");
        expect(body.get("file")).toBeInstanceOf(File);
        // The browser writes the multipart boundary itself, so a Content-Type of ours would break the upload.
        expect(calledInit().headers).toBeUndefined();
        expect(result).toEqual(photo);
    });

    it("asks for the background to be kept", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeMenuPhoto()));

        await uploadMenuPhoto(new File(["bytes"], "pizza.jpg", { type: "image/jpeg" }), true);

        expect(calledUrl()).toBe(`${BASE}/photos?keepBackground=true`);
    });

    it("uploads a manager's photo to the recipes path", async () => {
        const photo = makeMenuPhoto();
        mockAuthFetch.mockResolvedValueOnce(json(photo));

        const result = await uploadRecipePhoto(new File(["bytes"], "pizza.jpg", { type: "image/jpeg" }), false);

        expect(calledUrl()).toBe(`${BASE_URL}/recipes/photos`);
        expect(calledInit().method).toBe("POST");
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

describe("menuAdmin api: categories", () => {
    it("sends the create body exactly as the contract words it", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(CATEGORY, 201));

        await createMenuCategory(CATEGORY_REQUEST);

        expect(sentBody()).toEqual({ name: "Wraps", nameAr: "لفائف", sizes: "SML", removableShown: true });
    });

    it.each([
        {
            label: "a delete while items remain",
            run: () => deleteMenuCategory(9),
            status: 409,
            code: "IN_USE",
            message: "'Wraps' still has 2 item(s). Archive them before deleting the category.",
        },
        { label: "a delete of a built-in", run: () => deleteMenuCategory(1), status: 409, code: "BUILT_IN", message: "'Ramadan' is a built-in category and cannot be deleted" },
        { label: "a rename of a built-in", run: () => renameMenuCategory(1, RENAME_REQUEST), status: 409, code: "BUILT_IN", message: "'Ramadan' is a built-in category and cannot be renamed" },
        { label: "a taken name", run: () => createMenuCategory(CATEGORY_REQUEST), status: 409, code: "NAME_TAKEN", message: "Another category is already called 'Wraps'" },
        { label: "a reorder of a list out of date", run: () => reorderMenuCategories([9, 1]), status: 409, code: "STALE_LIST", message: "The list is out of date; reload and try again" },
        {
            label: "a reserved name",
            run: () => createMenuCategory({ ...CATEGORY_REQUEST, name: "Best Sellers" }),
            status: 422,
            code: "INVALID",
            message: "'Best Sellers' is reserved for the website's best-seller section",
        },
    ])("throws $label with its status, code and the server's words", async ({ run, status, code, message }) => {
        mockAuthFetch.mockResolvedValueOnce(json({ message, code }, status));

        const error = await caught(run());

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({ name: "MenuAdminApiError", status, code, message });
    });

    it("throws an unknown category's 404, which carries no code, with the server's words", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "The category 9 was not found" }, 404));

        const error = await caught(deleteMenuCategory(9));

        expect(error).toMatchObject({ status: 404, code: null, message: "The category 9 was not found" });
    });
});

describe("menuAdmin api: what a dry run is aimed at", () => {
    it("aims a dry run at a branch, encoded, when it is given a branch and no shop", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeSyncReport()));

        await dryRunKeeta({ branchId: "a b/1" });

        expect(calledUrl()).toBe(`${BASE}/aggregators/keeta/dry-run?branchId=a%20b%2F1`);
        expect(calledInit().method).toBe("POST");
        expect(calledInit().body).toBeUndefined();
        expect(calledInit().headers).toBeUndefined();
        expect(mockAuthFetch.mock.calls[0][2]).toBeUndefined();
    });

    it("encodes every character of a branch id that could add a parameter to the query", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeSyncReport()));

        await dryRunKeeta({ branchId: "b1&shopId=7#x" });

        expect(calledUrl()).toBe(`${BASE}/aggregators/keeta/dry-run?branchId=b1%26shopId%3D7%23x`);
    });

    it("aims a dry run at a shop by its id alone", async () => {
        mockAuthFetch.mockResolvedValueOnce(json(makeSyncReport()));

        await dryRunKeeta({ shopId: 202 });

        expect(calledUrl()).toBe(`${BASE}/aggregators/keeta/dry-run?shopId=202`);
    });
});

interface SyncCall {
    name: string;
    run: () => Promise<unknown>;
}

const SYNC_CALLS: SyncCall[] = [
    { name: "dryRunKeeta", run: () => dryRunKeeta({ shopId: 101 }) },
    { name: "pushKeeta", run: () => pushKeeta(101) },
    { name: "fetchKeetaLiveMenu", run: () => fetchKeetaLiveMenu(101) },
];

interface OutcomeRefusal {
    status: number;
    outcome: KeetaSyncOutcome;
}

// Statuses as KeetaMenuAdminController.statusFor gives them: every one of these bodies is an answer.
const OUTCOME_REFUSALS: OutcomeRefusal[] = [
    { status: 404, outcome: "SHOP_NOT_FOUND" },
    { status: 404, outcome: "BRANCH_NOT_FOUND" },
    { status: 409, outcome: "SHOP_REMOVED" },
    { status: 409, outcome: "SHOP_NOT_MAPPED" },
    { status: 409, outcome: "DISABLED" },
    { status: 409, outcome: "NO_ACTIVE_TOKEN" },
    { status: 409, outcome: "BUSY" },
    { status: 422, outcome: "INVALID" },
    { status: 502, outcome: "KEETA_REJECTED" },
    { status: 502, outcome: "KEETA_UNREACHABLE" },
];

function refusalBody(outcome: KeetaSyncOutcome): KeetaSyncReportTO {
    const quotesKeeta = outcome === "KEETA_REJECTED" || outcome === "KEETA_UNREACHABLE";
    return makeSyncReport({
        outcome,
        valid: false,
        counts: null,
        errors: quotesKeeta ? [makeIssue({ code: "KEETA_REJECTED", openItemCode: null, message: "Keeta refused the menu (code 40012): Price is invalid" })] : [],
    });
}

describe.each(SYNC_CALLS)("menuAdmin api: $name answers", ({ run }) => {
    it.each(OUTCOME_REFUSALS)("returns the body of a $status $outcome refusal instead of throwing it", async ({ status, outcome }) => {
        const body = refusalBody(outcome);
        mockAuthFetch.mockResolvedValueOnce(json(body, status));

        await expect(run()).resolves.toEqual(body);
    });

    it.each([400, 500, 503])("returns a body that carries an outcome whatever the status: here %i", async status => {
        const body = refusalBody("BUSY");
        mockAuthFetch.mockResolvedValueOnce(json(body, status));

        await expect(run()).resolves.toEqual(body);
    });

    it("returns an outcome the web does not know as it came, for the screen to say so", async () => {
        const body = { ...refusalBody("BUSY"), outcome: "SOMETHING_NEW" };
        mockAuthFetch.mockResolvedValueOnce(json(body, 409));

        await expect(run()).resolves.toEqual(body);
    });

    it("passes Keeta's own words through untouched when Keeta refused", async () => {
        const body = refusalBody("KEETA_REJECTED");
        mockAuthFetch.mockResolvedValueOnce(json(body, 502));

        const answer = await run();

        expect(answer).toMatchObject({
            outcome: "KEETA_REJECTED",
            errors: [{ code: "KEETA_REJECTED", message: "Keeta refused the menu (code 40012): Price is invalid" }],
        });
    });

    it.each([
        { label: "a 400 with only a message", status: 400, body: { message: "Give a shopId or a branchId, not both" }, code: null, message: "Give a shopId or a branchId, not both" },
        { label: "a 422 with a message and a code", status: 422, body: { message: "A rule was broken", code: "INVALID" }, code: "INVALID", message: "A rule was broken" },
        { label: "a 403 for a staff member who is not the owner", status: 403, body: { message: "Forbidden" }, code: null, message: "Forbidden" },
        { label: "an outcome that is not text", status: 500, body: { outcome: 7, message: "Odd body" }, code: null, message: "Odd body" },
    ])("throws $label as a MenuAdminApiError with its status, code and words", async ({ status, body, code, message }) => {
        mockAuthFetch.mockResolvedValueOnce(json(body, status));

        const error = await caught(run());

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({ name: "MenuAdminApiError", status, code, message });
    });

    it.each([
        { label: "an empty body", response: () => new Response(null, { status: 400 }), status: 400 },
        { label: "an HTML page", response: () => new Response("<html>Bad gateway</html>", { status: 502 }), status: 502 },
        { label: "a JSON array", response: () => json(["boom"], 500), status: 500 },
        { label: "JSON null", response: () => json(null, 500), status: 500 },
    ])("throws the status line, and no code, for $label", async ({ response, status }) => {
        mockAuthFetch.mockResolvedValueOnce(response());

        const error = await caught(run());

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({ status, code: null, message: `Request failed (HTTP ${status})` });
    });

    it("throws a success answer that cannot be read", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("<html>ok</html>", { status: 200 }));

        const error = await caught(run());

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({ status: 200, code: null, message: "Request failed (HTTP 200)" });
    });

    it("lets a rejection of authFetch reach the caller unchanged", async () => {
        const failure = new TypeError("Failed to fetch");
        mockAuthFetch.mockRejectedValueOnce(failure);

        const error = await caught(run());

        expect(error).toBe(failure);
    });

    it("reads the body of an outcome refusal once, as text, never as JSON", async () => {
        const refusal = json(refusalBody("SHOP_NOT_MAPPED"), 409);
        const readText = jest.spyOn(refusal, "text");
        const readJson = jest.spyOn(refusal, "json");
        mockAuthFetch.mockResolvedValueOnce(refusal);

        await run();

        expect(readText).toHaveBeenCalledTimes(1);
        expect(readJson).not.toHaveBeenCalled();
    });

    it("reads the body of a refusal that is thrown once, as text, never as JSON", async () => {
        const refusal = json({ message: "Nope", code: "INVALID" }, 422);
        const readText = jest.spyOn(refusal, "text");
        const readJson = jest.spyOn(refusal, "json");
        mockAuthFetch.mockResolvedValueOnce(refusal);

        await caught(run());

        expect(readText).toHaveBeenCalledTimes(1);
        expect(readJson).not.toHaveBeenCalled();
    });

    it("reads the body of a success once, as text, never as JSON", async () => {
        const answer = json(makeSyncReport());
        const readText = jest.spyOn(answer, "text");
        const readJson = jest.spyOn(answer, "json");
        mockAuthFetch.mockResolvedValueOnce(answer);

        await run();

        expect(readText).toHaveBeenCalledTimes(1);
        expect(readJson).not.toHaveBeenCalled();
    });
});

describe("menuAdmin api: fetchAggregators refusals", () => {
    it("throws a refusal with the server's words, even when the body looks like an outcome", async () => {
        // The overview is not a sync call: it has no outcomes, so a body that happens to carry one is still a refusal.
        mockAuthFetch.mockResolvedValueOnce(json({ outcome: "BUSY", message: "Overview unavailable" }, 409));

        const error = await caught(fetchAggregators());

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({ status: 409, code: null, message: "Overview unavailable" });
    });

    it("throws the 403 of a staff member who is not the owner", async () => {
        mockAuthFetch.mockResolvedValueOnce(json({ message: "Forbidden" }, 403));

        const error = await caught(fetchAggregators());

        expect(error).toMatchObject({ status: 403, code: null, message: "Forbidden" });
    });

    it("throws an overview that cannot be read, with the status line", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response("<html>ok</html>", { status: 200 }));

        const error = await caught(fetchAggregators());

        expect(error).toMatchObject({ status: 200, code: null, message: "Request failed (HTTP 200)" });
    });

    it("lets a rejection of authFetch reach the caller unchanged", async () => {
        const failure = new Error("Unauthorized");
        mockAuthFetch.mockRejectedValueOnce(failure);

        const error = await caught(fetchAggregators());

        expect(error).toBe(failure);
    });
});

describe("hasErrorCode", () => {
    it("names the ten codes the contract lists", () => {
        expect([...MENU_ADMIN_ERROR_CODES]).toEqual([
            "NAME_TAKEN",
            "NAME_LOCKED",
            "NOT_ARCHIVABLE",
            "ARCHIVED",
            "IN_USE",
            "STALE_LIST",
            "PHOTO_HOSTING_OFF",
            "INVALID",
            "BUILT_IN",
            "TRANSLATE_FAILED",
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
