// The owner-only Keeta Open API controls (/api/keeta/admin/**). Staff-authenticated, so every call
// goes through authFetch like the rest of shared/api.
//
// Most of these endpoints answer an OUTCOME body (`{ outcome: "DISABLED", ... }`) on 409/422/502 as
// well as on 200, because the outcome IS the answer ("the integration is off", "Keeta refused: code
// N"). Those return the body whatever the status; only a response with no outcome in it (a 400, a
// 403, a 500, a proxy page) is thrown as a KeetaApiError. The body is read exactly once.
import { BASE_URL, authFetch } from "./client";
import type { AuthFetchOptions } from "./client";
import { KeetaApiError } from "../../domains/management/keeta/types";
import type {
    CategoryRequest,
    GroupRequest,
    KeetaCategoryTO,
    KeetaConnectionTestTO,
    KeetaGroupDetailTO,
    KeetaGroupSummaryTO,
    KeetaGroupUsageTO,
    KeetaHoursResultTO,
    KeetaOptionTO,
    KeetaPhotoResultTO,
    KeetaPriceCopyResultTO,
    KeetaProductSummaryTO,
    KeetaProductTO,
    KeetaSeedResultTO,
    KeetaShopTO,
    KeetaSourcesTO,
    KeetaStatusTO,
    KeetaSyncLogTO,
    KeetaSyncReportTO,
    KeetaSyncTarget,
    OptionCreateRequest,
    OptionUpdateRequest,
    ProductCreateRequest,
    ProductUpdateRequest,
    RelatedProductRequest,
} from "../../domains/management/keeta/types";

const BASE = `${BASE_URL}/keeta/admin`;
const CATALOG = `${BASE}/menu/catalog`;
// Exported with requestJson and requestOutcome below: shared by the POS Keeta modules (keetaOrders, keetaStore).
export const JSON_HEADERS = { "Content-Type": "application/json" };

/** A read that reaches Keeta must not be retried on a 502: that is Keeta's answer, not a blip. */
const NO_RETRY: AuthFetchOptions = { retryDelaysMs: [] };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

// An unreadable body is not an error of its own here: the caller falls back to the status line
// ("Request failed (HTTP n)"), so the owner still sees that, and why, the request failed.
function parseJson(text: string): unknown {
    if (text.length === 0) return null;
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

function nonBlankString(value: unknown): string | null {
    return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function firstIssueMessage(errors: unknown): string | null {
    if (!Array.isArray(errors) || errors.length === 0) return null;
    const first: unknown = errors[0];
    return isRecord(first) ? nonBlankString(first.message) : null;
}

/** Keeta's own message first, then the first listed error, then Spring's, then the status line. */
function messageOf(body: unknown, status: number): string {
    if (isRecord(body)) {
        const message = nonBlankString(body.keetaMessage) ?? firstIssueMessage(body.errors) ?? nonBlankString(body.message);
        if (message !== null) return message;
    }
    return `Request failed (HTTP ${status})`;
}

function toApiError(status: number, body: unknown): KeetaApiError {
    const outcome = isRecord(body) && typeof body.outcome === "string" ? body.outcome : null;
    const keetaCode = isRecord(body) && typeof body.keetaCode === "number" ? body.keetaCode : null;
    return new KeetaApiError(messageOf(body, status), status, outcome, keetaCode);
}

function isOutcomeBody<T extends { outcome: string }>(body: unknown): body is T {
    return isRecord(body) && typeof body.outcome === "string";
}

function parseSuccess<T>(text: string, status: number): T {
    try {
        return JSON.parse(text);
    } catch {
        throw new KeetaApiError(`Request failed (HTTP ${status})`, status);
    }
}

export async function requestJson<T>(url: string, init: RequestInit, options?: AuthFetchOptions): Promise<T> {
    const res = await authFetch(url, init, options);
    const text = await res.text();
    if (res.ok) return parseSuccess<T>(text, res.status);
    throw toApiError(res.status, parseJson(text));
}

/** For the 204 answers (a delete): there is no body to read on success, only on a refusal. */
async function requestVoid(url: string, init: RequestInit): Promise<void> {
    const res = await authFetch(url, init);
    if (res.ok) return;
    throw toApiError(res.status, parseJson(await res.text()));
}

export async function requestOutcome<T extends { outcome: string }>(
    url: string,
    init: RequestInit,
    options?: AuthFetchOptions
): Promise<T> {
    const res = await authFetch(url, init, options);
    const text = await res.text();
    if (res.ok) return parseSuccess<T>(text, res.status);
    const body = parseJson(text);
    if (isOutcomeBody<T>(body)) return body;
    throw toApiError(res.status, body);
}

/** Always 200, including with the integration switched off. */
export function fetchKeetaStatus(): Promise<KeetaStatusTO> {
    return requestJson<KeetaStatusTO>(`${BASE}/status`, { method: "GET" });
}

/** 200 whenever the test ran, even if Keeta failed it; the body says what passed. */
export function runKeetaConnectionTest(): Promise<KeetaConnectionTestTO> {
    return requestJson<KeetaConnectionTestTO>(`${BASE}/connection-test`, { method: "POST" });
}

/** 404 unknown shop or branch, 409 removed shop or inactive branch: thrown with the server's message. */
export function mapKeetaShopToBranch(shopId: number, branchId: string): Promise<KeetaShopTO> {
    return requestJson<KeetaShopTO>(`${BASE}/shops/${shopId}/branch`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ branchId }),
    });
}

/** Reads the hours Keeta holds and compares them with ours (`COMPARED`), or answers why it could not. */
export function compareKeetaHours(shopId: number): Promise<KeetaHoursResultTO> {
    return requestOutcome<KeetaHoursResultTO>(`${BASE}/shops/${shopId}/hours`, { method: "GET" }, NO_RETRY);
}

/** `dryRun=true` returns the week that would be sent; `false` sends it. */
export function pushKeetaHours(shopId: number, dryRun: boolean): Promise<KeetaHoursResultTO> {
    return requestOutcome<KeetaHoursResultTO>(`${BASE}/shops/${shopId}/hours/push?dryRun=${dryRun}`, {
        method: "POST",
    });
}

/** A dry run may name a shop or just a branch; the live sync needs the shop (the server refuses a branch). */
export function syncKeetaMenu(target: KeetaSyncTarget, dryRun: boolean): Promise<KeetaSyncReportTO> {
    const scope = "shopId" in target
        ? `shopId=${target.shopId}`
        : `branchId=${encodeURIComponent(target.branchId)}`;
    return requestOutcome<KeetaSyncReportTO>(`${BASE}/menu/sync?${scope}&dryRun=${dryRun}`, { method: "POST" });
}

/** Newest first, with Keeta's results; every shop's when `shopId` is omitted. */
export function fetchKeetaSyncs(shopId?: number, limit = 20): Promise<KeetaSyncLogTO[]> {
    const shopFilter = shopId === undefined ? "" : `shopId=${shopId}&`;
    return requestJson<KeetaSyncLogTO[]>(`${BASE}/menu/syncs?${shopFilter}limit=${limit}`, { method: "GET" });
}

/** Copies our menu into the Keeta catalog. Adds only what the catalog is missing, so a repeat is safe; 409 while another menu operation runs. */
export function seedKeetaMenu(): Promise<KeetaSeedResultTO> {
    return requestJson<KeetaSeedResultTO>(`${BASE}/menu/seed`, { method: "POST" });
}

/** Fills only the Keeta prices that are still empty, from the web prices. */
export function copyKeetaWebPrices(): Promise<KeetaPriceCopyResultTO> {
    return requestJson<KeetaPriceCopyResultTO>(`${BASE}/menu/prices/copy-web`, { method: "POST" });
}

// ---- Catalog editor ----
// Plain endpoints: every refusal (404, 409, 422) arrives as Spring's `{ message }` and is thrown as a
// KeetaApiError with that message, for the sheet that made the call to show.

export function fetchKeetaCategories(): Promise<KeetaCategoryTO[]> {
    return requestJson<KeetaCategoryTO[]>(`${CATALOG}/categories`, { method: "GET" });
}

export function createKeetaCategory(request: CategoryRequest): Promise<KeetaCategoryTO> {
    return requestJson<KeetaCategoryTO>(`${CATALOG}/categories`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

export function updateKeetaCategory(id: number, request: CategoryRequest): Promise<KeetaCategoryTO> {
    return requestJson<KeetaCategoryTO>(`${CATALOG}/categories/${id}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** `ids` must be every live category, each once, in the wanted order; a stale list is a 409. */
export function reorderKeetaCategories(ids: number[]): Promise<KeetaCategoryTO[]> {
    return requestJson<KeetaCategoryTO[]>(`${CATALOG}/categories/order`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ ids }),
    });
}

/** Refused with 409 while live products still point at the category. */
export function deleteKeetaCategory(id: number): Promise<void> {
    return requestVoid(`${CATALOG}/categories/${id}`, { method: "DELETE" });
}

/** The live products of one category, or of all of them when no category is given. */
export function fetchKeetaProducts(categoryId?: number): Promise<KeetaProductSummaryTO[]> {
    const filter = categoryId === undefined ? "" : `?categoryId=${categoryId}`;
    return requestJson<KeetaProductSummaryTO[]>(`${CATALOG}/products${filter}`, { method: "GET" });
}

export function fetchKeetaProduct(id: number): Promise<KeetaProductTO> {
    return requestJson<KeetaProductTO>(`${CATALOG}/products/${id}`, { method: "GET" });
}

export function createKeetaProduct(request: ProductCreateRequest): Promise<KeetaProductTO> {
    return requestJson<KeetaProductTO>(`${CATALOG}/products`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** A full replace of the editable fields. */
export function updateKeetaProduct(id: number, request: ProductUpdateRequest): Promise<KeetaProductTO> {
    return requestJson<KeetaProductTO>(`${CATALOG}/products/${id}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** `ids` must be every live product of the category, each once, in the wanted order. */
export function reorderKeetaProducts(categoryId: number, ids: number[]): Promise<KeetaProductSummaryTO[]> {
    return requestJson<KeetaProductSummaryTO[]>(`${CATALOG}/products/order`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ categoryId, ids }),
    });
}

export function deleteKeetaProduct(id: number): Promise<void> {
    return requestVoid(`${CATALOG}/products/${id}`, { method: "DELETE" });
}

/** Replaces the groups the product offers with these, in this order. */
export function replaceKeetaProductGroups(id: number, groupIds: number[]): Promise<KeetaProductTO> {
    return requestJson<KeetaProductTO>(`${CATALOG}/products/${id}/groups`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ groupIds }),
    });
}

export function fetchKeetaGroups(): Promise<KeetaGroupSummaryTO[]> {
    return requestJson<KeetaGroupSummaryTO[]>(`${CATALOG}/groups`, { method: "GET" });
}

export function fetchKeetaSources(): Promise<KeetaSourcesTO> {
    return requestJson<KeetaSourcesTO>(`${CATALOG}/sources`, { method: "GET" });
}

/**
 * Sends the photo to Keeta and stores the address it returns. An outcome body (the integration is off,
 * no shop, Keeta refused) comes back as the result on 404/409/502; a photo refused before any upload
 * (over 5 MB, too small, not an image) is a 400/415/422 and is thrown with the server's message.
 */
export function uploadKeetaProductPhoto(productId: number, file: File, shopId?: number): Promise<KeetaPhotoResultTO> {
    const formData = new FormData();
    formData.append("file", file);
    const shopFilter = shopId === undefined ? "" : `?shopId=${shopId}`;
    return requestOutcome<KeetaPhotoResultTO>(`${CATALOG}/products/${productId}/photo${shopFilter}`, {
        method: "POST",
        // No Content-Type header: the browser must generate the multipart boundary from the FormData.
        body: formData,
    });
}

/** Marks the photo removed; the next sync sends Keeta an empty picture list. Works with the integration off. */
export function deleteKeetaProductPhoto(productId: number): Promise<KeetaProductTO> {
    return requestJson<KeetaProductTO>(`${CATALOG}/products/${productId}/photo`, { method: "DELETE" });
}

// ---- Choice groups and options ----
// Plain endpoints like the rest of the catalog editor: a refusal (404, 409, 422) is thrown as a
// KeetaApiError with Spring's message, for the sheet that made the call to show.

/** One group with the live options it offers, in the order it offers them. */
export function fetchKeetaGroup(id: number): Promise<KeetaGroupDetailTO> {
    return requestJson<KeetaGroupDetailTO>(`${CATALOG}/groups/${id}`, { method: "GET" });
}

/** The new group is a custom one; the answer is the group with no options yet. */
export function createKeetaGroup(request: GroupRequest): Promise<KeetaGroupDetailTO> {
    return requestJson<KeetaGroupDetailTO>(`${CATALOG}/groups`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** A full replace of the names and the size rules. */
export function updateKeetaGroup(id: number, request: GroupRequest): Promise<KeetaGroupDetailTO> {
    return requestJson<KeetaGroupDetailTO>(`${CATALOG}/groups/${id}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** The products and options that would lose the group if it were deleted. */
export function fetchKeetaGroupUsage(id: number): Promise<KeetaGroupUsageTO> {
    return requestJson<KeetaGroupUsageTO>(`${CATALOG}/groups/${id}/usage`, { method: "GET" });
}

/** Unlinks the group from every product and option that uses it. */
export function deleteKeetaGroup(id: number): Promise<void> {
    return requestVoid(`${CATALOG}/groups/${id}`, { method: "DELETE" });
}

export function createKeetaOption(groupId: number, request: OptionCreateRequest): Promise<KeetaOptionTO> {
    return requestJson<KeetaOptionTO>(`${CATALOG}/groups/${groupId}/options`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** `ids` must be every live option of the group, each once, in the wanted order. */
export function reorderKeetaOptions(groupId: number, ids: number[]): Promise<KeetaOptionTO[]> {
    return requestJson<KeetaOptionTO[]>(`${CATALOG}/groups/${groupId}/options/order`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ ids }),
    });
}

/** A full replace of the names and the price. */
export function updateKeetaOption(id: number, request: OptionUpdateRequest): Promise<KeetaOptionTO> {
    return requestJson<KeetaOptionTO>(`${CATALOG}/options/${id}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** Refused with 409 while the group would be left with fewer options than its minimum or maximum. */
export function deleteKeetaOption(id: number): Promise<void> {
    return requestVoid(`${CATALOG}/options/${id}`, { method: "DELETE" });
}

/** A null product clears the relation; a product needs its kind. */
export function setKeetaOptionRelatedProduct(id: number, request: RelatedProductRequest): Promise<KeetaOptionTO> {
    return requestJson<KeetaOptionTO>(`${CATALOG}/options/${id}/related-product`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** Replaces the groups the option opens with these, in this order. */
export function replaceKeetaOptionGroups(id: number, groupIds: number[]): Promise<KeetaOptionTO> {
    return requestJson<KeetaOptionTO>(`${CATALOG}/options/${id}/groups`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ groupIds }),
    });
}
