import { logger } from "../utils/logger";
import { applyClientPlatform } from "./clientPlatform";
import { reportClientError } from "./telemetry";
import {
    clearAuthToken,
    clearRefreshToken,
    getAuthToken,
    getRefreshToken,
    setAuthToken,
    setRefreshToken,
} from "../auth/authToken";
// Served from a host under the storefront's own domain (a CNAME to Render) rather than
// *.onrender.com: that is what makes the customer refresh cookie first-party, so it is
// shared by the apex and www and no longer dropped by Safari's third-party cookie block.
const PROD_BASE_URL = 'https://api.ic-pizza.com/api';
const PROD_WS_URL = 'https://api.ic-pizza.com/ws';

/** The port the backend listens on in development. */
const DEV_API_PORT = 8000;

/**
 * The dev backend, addressed by whatever host the page itself was loaded from.
 *
 * A hardcoded `localhost` is correct only while the browser and the backend are the same machine.
 * They stopped being the same machine when the BenefitPay bridge page started opening on a phone:
 * `localhost` there is the PHONE, so every call resolved to nothing and the page simply sat still.
 * Deriving the host means a page served from `100.110.8.58:3000` calls `100.110.8.58:8000`, while a
 * developer on their own machine still gets `localhost` and sees no change at all.
 */
function devOrigin(): string {
    // An explicit override always wins — set REACT_APP_API_BASE_URL when the backend is not where
    // the rules below would guess (a tunnel on an odd port, a colleague's machine).
    const override = process.env.REACT_APP_API_BASE_URL;
    if (override !== undefined && override.length > 0) {
        return override.endsWith('/') ? override.slice(0, -1) : override;
    }

    if (typeof window === 'undefined' || window.location.hostname.length === 0) {
        return `http://localhost:${DEV_API_PORT}`;
    }

    const {protocol, hostname} = window.location;

    // An https page may not call http — the browser blocks it as mixed content, silently as far as
    // the page is concerned. When the app is reached over TLS in development it is behind a tunnel
    // (Tailscale serve/funnel), and a tunnel terminates TLS on 443 and proxies the backend there,
    // so the API is same-scheme and portless rather than on DEV_API_PORT.
    if (protocol === 'https:') {
        return `https://${hostname}`;
    }

    return `http://${hostname}:${DEV_API_PORT}`;
}

export const BASE_URL: string = process.env.NODE_ENV === 'production'
    ? PROD_BASE_URL
    : `${devOrigin()}/api`;
export const WS_URL: string = process.env.NODE_ENV === 'production'
    ? PROD_WS_URL
    : `${devOrigin()}/ws`;

// Derived from the API host (api.ic-pizza.com -> ic-pizza.com) so the production domain is written
// down in one place only.
const SITE_DOMAIN: string = new URL(PROD_BASE_URL).hostname.split('.').slice(1).join('.');

function isSiteHost(hostname: string): boolean {
    return hostname === SITE_DOMAIN || hostname.endsWith(`.${SITE_DOMAIN}`);
}

/**
 * Where the four cookie-carrying customer sign-in calls go (OTP request/verify, refresh, logout).
 *
 * Safari's ITP caps a cookie at 7 days when the response that set it came from a subdomain that is a
 * CNAME to a different IP than the site itself — api.ic-pizza.com (Render) next to ic-pizza.com
 * (Vercel) — so a customer who stayed away for a week was signed out. On the site's own domain these
 * calls go to the page's origin instead, which vercel.json rewrites to the API, so the refresh cookie
 * arrives on a first-party response.
 *
 * Every other host keeps calling the API host directly. The cookie is scoped Domain=.ic-pizza.com, so
 * on a *.vercel.app preview the browser would reject it from a same-origin response and sign-in would
 * never stick. Development has no proxy at all.
 */
function customerAuthBaseUrl(): string {
    if (process.env.NODE_ENV !== 'production' || typeof window === 'undefined') {
        return BASE_URL;
    }
    const {hostname, origin} = window.location;
    return isSiteHost(hostname) ? `${origin}/api` : BASE_URL;
}

export const CUSTOMER_AUTH_BASE_URL: string = customerAuthBaseUrl();

export const DEFAULT_BRANCH_ID = '2e8c35f7-d75e-4442-b496-cbb929842c10';

// Thrown ONLY when the raw `fetch()` call inside authFetch itself rejects (offline, DNS
// failure, CORS network error, timeout) — i.e. no HTTP response was ever received. Anything
// that happens after a response arrives (non-ok status, the 401 handler, a caller's own
// `res.json()` parse failure) continues to throw a plain Error, exactly as before. This lets
// callers distinguish "safe to retry" (nothing happened server-side) from "a response was
// received and something after that failed" (retrying could duplicate a server-side effect).
export class PreResponseNetworkError extends Error {
    constructor(cause: unknown) {
        super(cause instanceof Error ? cause.message : "Network request failed");
        this.name = "PreResponseNetworkError";
    }
}

// Drops the query string so telemetry payloads never carry request params (order IDs,
// tokens embedded in query args, etc.) — see task-spec.md ST6.
function stripQueryString(url: string): string {
    const queryIndex = url.indexOf('?');
    return queryIndex === -1 ? url : url.slice(0, queryIndex);
}

// Shared by client.ts's `authFetch` and public.ts's raw `fetch` call sites. Purely
// additive reporting — never changes control flow. Business codes (401/409/423) and
// any other status below 500 are intentionally excluded (handled UX flows, not faults).
export async function reportIfServerError(response: Response, url: string, method: string): Promise<void> {
    if (response.status < 500) {
        return;
    }

    const path = stripQueryString(url);
    await reportClientError({
        source: 'api-5xx',
        message: `${method} ${path} failed with status ${response.status}`,
        url: path,
        userAgent: navigator.userAgent,
    });
}

// Shared by client.ts's `authFetch` and public.ts's raw `fetch` call sites. Reports a
// network/fetch rejection (e.g. offline) — the caller is responsible for re-throwing
// the original error afterwards so existing error handling is unchanged.
export async function reportNetworkError(error: unknown, url: string, method: string): Promise<void> {
    const path = stripQueryString(url);
    const message = error instanceof Error ? error.message : String(error);
    await reportClientError({
        source: 'api-network',
        message: `${method} ${path} failed: ${message}`,
        url: path,
        userAgent: navigator.userAgent,
    });
}

// task-spec.md Extra defect 1: opt-out of the global sign-out redirect below, for callers
// (namely the staff identity call, GET /staff/me) where a 401 must NOT be treated as "this
// browser's session is over" -- a genuinely revoked account still signs out on its next real
// API call (TokenFilter), so nothing about the disabled-staff behaviour is lost by skipping it
// here.
export type AuthFetchOptions = {
    skipAuthRedirectOn401?: boolean;
    /**
     * Retry delay ceilings (ms), one entry per retry; full jitter is applied to each (see
     * `fetchWithRetryPolicy`). Absent: GETs use `DEFAULT_RETRY_DELAYS_MS`, every other method makes
     * a single attempt. `[]` explicitly disables retry, even for a GET. A non-GET must opt in
     * explicitly, and only when a replay cannot double-apply (the request carries an idempotency
     * key, or the endpoint is a verified idempotent upsert).
     */
    retryDelaysMs?: number[];
};

// Ceilings for retry n = 0, 1, 2 (exponential, capped at 4 s). The actual sleep is uniform in
// [0, ceiling] ("full jitter") so clients that failed together do not retry in lock-step. A shorter
// explicit array means fewer retries.
export const DEFAULT_RETRY_DELAYS_MS: number[] = [500, 1000, 2000];

const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([502, 503, 504]);

function isAbort(error: unknown, init: RequestInit): boolean {
    return init.signal?.aborted === true || (error instanceof Error && error.name === "AbortError");
}

function sleepWithJitter(ceilingMs: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, Math.random() * ceilingMs));
}

// Retries a `fetch()` rejection (offline, DNS, CORS; never a caller abort) and a 502/503/504
// response while `delaysMs` has entries left. Any other response (incl. 4xx and 500) is returned
// at once. On exhaustion a rejection is rethrown and a retryable response is returned for the
// caller's own `!ok` handling. Telemetry is the caller's job, once, after this settles.
export async function fetchWithRetryPolicy(url: string, init: RequestInit, delaysMs: number[]): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
        let response: Response;
        try {
            response = await fetch(url, init);
        } catch (error) {
            if (isAbort(error, init) || attempt >= delaysMs.length) throw error;
            await sleepWithJitter(delaysMs[attempt]);
            continue;
        }
        if (!RETRYABLE_STATUSES.has(response.status) || attempt >= delaysMs.length) return response;
        await sleepWithJitter(delaysMs[attempt]);
    }
}

/** POST /api/auth/staff/refresh and /api/auth/login (IC Crew): the access token keeps the login's field name. */
export type StaffRefreshResponse = {
    token: string;
    refreshToken: string;
    accessTokenExpiresAt: string;
};

/** The server refused the refresh token (401): the session is over and the user must sign in again. */
export class StaffSessionEndedError extends Error {
    constructor() {
        super("The staff session has ended");
        this.name = "StaffSessionEndedError";
    }
}

function isStaffRefreshResponse(value: unknown): value is StaffRefreshResponse {
    if (typeof value !== "object" || value === null) return false;
    const record = value as Record<string, unknown>; // narrowed from object for field checks
    return typeof record.token === "string" && record.token.length > 0
        && typeof record.refreshToken === "string" && record.refreshToken.length > 0;
}

let refreshInFlight: Promise<string> | null = null;

async function requestStaffRefresh(refreshToken: string): Promise<string> {
    const headers = new Headers({ "Content-Type": "application/json" });
    applyClientPlatform(headers);
    const response = await fetch(`${BASE_URL}/auth/staff/refresh`, {
        method: "POST",
        headers,
        body: JSON.stringify({ refreshToken }),
    });
    if (response.status === 401 || response.status === 403) {
        throw new StaffSessionEndedError();
    }
    if (!response.ok) {
        throw new Error(`Refresh failed with status ${response.status}`);
    }
    const body: unknown = await response.json();
    if (!isStaffRefreshResponse(body)) {
        throw new Error("Refresh response is missing its tokens");
    }
    setAuthToken(body.token);
    setRefreshToken(body.refreshToken);
    return body.token;
}

/**
 * IC Crew only. Trades the stored refresh token for a new access token. Parallel callers share one
 * request: the server rotates the refresh token, so a second concurrent call would present a token
 * that may already be replaced. Rejects with StaffSessionEndedError when the server refuses it, or
 * when there is no refresh token at all; any other rejection (offline, 5xx) leaves the session as is.
 */
export function refreshStaffAccessToken(): Promise<string> {
    if (refreshInFlight) return refreshInFlight;
    const refreshToken = getRefreshToken();
    if (refreshToken === null) {
        return Promise.reject(new StaffSessionEndedError());
    }
    refreshInFlight = requestStaffRefresh(refreshToken).finally(() => {
        refreshInFlight = null;
    });
    return refreshInFlight;
}

/** Drops both staff tokens. The refresh token exists only in IC Crew; elsewhere this is clearAuthToken. */
export function clearStaffSession(): void {
    clearAuthToken();
    clearRefreshToken();
}

function sendWithToken(
    url: string,
    init: RequestInit,
    token: string | null,
    retryDelaysMs: number[],
): Promise<Response> {
    const headers = new Headers(init?.headers);
    if (token) {
        headers.set("Authorization", "Bearer " + token);
    }
    applyClientPlatform(headers);
    return fetchWithRetryPolicy(url, { ...init, headers }, retryDelaysMs);
}

async function sendReportingNetworkErrors(
    url: string,
    init: RequestInit,
    token: string | null,
    retryDelaysMs: number[],
): Promise<Response> {
    try {
        return await sendWithToken(url, init, token, retryDelaysMs);
    } catch (error) {
        // Fire-and-forget: telemetry must never add latency to the caller's error path
        // (this wraps the order path). reportClientError swallows its own failures. Only
        // reported once, after every retry (if any) has already failed.
        void reportNetworkError(error, url, init?.method ?? "GET");
        throw new PreResponseNetworkError(error);
    }
}

// IC Crew: a 401 gets one refresh and one retry. Returns null when there is nothing to retry with
// (no refresh token, or the server refused it), and the caller signs out as before. If the token
// changed while this request was out, another request already refreshed: retry with that one.
async function retryAfterRefresh(
    url: string,
    init: RequestInit,
    sentToken: string | null,
    retryDelaysMs: number[],
): Promise<Response | null> {
    if (getRefreshToken() === null) return null;
    let token: string;
    try {
        const current = getAuthToken();
        token = current !== null && current !== sentToken ? current : await refreshStaffAccessToken();
    } catch (error) {
        if (error instanceof StaffSessionEndedError) return null;
        // Offline or a server fault: not a reason to sign anyone out.
        logger.warn("Could not refresh the staff session", error);
        throw new Error("Unauthorized");
    }
    return sendReportingNetworkErrors(url, init, token, retryDelaysMs);
}

export async function authFetch(
    url: string,
    headersWithoutAuth: RequestInit,
    options?: AuthFetchOptions
): Promise<Response> {
    const token = getAuthToken();

    const method = headersWithoutAuth?.method ?? "GET";
    const retryDelaysMs = options?.retryDelaysMs
        ?? (method.toUpperCase() === "GET" ? DEFAULT_RETRY_DELAYS_MS : []);

    let response = await sendReportingNetworkErrors(url, headersWithoutAuth, token, retryDelaysMs);
    if (response.status === 401) {
        response = (await retryAfterRefresh(url, headersWithoutAuth, token, retryDelaysMs)) ?? response;
    }

    void reportIfServerError(response, url, method);

    if (response.status === 401) {
        logger.warn("Unauthorized");
        if (!options?.skipAuthRedirectOn401) {
            clearStaffSession();
            window.location.href = "/auth";
        }
        return Promise.reject(new Error("Unauthorized"));
    }

    return response;
}
