// The owner's menu editor (/api/admin/menu/**), OWNER only. Staff-authenticated, so every call goes
// through authFetch like the rest of shared/api. Shapes live in the contract (MENU_EDITOR_CONTRACT.md)
// and in domains/management/menu-editor/types.
//
// A refusal arrives as `{ message, code? }` and is thrown as a MenuAdminApiError carrying both, for the
// editor to branch on (NAME_TAKEN beside the name field, STALE_LIST offering a reload). The body is
// read exactly once. A network failure or the 401 redirect rejects out of authFetch unchanged.
import { BASE_URL, authFetch } from "./client";
import { MenuAdminApiError } from "../../domains/management/menu-editor/types";
import type {
    CategoryTO,
    CostPreviewRequest,
    CostPreviewResponse,
    ExtraGroupRequest,
    ExtraGroupTO,
    IngredientRequest,
    IngredientTO,
    ItemGroupSaveRequest,
    ItemOrderRequest,
    MenuItemGroupSummaryTO,
    MenuItemGroupTO,
    MenuItemsQuery,
    MenuPhotoTO,
    ToppingRequest,
    ToppingTO,
} from "../../domains/management/menu-editor/types";

const BASE = `${BASE_URL}/admin/menu`;
const JSON_HEADERS = { "Content-Type": "application/json" };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonBlankString(value: unknown): string | null {
    return typeof value === "string" && value.trim().length > 0 ? value : null;
}

// An unreadable refusal body (a proxy's HTML page, nothing at all) is not an error of its own: the
// owner still learns that, and with which status, the request failed.
function parseJson(text: string): unknown {
    if (text.length === 0) return null;
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

function statusLine(status: number): string {
    return `Request failed (HTTP ${status})`;
}

function toApiError(status: number, body: unknown): MenuAdminApiError {
    const message = isRecord(body) ? nonBlankString(body.message) : null;
    const code = isRecord(body) ? nonBlankString(body.code) : null;
    return new MenuAdminApiError(status, code, message ?? statusLine(status));
}

async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
    const res = await authFetch(url, init);
    const text = await res.text();
    if (!res.ok) throw toApiError(res.status, parseJson(text));
    try {
        return JSON.parse(text);
    } catch {
        throw new MenuAdminApiError(res.status, null, statusLine(res.status));
    }
}

/** For the 204 answers (a delete): there is no body to read on success, only on a refusal. */
async function requestVoid(url: string, init: RequestInit): Promise<void> {
    const res = await authFetch(url, init);
    if (res.ok) return;
    throw toApiError(res.status, parseJson(await res.text()));
}

function jsonBody(method: "POST" | "PUT", body: unknown): RequestInit {
    return { method, headers: JSON_HEADERS, body: JSON.stringify(body) };
}

// ---- Categories ----

/** The eight categories the apps render, with their rules. */
export function fetchMenuCategories(): Promise<CategoryTO[]> {
    return requestJson<CategoryTO[]>(`${BASE}/categories`, { method: "GET" });
}

// ---- Items ----

/** Without a category, every category's groups; sorted by position. `SizeTO.cost` holds the totals only. */
export function fetchMenuItems(query: MenuItemsQuery = {}): Promise<MenuItemGroupSummaryTO[]> {
    const category = query.category === undefined ? "" : `&category=${encodeURIComponent(query.category)}`;
    return requestJson<MenuItemGroupSummaryTO[]>(
        `${BASE}/items?includeArchived=${query.includeArchived === true}${category}`,
        { method: "GET" }
    );
}

export function fetchMenuItem(groupId: number): Promise<MenuItemGroupTO> {
    return requestJson<MenuItemGroupTO>(`${BASE}/items/${groupId}`, { method: "GET" });
}

/** Answers 201 with the new group. The UI sends `visibleBranchIds: []`: a new item stays hidden. */
export function createMenuItem(request: ItemGroupSaveRequest): Promise<MenuItemGroupTO> {
    return requestJson<MenuItemGroupTO>(`${BASE}/items`, jsonBody("POST", request));
}

/** A full replace of the group; the answer's `warnings` carry the consequences of a rename. */
export function updateMenuItem(groupId: number, request: ItemGroupSaveRequest): Promise<MenuItemGroupTO> {
    return requestJson<MenuItemGroupTO>(`${BASE}/items/${groupId}`, jsonBody("PUT", request));
}

/** Hides the group at every branch. */
export function archiveMenuItem(groupId: number): Promise<MenuItemGroupTO> {
    return requestJson<MenuItemGroupTO>(`${BASE}/items/${groupId}/archive`, { method: "POST" });
}

/** The group comes back hidden. */
export function restoreMenuItem(groupId: number): Promise<MenuItemGroupTO> {
    return requestJson<MenuItemGroupTO>(`${BASE}/items/${groupId}/restore`, { method: "POST" });
}

/** `groupIds` must be exactly the category's live groups, else 409 STALE_LIST. */
export function reorderMenuItems(request: ItemOrderRequest): Promise<MenuItemGroupSummaryTO[]> {
    return requestJson<MenuItemGroupSummaryTO[]>(`${BASE}/items/order`, jsonBody("PUT", request));
}

// ---- Cost ----

/** Read-only: works out the cost of a recipe that is not saved yet. */
export function previewMenuCost(request: CostPreviewRequest): Promise<CostPreviewResponse> {
    return requestJson<CostPreviewResponse>(`${BASE}/cost-preview`, jsonBody("POST", request));
}

// ---- Ingredients ----

export function fetchIngredients(): Promise<IngredientTO[]> {
    return requestJson<IngredientTO[]>(`${BASE}/ingredients`, { method: "GET" });
}

/** The name must be unique (409 NAME_TAKEN). */
export function createIngredient(request: IngredientRequest): Promise<IngredientTO> {
    return requestJson<IngredientTO>(`${BASE}/ingredients`, jsonBody("POST", request));
}

/** Changing the unit of an ingredient that recipes use is refused with 409 IN_USE. */
export function updateIngredient(id: number, request: IngredientRequest): Promise<IngredientTO> {
    return requestJson<IngredientTO>(`${BASE}/ingredients/${id}`, jsonBody("PUT", request));
}

/** 204 on success; 409 IN_USE while recipes use the ingredient. */
export function deleteIngredient(id: number): Promise<void> {
    return requestVoid(`${BASE}/ingredients/${id}`, { method: "DELETE" });
}

// ---- Extras ----

export function fetchExtras(includeArchived = false): Promise<ExtraGroupTO[]> {
    return requestJson<ExtraGroupTO[]>(`${BASE}/extras?includeArchived=${includeArchived}`, { method: "GET" });
}

export function fetchExtra(groupId: number): Promise<ExtraGroupTO> {
    return requestJson<ExtraGroupTO>(`${BASE}/extras/${groupId}`, { method: "GET" });
}

export function createExtra(request: ExtraGroupRequest): Promise<ExtraGroupTO> {
    return requestJson<ExtraGroupTO>(`${BASE}/extras`, jsonBody("POST", request));
}

export function updateExtra(groupId: number, request: ExtraGroupRequest): Promise<ExtraGroupTO> {
    return requestJson<ExtraGroupTO>(`${BASE}/extras/${groupId}`, jsonBody("PUT", request));
}

export function archiveExtra(groupId: number): Promise<ExtraGroupTO> {
    return requestJson<ExtraGroupTO>(`${BASE}/extras/${groupId}/archive`, { method: "POST" });
}

export function restoreExtra(groupId: number): Promise<ExtraGroupTO> {
    return requestJson<ExtraGroupTO>(`${BASE}/extras/${groupId}/restore`, { method: "POST" });
}

/** `groupIds` must be exactly the live groups, else 409 STALE_LIST. */
export function reorderExtras(groupIds: number[]): Promise<ExtraGroupTO[]> {
    return requestJson<ExtraGroupTO[]>(`${BASE}/extras/order`, jsonBody("PUT", { groupIds }));
}

// ---- Drizzles (toppings) ----

export function fetchToppings(includeArchived = false): Promise<ToppingTO[]> {
    return requestJson<ToppingTO[]>(`${BASE}/toppings?includeArchived=${includeArchived}`, { method: "GET" });
}

export function createTopping(request: ToppingRequest): Promise<ToppingTO> {
    return requestJson<ToppingTO>(`${BASE}/toppings`, jsonBody("POST", request));
}

export function updateTopping(id: number, request: ToppingRequest): Promise<ToppingTO> {
    return requestJson<ToppingTO>(`${BASE}/toppings/${id}`, jsonBody("PUT", request));
}

export function archiveTopping(id: number): Promise<ToppingTO> {
    return requestJson<ToppingTO>(`${BASE}/toppings/${id}/archive`, { method: "POST" });
}

export function restoreTopping(id: number): Promise<ToppingTO> {
    return requestJson<ToppingTO>(`${BASE}/toppings/${id}/restore`, { method: "POST" });
}

/** `ids` must be exactly the live drizzles, else 409 STALE_LIST. */
export function reorderToppings(ids: number[]): Promise<ToppingTO[]> {
    return requestJson<ToppingTO[]>(`${BASE}/toppings/order`, jsonBody("PUT", { ids }));
}

// ---- Photos ----

/** JPEG, PNG or WebP up to the server's limit; de-duplicated by content. 400/415 for a refused file, 409 PHOTO_HOSTING_OFF. */
export function uploadMenuPhoto(file: File): Promise<MenuPhotoTO> {
    const formData = new FormData();
    formData.append("file", file);
    return requestJson<MenuPhotoTO>(`${BASE}/photos`, {
        method: "POST",
        // No Content-Type header: the browser must generate the multipart boundary from the FormData.
        body: formData,
    });
}
