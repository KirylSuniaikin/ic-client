import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import { createPrep, fetchPrep, fetchPreps, fetchRecipeItem, fetchRecipeItems, saveRecipeItem, updatePrep } from "./recipes";
import { MenuAdminApiError } from "../../domains/management/menu-editor/types";
import type { PrepSaveRequest, RecipeItemSaveRequest } from "../../domains/management/menu-editor/types";

jest.mock("./client");

const mockAuthFetch = jest.mocked(authFetch);
const BASE = `${BASE_URL}/recipes`;

const ITEM_REQUEST: RecipeItemSaveRequest = {
    sizes: [{ menuItemId: 101, recipe: [{ componentId: 7, amount: 120, deletable: false, showToCustomer: true }] }],
    photoId: null,
    clearPhoto: false,
};
const PREP_REQUEST: PrepSaveRequest = {
    name: "Marinara",
    unit: "GRAMS",
    batchYield: 16500,
    lines: [
        { productId: 41, componentId: null, amount: 12000 },
        { productId: null, componentId: 17, amount: 350 },
    ],
};

interface Endpoint {
    name: string;
    run: () => Promise<unknown>;
    method: "GET" | "POST" | "PUT";
    path: string;
    body?: unknown;
}

const ENDPOINTS: Endpoint[] = [
    { name: "fetchRecipeItems", run: () => fetchRecipeItems(), method: "GET", path: "/items" },
    { name: "fetchRecipeItem", run: () => fetchRecipeItem(10), method: "GET", path: "/items/10" },
    { name: "saveRecipeItem", run: () => saveRecipeItem(10, ITEM_REQUEST), method: "PUT", path: "/items/10", body: ITEM_REQUEST },
    { name: "fetchPreps", run: () => fetchPreps(), method: "GET", path: "/preps" },
    { name: "fetchPrep", run: () => fetchPrep(17), method: "GET", path: "/preps/17" },
    { name: "createPrep", run: () => createPrep(PREP_REQUEST), method: "POST", path: "/preps", body: PREP_REQUEST },
    { name: "updatePrep", run: () => updatePrep(17, PREP_REQUEST), method: "PUT", path: "/preps/17", body: PREP_REQUEST },
];

beforeEach(() => {
    mockAuthFetch.mockReset();
});

describe("recipes api", () => {
    it.each(ENDPOINTS)("$name sends $method $path and returns the parsed answer", async endpoint => {
        mockAuthFetch.mockResolvedValueOnce(new Response(JSON.stringify({ id: 1 }), { status: 200 }));

        const result = await endpoint.run();

        const [url, init] = mockAuthFetch.mock.calls[0];
        expect(url).toBe(`${BASE}${endpoint.path}`);
        expect(init.method).toBe(endpoint.method);
        expect(init.body === undefined ? undefined : JSON.parse(String(init.body))).toEqual(endpoint.body);
        expect(result).toEqual({ id: 1 });
    });

    it("throws a refusal with its status, code and message", async () => {
        mockAuthFetch.mockResolvedValueOnce(
            new Response(JSON.stringify({ message: "Name already used", code: "NAME_TAKEN" }), { status: 409 })
        );

        await expect(createPrep(PREP_REQUEST)).rejects.toEqual(new MenuAdminApiError(409, "NAME_TAKEN", "Name already used"));
    });
});
