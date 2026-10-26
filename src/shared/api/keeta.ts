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
    KeetaConnectionTestTO,
    KeetaHoursResultTO,
    KeetaShopTO,
    KeetaStatusTO,
    KeetaSyncLogTO,
    KeetaSyncReportTO,
    KeetaSyncTarget,
} from "../../domains/management/keeta/types";

const BASE = `${BASE_URL}/keeta/admin`;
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
