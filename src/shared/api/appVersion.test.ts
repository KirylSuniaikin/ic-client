import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { fetchAppVersionStatus, AppVersionCheckError, APP_VERSION_HEADER } from "./appVersion";
import { BASE_URL } from "./client";
import { KITCHEN_APP_VERSION } from "../platform/kitchenApp";

const originalFetch = global.fetch;
const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();

function jsonResponse(body: unknown, ok = true, status = 200): Response {
    return { ok, status, json: async () => body } as unknown as Response; // minimal Response stub
}

beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch; // jest mock stands in for fetch
});

afterEach(() => {
    global.fetch = originalFetch;
});

describe("fetchAppVersionStatus", () => {
    it("sends platform and version headers and no Authorization", async () => {
        fetchMock.mockResolvedValue(
            jsonResponse({ status: "OK", latestVersion: null, minSupportedVersion: null, storeUrl: null })
        );

        await fetchAppVersionStatus();

        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe(`${BASE_URL}/app-version`);
        const headers = new Headers(init.headers);
        expect(headers.get("X-Client-Platform")).toBe("kitchen");
        expect(headers.get(APP_VERSION_HEADER)).toBe(KITCHEN_APP_VERSION);
        expect(headers.has("Authorization")).toBe(false);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("parses an ok response", async () => {
        fetchMock.mockResolvedValue(
            jsonResponse({
                status: "UPDATE_REQUIRED",
                latestVersion: "2.0.0",
                minSupportedVersion: "1.5.0",
                storeUrl: "https://play.google.com/x",
            })
        );

        await expect(fetchAppVersionStatus()).resolves.toEqual({
            status: "UPDATE_REQUIRED",
            latestVersion: "2.0.0",
            minSupportedVersion: "1.5.0",
            storeUrl: "https://play.google.com/x",
        });
    });

    it("throws AppVersionCheckError on a non-ok response", async () => {
        fetchMock.mockResolvedValue(jsonResponse({}, false, 500));
        await expect(fetchAppVersionStatus()).rejects.toBeInstanceOf(AppVersionCheckError);
    });

    it("throws on an unknown status", async () => {
        fetchMock.mockResolvedValue(jsonResponse({ status: "WAT" }));
        await expect(fetchAppVersionStatus()).rejects.toBeInstanceOf(AppVersionCheckError);
    });

    it("throws on a non-object body and a non-string field", async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(null));
        await expect(fetchAppVersionStatus()).rejects.toBeInstanceOf(AppVersionCheckError);
        fetchMock.mockResolvedValueOnce(jsonResponse({ status: "OK", storeUrl: 5 }));
        await expect(fetchAppVersionStatus()).rejects.toBeInstanceOf(AppVersionCheckError);
    });

    it("throws AppVersionCheckError when the body is not JSON", async () => {
        fetchMock.mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => {
                throw new SyntaxError("bad json");
            },
        } as unknown as Response); // minimal Response stub
        await expect(fetchAppVersionStatus()).rejects.toBeInstanceOf(AppVersionCheckError);
    });

    it("propagates a network rejection", async () => {
        const failure = new TypeError("Failed to fetch");
        fetchMock.mockRejectedValue(failure);
        await expect(fetchAppVersionStatus()).rejects.toBe(failure);
    });
});
