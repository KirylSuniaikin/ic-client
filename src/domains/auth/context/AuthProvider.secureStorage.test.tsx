import React from "react";
import { render, screen, waitFor, act } from "@testing-library/react";
import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import type { CurrentStaffTO } from "../../management/staff/types";

jest.mock("../../../shared/platform/kitchenShell", () => ({ isKitchenShell: () => true }));

const mockJwtDecode = jest.fn<Record<string, unknown>, [string]>();
jest.mock("jwt-decode", () => ({
    jwtDecode: (token: string) => mockJwtDecode(token),
}));

const mockGetCurrentStaff = jest.fn<Promise<CurrentStaffTO>, []>();
jest.mock("../../../shared/api/management", () => ({
    getCurrentStaff: () => mockGetCurrentStaff(),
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

import { AuthProvider, useAuth } from "./AuthProvider";
import { getAuthToken, initAuthTokenStorage, resetAuthTokenStorageForTests } from "../../../shared/auth/authToken";

function Probe(): React.JSX.Element {
    const { username, role, logout } = useAuth();
    return (
        <div>
            <span data-testid="username">{username ?? ""}</span>
            <span data-testid="role">{role ?? ""}</span>
            <button onClick={logout}>logout</button>
        </div>
    );
}

describe("AuthProvider in secure mode", () => {
    beforeAll(() => {
        Object.defineProperty(window, "location", { writable: true, configurable: true, value: { href: "" } });
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        localStorage.clear();
        resetAuthTokenStorageForTests();
        mockKeys.mockReset().mockResolvedValue({ value: ["jwt_token"] });
        mockGet.mockReset().mockResolvedValue({ value: "a.b.c" });
        mockSet.mockReset().mockResolvedValue({ value: true });
        mockRemove.mockReset().mockResolvedValue({ value: true });
        mockJwtDecode.mockReturnValue({
            exp: Math.floor(Date.now() / 1000) + 3600,
            sub: "ws.kitchen",
            role: "WORKSTATION",
            userId: 9,
            branchId: "b1",
        });
        mockGetCurrentStaff.mockRejectedValue(new Error("offline"));
        await initAuthTokenStorage();
    });

    it("derives identity from the cached token without touching localStorage, and logout clears it", async () => {
        const getItem = jest.spyOn(Storage.prototype, "getItem");
        render(
            <AuthProvider>
                <Probe />
            </AuthProvider>
        );
        await waitFor(() => expect(screen.getByTestId("username").textContent).toBe("ws.kitchen"));
        expect(mockJwtDecode).toHaveBeenCalledWith("a.b.c");
        expect(getItem).not.toHaveBeenCalledWith("jwt_token");
        getItem.mockRestore();

        await act(async () => {
            screen.getByText("logout").click();
        });
        expect(getAuthToken()).toBeNull();
        expect(mockRemove).toHaveBeenCalledWith({ key: "jwt_token" });
    });
});
