import { jest, describe, it, expect, beforeEach, afterEach, beforeAll } from "@jest/globals";

jest.mock("./telemetry");

let mockCrew = true;
jest.mock("../platform/kitchenShell", () => ({ isKitchenShell: () => false }));
jest.mock("../platform/crewShell", () => ({ isCrewShell: () => mockCrew }));

const mockKeys = jest.fn<Promise<{ value: string[] }>, []>();
const mockGet = jest.fn<Promise<{ value: string }>, [{ key: string }]>();
const mockSet = jest.fn<Promise<{ value: boolean }>, [{ key: string; value: string }]>();
const mockRemove = jest.fn<Promise<{ value: boolean }>, [{ key: string }]>();
jest.mock("capacitor-secure-storage-plugin", () => ({
    SecureStoragePlugin: {
        keys: () => mockKeys(),
        get: (o: { key: string }) => mockGet(o),
        set: (o: { key: string; value: string }) => mockSet(o),
        remove: (o: { key: string }) => mockRemove(o),
    },
}));

import { authFetch, BASE_URL, refreshStaffAccessToken, StaffSessionEndedError } from "./client";
import {
    getAuthToken,
    getRefreshToken,
    initAuthTokenStorage,
    REFRESH_TOKEN_STORAGE_KEY,
    resetAuthTokenStorageForTests,
} from "../auth/authToken";

const REFRESH_URL = `${BASE_URL}/auth/staff/refresh`;
const API_URL = "https://example.com/api/x";

function json(body: unknown, status: number = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function refreshed(n: number): Response {
    return json({ token: `access-${n}`, refreshToken: `refresh-${n}`, accessTokenExpiresAt: "2026-12-22T12:00:00Z" });
}

function bearer(call: [RequestInfo | URL, RequestInit?]): string | null {
    return new Headers(call[1]?.headers).get("Authorization");
}

describe("authFetch with an IC Crew refresh token", () => {
    let mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    let savedFetch: typeof globalThis.fetch;

    const apiCalls = (): [RequestInfo | URL, RequestInit?][] =>
        mockFetch.mock.calls.filter((c) => c[0] !== REFRESH_URL);
    const refreshCalls = (): [RequestInfo | URL, RequestInit?][] =>
        mockFetch.mock.calls.filter((c) => c[0] === REFRESH_URL);

    beforeAll(() => {
        jest.spyOn(console, "warn").mockImplementation(() => undefined);
        jest.spyOn(console, "error").mockImplementation(() => undefined);
    });

    beforeEach(async () => {
        Object.defineProperty(window, "location", { writable: true, configurable: true, value: { href: "" } });
        savedFetch = global.fetch;
        mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
        // Cast: jest.Mock is a superset of the fetch signature.
        global.fetch = mockFetch as typeof fetch;
        mockCrew = true;
        localStorage.clear();
        resetAuthTokenStorageForTests();
        mockKeys.mockReset().mockResolvedValue({ value: ["jwt_token", REFRESH_TOKEN_STORAGE_KEY] });
        mockGet.mockReset().mockImplementation(({ key }) =>
            Promise.resolve({ value: key === REFRESH_TOKEN_STORAGE_KEY ? "refresh-0" : "access-0" }));
        mockSet.mockReset().mockResolvedValue({ value: true });
        mockRemove.mockReset().mockResolvedValue({ value: true });
        await initAuthTokenStorage();
    });

    afterEach(() => {
        global.fetch = savedFetch;
    });

    it("loads the refresh token from secure storage", () => {
        expect(getRefreshToken()).toBe("refresh-0");
    });

    it("refreshes on a 401, stores both new tokens and retries once with the new access token", async () => {
        mockFetch.mockImplementation((url) => Promise.resolve(
            url === REFRESH_URL ? refreshed(1) : new Response(null, { status: apiCalls().length === 1 ? 401 : 200 })));

        const res = await authFetch(API_URL, { method: "POST", body: "{}" });

        expect(res.status).toBe(200);
        expect(refreshCalls()).toHaveLength(1);
        expect(JSON.parse(String(refreshCalls()[0][1]?.body))).toEqual({ refreshToken: "refresh-0" });
        expect(apiCalls().map(bearer)).toEqual(["Bearer access-0", "Bearer access-1"]);
        expect(apiCalls()[1][1]?.body).toBe("{}");
        expect(getAuthToken()).toBe("access-1");
        expect(getRefreshToken()).toBe("refresh-1");
        expect(mockSet).toHaveBeenCalledWith({ key: "jwt_token", value: "access-1" });
        expect(mockSet).toHaveBeenCalledWith({ key: REFRESH_TOKEN_STORAGE_KEY, value: "refresh-1" });
    });

    it("shares one in-flight refresh between parallel requests", async () => {
        let releaseRefresh: (r: Response) => void = () => undefined;
        mockFetch.mockImplementation((url, init) => {
            if (url === REFRESH_URL) {
                return new Promise<Response>((resolve) => { releaseRefresh = resolve; });
            }
            const auth = new Headers(init?.headers).get("Authorization");
            return Promise.resolve(new Response(null, { status: auth === "Bearer access-0" ? 401 : 200 }));
        });

        const pending = [
            authFetch(API_URL, { method: "GET" }),
            authFetch(API_URL, { method: "GET" }),
            authFetch(API_URL, { method: "GET" }),
        ];
        await new Promise((r) => setTimeout(r, 0));
        releaseRefresh(refreshed(1));
        const results = await Promise.all(pending);

        expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
        expect(refreshCalls()).toHaveLength(1);
        expect(apiCalls().filter((c) => bearer(c) === "Bearer access-1")).toHaveLength(3);
    });

    it("does not refresh again when the retry is also refused, and signs out", async () => {
        mockFetch.mockImplementation((url) =>
            Promise.resolve(url === REFRESH_URL ? refreshed(1) : new Response(null, { status: 401 })));

        await expect(authFetch(API_URL, { method: "GET" })).rejects.toThrow("Unauthorized");

        expect(refreshCalls()).toHaveLength(1);
        expect(apiCalls()).toHaveLength(2);
        expect(getAuthToken()).toBeNull();
        expect(getRefreshToken()).toBeNull();
        expect(window.location.href).toBe("/auth");
    });

    it("signs out when the server refuses the refresh token", async () => {
        mockFetch.mockImplementation((url) =>
            Promise.resolve(new Response(null, { status: 401 })));

        await expect(authFetch(API_URL, { method: "GET" })).rejects.toThrow("Unauthorized");

        expect(refreshCalls()).toHaveLength(1);
        expect(apiCalls()).toHaveLength(1);
        expect(getAuthToken()).toBeNull();
        expect(getRefreshToken()).toBeNull();
        expect(mockRemove).toHaveBeenCalledWith({ key: "jwt_token" });
        expect(mockRemove).toHaveBeenCalledWith({ key: REFRESH_TOKEN_STORAGE_KEY });
        expect(window.location.href).toBe("/auth");
    });

    it("keeps the session when the refresh cannot reach the server", async () => {
        mockFetch.mockImplementation((url) => url === REFRESH_URL
            ? Promise.reject(new TypeError("Failed to fetch"))
            : Promise.resolve(new Response(null, { status: 401 })));

        await expect(authFetch(API_URL, { method: "GET" })).rejects.toThrow("Unauthorized");

        expect(getAuthToken()).toBe("access-0");
        expect(getRefreshToken()).toBe("refresh-0");
        expect(window.location.href).toBe("");
    });

    it("leaves the session alone on skipAuthRedirectOn401 when the refresh is refused", async () => {
        mockFetch.mockResolvedValue(new Response(null, { status: 401 }));

        await expect(authFetch(API_URL, { method: "GET" }, { skipAuthRedirectOn401: true })).rejects.toThrow("Unauthorized");

        expect(refreshCalls()).toHaveLength(1);
        expect(window.location.href).toBe("");
    });

    it("rejects a refresh with StaffSessionEndedError when no refresh token is held", async () => {
        mockFetch.mockResolvedValue(new Response(null, { status: 401 }));
        await authFetch(API_URL, { method: "GET" }).catch(() => undefined);
        mockFetch.mockClear();

        await expect(refreshStaffAccessToken()).rejects.toBeInstanceOf(StaffSessionEndedError);
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("never refreshes outside IC Crew", async () => {
        mockCrew = false;
        mockFetch.mockResolvedValue(new Response(null, { status: 401 }));

        await expect(authFetch(API_URL, { method: "GET" })).rejects.toThrow("Unauthorized");

        expect(refreshCalls()).toHaveLength(0);
        expect(window.location.href).toBe("/auth");
    });
});
