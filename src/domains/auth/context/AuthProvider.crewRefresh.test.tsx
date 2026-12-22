import React from "react";
import { render, screen, waitFor, act } from "@testing-library/react";
import { jest, describe, it, expect, beforeEach, afterEach, beforeAll } from "@jest/globals";
import type { CurrentStaffTO } from "../../management/staff/types";

jest.mock("../../../shared/api/telemetry");
jest.mock("../../../shared/platform/kitchenShell", () => ({ isKitchenShell: () => false }));
jest.mock("../../../shared/platform/crewShell", () => ({ isCrewShell: () => true }));

const MOCK_HOUR_S = 3600;
function mockClaimsFor(token: string): Record<string, unknown> {
    const now = Math.floor(Date.now() / 1000);
    return {
        exp: token === "expired-access" ? now - MOCK_HOUR_S : now + MOCK_HOUR_S,
        sub: token === "expired-access" ? "old.claims" : "sara",
        role: "COOK",
        userId: 7,
        branchId: "b1",
    };
}
jest.mock("jwt-decode", () => ({
    jwtDecode: (token: string) => mockClaimsFor(token),
}));

const mockGetCurrentStaff = jest.fn<Promise<CurrentStaffTO>, []>();
const mockLogoutStaffSession = jest.fn<Promise<void>, [string, string | null]>();
jest.mock("../../../shared/api/management", () => ({
    getCurrentStaff: () => mockGetCurrentStaff(),
    logoutStaffSession: (t: string, d: string | null) => mockLogoutStaffSession(t, d),
}));

const mockUnregisterDevice = jest.fn<Promise<void>, [{ removeOnServer: boolean }]>();
jest.mock("../../../shared/platform/crewPush", () => ({
    unregisterCrewPushDevice: (o: { removeOnServer: boolean }) => mockUnregisterDevice(o),
    getRegisteredDeviceToken: () => "fcm-token",
}));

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

import { AuthProvider, STAFF_LOGOUT_CLEANUP_TIMEOUT_MS, useAuth } from "./AuthProvider";
import {
    getAuthToken,
    getRefreshToken,
    initAuthTokenStorage,
    REFRESH_TOKEN_STORAGE_KEY,
    resetAuthTokenStorageForTests,
} from "../../../shared/auth/authToken";

function Probe(): React.JSX.Element {
    const { username, isAuthLoading, logout, login } = useAuth();
    return (
        <div>
            <span data-testid="username">{username ?? ""}</span>
            <span data-testid="loading">{String(isAuthLoading)}</span>
            <button onClick={logout}>logout</button>
            <button onClick={() => login("fresh-access", "fresh-refresh")}>login</button>
        </div>
    );
}

function renderProvider(): void {
    render(
        <AuthProvider>
            <Probe />
        </AuthProvider>
    );
}

async function startWith(accessToken: string | null, refreshToken: string | null): Promise<void> {
    const stored: Record<string, string> = {};
    if (accessToken) stored.jwt_token = accessToken;
    if (refreshToken) stored[REFRESH_TOKEN_STORAGE_KEY] = refreshToken;
    mockKeys.mockResolvedValue({ value: Object.keys(stored) });
    mockGet.mockImplementation(({ key }) => Promise.resolve({ value: stored[key] }));
    await initAuthTokenStorage();
}

describe("AuthProvider in IC Crew", () => {
    let mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
    let savedFetch: typeof globalThis.fetch;

    beforeAll(() => {
        jest.spyOn(console, "warn").mockImplementation(() => undefined);
        jest.spyOn(console, "error").mockImplementation(() => undefined);
    });

    beforeEach(() => {
        Object.defineProperty(window, "location", { writable: true, configurable: true, value: { href: "" } });
        savedFetch = global.fetch;
        mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
        // Cast: jest.Mock is a superset of the fetch signature.
        global.fetch = mockFetch as typeof fetch;
        localStorage.clear();
        resetAuthTokenStorageForTests();
        mockKeys.mockReset();
        mockGet.mockReset();
        mockSet.mockReset().mockResolvedValue({ value: true });
        mockRemove.mockReset().mockResolvedValue({ value: true });
        mockGetCurrentStaff.mockReset().mockRejectedValue(new Error("offline"));
        mockLogoutStaffSession.mockReset().mockResolvedValue(undefined);
        mockUnregisterDevice.mockReset().mockResolvedValue(undefined);
    });

    afterEach(() => {
        global.fetch = savedFetch;
        jest.useRealTimers();
    });

    it("renews an access token that expired while the app was closed", async () => {
        await startWith("expired-access", "refresh-0");
        mockFetch.mockResolvedValue(new Response(
            JSON.stringify({ token: "new-access", refreshToken: "refresh-1", accessTokenExpiresAt: "2026-12-22T12:00:00Z" }),
            { status: 200 }));

        renderProvider();

        await waitFor(() => expect(screen.getByTestId("username").textContent).toBe("sara"));
        expect(screen.getByTestId("loading").textContent).toBe("false");
        expect(getAuthToken()).toBe("new-access");
        expect(getRefreshToken()).toBe("refresh-1");
    });

    it("signs out at start-up when the server refuses the refresh token", async () => {
        await startWith("expired-access", "refresh-0");
        mockFetch.mockResolvedValue(new Response(null, { status: 401 }));

        renderProvider();

        await waitFor(() => expect(screen.getByTestId("loading").textContent).toBe("false"));
        expect(screen.getByTestId("username").textContent).toBe("");
        expect(getAuthToken()).toBeNull();
        expect(getRefreshToken()).toBeNull();
    });

    it("stays signed in on the expired token when the refresh cannot reach the server", async () => {
        await startWith("expired-access", "refresh-0");
        mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));

        renderProvider();

        await waitFor(() => expect(screen.getByTestId("username").textContent).toBe("old.claims"));
        expect(getRefreshToken()).toBe("refresh-0");
    });

    it("stores the refresh token from the login response", async () => {
        await startWith(null, null);
        renderProvider();
        await waitFor(() => expect(screen.getByTestId("loading").textContent).toBe("false"));

        await act(async () => {
            screen.getByText("login").click();
        });

        expect(getRefreshToken()).toBe("fresh-refresh");
        expect(mockSet).toHaveBeenCalledWith({ key: REFRESH_TOKEN_STORAGE_KEY, value: "fresh-refresh" });
    });

    it("on logout sends the refresh and device tokens to the staff logout, then clears both", async () => {
        await startWith("valid-access", "refresh-0");
        renderProvider();
        await waitFor(() => expect(screen.getByTestId("username").textContent).toBe("sara"));

        await act(async () => {
            screen.getByText("logout").click();
        });

        await waitFor(() => expect(window.location.href).toBe("/auth"));
        expect(mockLogoutStaffSession).toHaveBeenCalledWith("refresh-0", "fcm-token");
        expect(mockUnregisterDevice).toHaveBeenCalledWith({ removeOnServer: false });
        expect(getAuthToken()).toBeNull();
        expect(getRefreshToken()).toBeNull();
    });

    it("on logout of a 1.0.0 session (no refresh token) deletes the device token with the access token", async () => {
        await startWith("valid-access", null);
        renderProvider();
        await waitFor(() => expect(screen.getByTestId("username").textContent).toBe("sara"));

        await act(async () => {
            screen.getByText("logout").click();
        });

        await waitFor(() => expect(window.location.href).toBe("/auth"));
        expect(mockLogoutStaffSession).not.toHaveBeenCalled();
        expect(mockUnregisterDevice).toHaveBeenCalledWith({ removeOnServer: true });
    });

    it("does not let a hanging server keep anyone signed in", async () => {
        await startWith("valid-access", "refresh-0");
        renderProvider();
        await waitFor(() => expect(screen.getByTestId("username").textContent).toBe("sara"));
        jest.useFakeTimers();
        mockLogoutStaffSession.mockReturnValue(new Promise<void>(() => undefined));

        await act(async () => {
            screen.getByText("logout").click();
        });
        expect(window.location.href).toBe("");
        await act(async () => {
            jest.advanceTimersByTime(STAFF_LOGOUT_CLEANUP_TIMEOUT_MS);
        });

        expect(window.location.href).toBe("/auth");
        expect(getAuthToken()).toBeNull();
    });
});
