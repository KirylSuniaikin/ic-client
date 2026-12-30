import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, act } from "@testing-library/react";
import { KitchenShellGates } from "./KitchenShellGates";
import { getAuthToken, initAuthTokenStorage, resetAuthTokenStorageForTests } from "../../../shared/auth/authToken";

jest.mock("../../../shared/platform/kitchenShell", () => ({ isKitchenShell: () => true }));
jest.mock("../../auth/context/AuthProvider", () => ({
    useAuth: () => ({ role: "MANAGER", logout: () => undefined }),
}));
jest.mock("../../../shared/api/appVersion", () => ({
    fetchAppVersionStatus: () =>
        Promise.resolve({ status: "OK", latestVersion: null, minSupportedVersion: null, storeUrl: null, iosStoreUrl: null, whatsNew: [] }),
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

describe("KitchenShellGates with secure storage", () => {
    beforeEach(async () => {
        localStorage.clear();
        resetAuthTokenStorageForTests();
        mockKeys.mockReset().mockResolvedValue({ value: ["jwt_token"] });
        mockGet.mockReset().mockResolvedValue({ value: "tok" });
        mockSet.mockReset().mockResolvedValue({ value: true });
        mockRemove.mockReset().mockResolvedValue({ value: true });
        await initAuthTokenStorage();
    });

    it("a blocked role clears the secure token and removes the plugin key", async () => {
        expect(getAuthToken()).toBe("tok");
        await act(async () => {
            render(
                <KitchenShellGates>
                    <div>board</div>
                </KitchenShellGates>
            );
        });
        expect(getAuthToken()).toBeNull();
        expect(mockRemove).toHaveBeenCalledWith({ key: "jwt_token" });
    });
});
