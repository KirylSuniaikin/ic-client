// The owner's menu editor (/api/admin/menu/**), OWNER only, plus the two reads it shares with the recipe
// editor (/api/recipes/**, MANAGER and up). Staff-authenticated, so every call goes
// through authFetch like the rest of shared/api. Shapes live in the contract (MENU_EDITOR_CONTRACT.md)
// and in domains/management/menu-editor/types.
//
// A refusal arrives as `{ message, code? }` and is thrown as a MenuAdminApiError carrying both, for the
// editor to branch on (NAME_TAKEN beside the name field, STALE_LIST offering a reload). The body is
// read exactly once. A network failure or the 401 redirect rejects out of authFetch unchanged. The
// aggregator calls return their outcome bodies: a Keeta sync refusal is an answer, not an error.
import { BASE_URL, authFetch } from "./client";
import { MenuAdminApiError } from "../../domains/management/menu-editor/types";
import type { KeetaSyncReportTO, KeetaSyncTarget } from "../../domains/management/keeta/types";
import type {
    AggregatorsTO,
    CategoryCreateRequest,
    CategoryOrderRequest,
    CategoryRenameRequest,
    CategoryTO,
    CostPreviewRequest,
    CostPreviewResponse,
    ExtraGroupRequest,
    ExtraGroupTO,
    IngredientRequest,
    IngredientTO,
    ItemGroupSaveRequest,
    ItemOrderRequest,
    KeetaLiveMenuTO,
    MenuItemGroupSummaryTO,
    MenuItemGroupTO,
    MenuItemsQuery,
    MenuPhotoTO,
    ToppingRequest,
    ToppingTO,
} from "../../domains/management/menu-editor/types";

const BASE = `${BASE_URL}/admin/menu`;
// Managers edit recipes too, and /admin/menu would refuse them.
const RECIPES_BASE = `${BASE_URL}/recipes`;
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

function parseSuccess<T>(text: string, status: number): T {
    try {
        return JSON.parse(text);
    } catch {
        throw new MenuAdminApiError(status, null, statusLine(status));
    }
}

export async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
    const res = await authFetch(url, init);
    const text = await res.text();
    if (!res.ok) throw toApiError(res.status, parseJson(text));
    return parseSuccess<T>(text, res.status);
}

function isOutcomeBody<T extends { outcome: string }>(body: unknown): body is T {
    return isRecord(body) && typeof body.outcome === "string";
}

/**
 * For the Keeta sync calls, whose refusals are answers ("shop not linked", "Keeta refused the menu (code N)"):
 * a body that carries an `outcome` is returned whatever the status. Only a refusal without one (a 400 for bad
 * parameters, a proxy page, a 500) is thrown, as a MenuAdminApiError that keeps its `code`.
 */
async function requestOutcome<T extends { outcome: string }>(url: string, init: RequestInit): Promise<T> {
    const res = await authFetch(url, init);
    const text = await res.text();
    if (res.ok) return parseSuccess<T>(text, res.status);
    const body = parseJson(text);
    if (isOutcomeBody<T>(body)) return body;
    throw toApiError(res.status, body);
}

/** For the 204 answers (a delete): there is no body to read on success, only on a refusal. */
async function requestVoid(url: string, init: RequestInit): Promise<void> {
    const res = await authFetch(url, init);
    if (res.ok) return;
    throw toApiError(res.status, parseJson(await res.text()));
}

export function jsonBody(method: "POST" | "PUT", body: unknown): RequestInit {
    return { method, headers: JSON_HEADERS, body: JSON.stringify(body) };
}

// ---- Categories ----

/** Every live category in the owner's order, with its rules. */
export function fetchMenuCategories(): Promise<CategoryTO[]> {
    return requestJson<CategoryTO[]>(`${BASE}/categories`, { method: "GET" });
}

/** Answers 201 with the new category, placed last. A taken name is 409 NAME_TAKEN. */
export function createMenuCategory(request: CategoryCreateRequest): Promise<CategoryTO> {
    return requestJson<CategoryTO>(`${BASE}/categories`, jsonBody("POST", request));
}

/** Its items move with it. A built-in is refused with 409 BUILT_IN. */
export function renameMenuCategory(id: number, request: CategoryRenameRequest): Promise<CategoryTO> {
    return requestJson<CategoryTO>(`${BASE}/categories/${id}`, jsonBody("PUT", request));
}

/** `ids` must be exactly the live categories, else 409 STALE_LIST; answers the full list in the new order. */
export function reorderMenuCategories(ids: number[]): Promise<CategoryTO[]> {
    const request: CategoryOrderRequest = { ids };
    return requestJson<CategoryTO[]>(`${BASE}/categories/order`, jsonBody("PUT", request));
}

/** 204 on success; 409 IN_USE while live items remain, 409 BUILT_IN for a built-in. */
export function deleteMenuCategory(id: number): Promise<void> {
    return requestVoid(`${BASE}/categories/${id}`, { method: "DELETE" });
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
    return requestJson<CostPreviewResponse>(`${RECIPES_BASE}/cost-preview`, jsonBody("POST", request));
}

// ---- Ingredients ----

export function fetchIngredients(): Promise<IngredientTO[]> {
    return requestJson<IngredientTO[]>(`${RECIPES_BASE}/ingredients`, { method: "GET" });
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

/** JPEG, PNG or WebP up to the server's limit; stored as an 800×800 square and de-duplicated by content. 400/415 for a refused file, 409 PHOTO_HOSTING_OFF. The background is cut away unless `keepBackground`. */
export function uploadMenuPhoto(file: File, keepBackground: boolean): Promise<MenuPhotoTO> {
    return postPhoto(`${BASE}/photos`, file, keepBackground);
}

/** The same upload for a manager, whom /admin/menu refuses. */
export function uploadRecipePhoto(file: File, keepBackground: boolean): Promise<MenuPhotoTO> {
    return postPhoto(`${RECIPES_BASE}/photos`, file, keepBackground);
}

function postPhoto(url: string, file: File, keepBackground: boolean): Promise<MenuPhotoTO> {
    const formData = new FormData();
    formData.append("file", file);
    return requestJson<MenuPhotoTO>(keepBackground ? `${url}?keepBackground=true` : url, {
        method: "POST",
        // No Content-Type header: the browser must generate the multipart boundary from the FormData.
        body: formData,
    });
}

// ---- Aggregators ----

/** Every Keeta store with its newest sync and whether the menu Keeta holds is ours as it is now. */
export function fetchAggregators(): Promise<AggregatorsTO> {
    return requestJson<AggregatorsTO>(`${BASE}/aggregators`, { method: "GET" });
}

/**
 * Makes the Keeta catalog follow our menu, then builds what a push would send and sends nothing; it works with
 * Keeta switched off. A refusal that carries an outcome (404 SHOP_NOT_FOUND, 409 SHOP_NOT_MAPPED or BUSY,
 * 422 INVALID, 502 KEETA_REJECTED ...) is returned, not thrown. The contract takes a shop or a branch.
 */
export function dryRunKeeta(target: KeetaSyncTarget): Promise<KeetaSyncReportTO> {
    const scope = "shopId" in target
        ? `shopId=${target.shopId}`
        : `branchId=${encodeURIComponent(target.branchId)}`;
    return requestOutcome<KeetaSyncReportTO>(`${BASE}/aggregators/keeta/dry-run?${scope}`, { method: "POST" });
}

/**
 * Sends one store's menu to Keeta, after making the Keeta catalog follow ours. Answers `SUBMITTED`, or a refusal
 * as an outcome (`DISABLED` with Keeta off; `KEETA_REJECTED` with Keeta's own words in `errors`). The contract's
 * push-every-shop form (no `shopId`) answers a list and has no caller yet, so it is not wrapped.
 */
export function pushKeeta(shopId: number): Promise<KeetaSyncReportTO> {
    return requestOutcome<KeetaSyncReportTO>(`${BASE}/aggregators/keeta/push?shopId=${shopId}`, { method: "POST" });
}

/**
 * Reads what is live on Keeta for one store and compares it with the menu the next push would send. Writes
 * nothing. A refusal that carries an outcome (404 SHOP_NOT_FOUND, 409 NO_ACTIVE_TOKEN, 502 KEETA_REJECTED ...)
 * is returned, not thrown.
 */
export function fetchKeetaLiveMenu(shopId: number): Promise<KeetaLiveMenuTO> {
    return requestOutcome<KeetaLiveMenuTO>(`${BASE}/aggregators/keeta/live-menu?shopId=${shopId}`, { method: "GET" });
}
