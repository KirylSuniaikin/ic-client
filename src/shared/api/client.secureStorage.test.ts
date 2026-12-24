import { jest, describe, it, expect, beforeEach, afterEach, beforeAll } from "@jest/globals";

jest.mock("./telemetry");

jest.mock("../platform/kitchenShell", () => ({ isKitchenShell: () => true }));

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

import { authFetch } from "./client";
import { getAuthToken, initAuthTokenStorage, resetAuthTokenStorageForTests } from "../auth/authToken";

describe("authFetch in secure mode", () => {
    let mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    let savedFetch: typeof globalThis.fetch;

    beforeAll(() => {
        Object.defineProperty(window, "location", { writable: true, configurable: true, value: { href: "" } });
        jest.spyOn(console, "warn").mockImplementation(() => undefined);
        jest.spyOn(console, "error").mockImplementation(() => undefined);
    });

    beforeEach(async () => {
        savedFetch = global.fetch;
        mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
        // Cast: jest.Mock is a superset of the fetch signature.
        global.fetch = mockFetch as typeof fetch;
        localStorage.clear();
        resetAuthTokenStorageForTests();
        mockKeys.mockReset().mockResolvedValue({ value: ["jwt_token"] });
        mockGet.mockReset().mockResolvedValue({ value: "cached-token" });
        mockSet.mockReset().mockResolvedValue({ value: true });
        mockRemove.mockReset().mockResolvedValue({ value: true });
        await initAuthTokenStorage();
    });

    afterEach(() => {
        global.fetch = savedFetch;
    });

    it("sends the cached token as the Bearer header", async () => {
        mockFetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
        await authFetch("https://example.com/api/x", { method: "GET" });
        const [, init] = mockFetch.mock.calls[0] as [RequestInfo, RequestInit];
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer cached-token");
    });

    it("clears the cache and removes the plugin key on a 401", async () => {
        mockFetch.mockResolvedValueOnce(new Response(null, { status: 401 }));
        await expect(authFetch("https://example.com/api/x", { method: "GET" })).rejects.toThrow("Unauthorized");
        expect(getAuthToken()).toBeNull();
        expect(mockRemove).toHaveBeenCalledWith({ key: "jwt_token" });
    });
});
