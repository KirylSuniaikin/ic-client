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
    GroupProductsRequest,
    GroupRequest,
    ItemAvailableTimeRequest,
    KeetaAvailableTimeTO,
    KeetaCatalogStatusesTO,
    KeetaCategoryTO,
    KeetaConnectionTestTO,
    KeetaGroupDetailTO,
    KeetaGroupSummaryTO,
    KeetaGroupUsageTO,
    KeetaHoursResultTO,
    KeetaItemAvailableTimeTO,
    KeetaOptionTO,
    KeetaProductSummaryTO,
    KeetaProductTO,
    KeetaRefreshTO,
    KeetaShopTO,
    KeetaStatusChangeTO,
    KeetaStatusRequest,
    KeetaStatusTO,
    KeetaSyncLogTO,
    KeetaSyncReportTO,
    KeetaSyncTarget,
    OptionCreateRequest,
    OptionUpdateRequest,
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

function positiveInteger(value: string | null): number | null {
    if (value === null || !/^\d+$/.test(value.trim())) return null;
    const seconds = Number(value);
    return seconds > 0 ? seconds : null;
}

/**
 * Asks Keeta for a new token. Every answer is an outcome body (200, 409, 429, 502). `Retry-After` is only a fallback
 * for the body's own seconds: on another origin the browser may hide that header from the page.
 */
export async function refreshKeetaToken(): Promise<KeetaRefreshTO> {
    const res = await authFetch(`${BASE}/token/refresh`, { method: "POST" }, NO_RETRY);
    const text = await res.text();
    if (res.ok) return parseSuccess<KeetaRefreshTO>(text, res.status);
    const body = parseJson(text);
    const headerSeconds = positiveInteger(res.headers.get("Retry-After"));
    if (isOutcomeBody<KeetaRefreshTO>(body)) {
        return body.retryAfterSeconds === undefined && headerSeconds !== null ? { ...body, retryAfterSeconds: headerSeconds } : body;
    }
    if (res.status === 429) {
        return headerSeconds === null ? { outcome: "RATE_LIMITED" } : { outcome: "RATE_LIMITED", retryAfterSeconds: headerSeconds };
    }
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

// ---- Catalog editor ----
// Plain endpoints: every refusal (404, 409, 422) arrives as Spring's `{ message }` and is thrown as a
// KeetaApiError with that message, for the sheet that made the call to show.

export function fetchKeetaCategories(): Promise<KeetaCategoryTO[]> {
    return requestJson<KeetaCategoryTO[]>(`${CATALOG}/categories`, { method: "GET" });
}

/** The live products of one category, or of all of them when no category is given. */
export function fetchKeetaProducts(categoryId?: number): Promise<KeetaProductSummaryTO[]> {
    const filter = categoryId === undefined ? "" : `?categoryId=${categoryId}`;
    return requestJson<KeetaProductSummaryTO[]>(`${CATALOG}/products${filter}`, { method: "GET" });
}

export function fetchKeetaProduct(id: number): Promise<KeetaProductTO> {
    return requestJson<KeetaProductTO>(`${CATALOG}/products/${id}`, { method: "GET" });
}

/** A full replace of the editable fields. */
export function updateKeetaProduct(id: number, request: ProductUpdateRequest): Promise<KeetaProductTO> {
    return requestJson<KeetaProductTO>(`${CATALOG}/products/${id}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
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

/** The selling time of a menu item group's Keeta products: the first one's, with `mixed` when they differ. */
export function fetchKeetaItemAvailableTime(groupId: number): Promise<KeetaItemAvailableTimeTO> {
    return requestJson<KeetaItemAvailableTimeTO>(`${CATALOG}/menu-items/${groupId}/available-time`, { method: "GET" });
}

/** Sets one selling time on every Keeta product of the group; null is all day. 409 when it has no product yet. */
export function setKeetaItemAvailableTime(
    groupId: number,
    availableTime: KeetaAvailableTimeTO | null
): Promise<KeetaItemAvailableTimeTO> {
    const request: ItemAvailableTimeRequest = { availableTime };
    return requestJson<KeetaItemAvailableTimeTO>(`${CATALOG}/menu-items/${groupId}/available-time`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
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

/** Replaces the set of products that offer the group; a new link goes last in that product's group order. */
export function replaceKeetaGroupProducts(id: number, productIds: number[]): Promise<KeetaGroupUsageTO> {
    const request: GroupProductsRequest = { productIds };
    return requestJson<KeetaGroupUsageTO>(`${CATALOG}/groups/${id}/products`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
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

// ---- Sell on Keeta switches ----

export function fetchKeetaStatuses(): Promise<KeetaCatalogStatusesTO> {
    return requestJson<KeetaCatalogStatusesTO>(`${CATALOG}/statuses`, { method: "GET" });
}

/**
 * The answer is the outcome: 409 (busy, not connected) and 502 (Keeta refused) return their body; a 404, 400 or 403
 * is thrown. A change takes up to 30 s per shop.
 */
export function setKeetaProductStatus(id: number, enabled: boolean): Promise<KeetaStatusChangeTO> {
    const body: KeetaStatusRequest = { enabled };
    return requestOutcome<KeetaStatusChangeTO>(`${CATALOG}/products/${id}/status`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
    });
}

/** Same answers as the product switch, for `…/options/{id}/status`. */
export function setKeetaOptionStatus(id: number, enabled: boolean): Promise<KeetaStatusChangeTO> {
    const body: KeetaStatusRequest = { enabled };
    return requestOutcome<KeetaStatusChangeTO>(`${CATALOG}/options/${id}/status`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(body),
    });
}
