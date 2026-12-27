// The recipe editor (/api/recipes/**): item recipes and prep products, for MANAGER and up. Refusals are the menu
// editor's `{ message, code? }`, thrown as MenuAdminApiError. The ingredient list and the cost preview live in
// menuAdmin.ts, which the owner's editor shares.
import { BASE_URL } from "./client";
import { jsonBody, requestJson } from "./menuAdmin";
import type {
    PrepSaveRequest,
    PrepSummaryTO,
    PrepTO,
    RecipeItemSaveRequest,
    RecipeItemSummaryTO,
    RecipeItemTO,
} from "../../domains/management/menu-editor/types";

const BASE = `${BASE_URL}/recipes`;

/** The live items, in menu order. */
export function fetchRecipeItems(): Promise<RecipeItemSummaryTO[]> {
    return requestJson<RecipeItemSummaryTO[]>(`${BASE}/items`, { method: "GET" });
}

export function fetchRecipeItem(groupId: number): Promise<RecipeItemTO> {
    return requestJson<RecipeItemTO>(`${BASE}/items/${groupId}`, { method: "GET" });
}

/** Writes the recipe lines and the photo, nothing else of the item. 409 ARCHIVED, 422 INVALID. */
export function saveRecipeItem(groupId: number, request: RecipeItemSaveRequest): Promise<RecipeItemTO> {
    return requestJson<RecipeItemTO>(`${BASE}/items/${groupId}`, jsonBody("PUT", request));
}

/** The components that have batch lines. */
export function fetchPreps(): Promise<PrepSummaryTO[]> {
    return requestJson<PrepSummaryTO[]>(`${BASE}/preps`, { method: "GET" });
}

/** Any component; `lines` is empty when it has no batch yet. */
export function fetchPrep(id: number): Promise<PrepTO> {
    return requestJson<PrepTO>(`${BASE}/preps/${id}`, { method: "GET" });
}

/** Answers 201. A used name is 409 NAME_TAKEN. */
export function createPrep(request: PrepSaveRequest): Promise<PrepTO> {
    return requestJson<PrepTO>(`${BASE}/preps`, jsonBody("POST", request));
}

/** A full replace of name, yield and lines. */
export function updatePrep(id: number, request: PrepSaveRequest): Promise<PrepTO> {
    return requestJson<PrepTO>(`${BASE}/preps/${id}`, jsonBody("PUT", request));
}
