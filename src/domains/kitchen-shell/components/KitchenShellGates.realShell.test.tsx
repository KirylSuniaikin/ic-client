import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, act } from "@testing-library/react";
import { KitchenShellGates } from "./KitchenShellGates";
import type { AppVersionStatusResponse } from "../../../shared/api/appVersion";

// Uses the REAL isKitchenShell helper so the gate cannot silently key off Capacitor alone.
let mockIsNativePlatform = false;
const mockLogout = jest.fn();
const mockFetchStatus =jest.fn<Promise<AppVersionStatusResponse>, []>();

jest.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: () => mockIsNativePlatform },
}));
jest.mock("../../auth/context/AuthProvider", () => ({
    useAuth: () => ({ role: "OWNER", logout: mockLogout }),
}));
jest.mock("../../../shared/api/appVersion", () => ({
    fetchAppVersionStatus: () => mockFetchStatus(),
}));

const originalLocation = window.location;

function setHostname(hostname: string): void {
    Object.defineProperty(window, "location", {
        writable: true,
        configurable: true,
        value: { hostname },
    });
}

async function renderGates(): Promise<void> {
    await act(async () => {
        render(
            <KitchenShellGates>
                <div>board</div>
            </KitchenShellGates>
        );
    });
}

beforeEach(() => {
    mockFetchStatus.mockReset();
    mockFetchStatus.mockResolvedValue({
        status: "OK",
        latestVersion: null,
        minSupportedVersion: null,
        storeUrl: null,
        iosStoreUrl: null,
        whatsNew: [],
    });
    localStorage.clear();
    localStorage.setItem("jwt_token", "t");
});

afterEach(() => {
    Object.defineProperty(window, "location", {
        writable: true,
        configurable: true,
        value: originalLocation,
    });
    mockIsNativePlatform = false;
});

describe("KitchenShellGates with the real isKitchenShell helper", () => {
    it.each([
        ["web", false, "localhost"],
        ["legacy APK", true, "ic-pizza.com"],
    ])("is inert on %s: children render, no network call, token kept", async (_name, native, host) => {
        mockIsNativePlatform = native;
        setHostname(host);
        await renderGates();

        expect(screen.getByText("board")).toBeTruthy();
        expect(mockFetchStatus).not.toHaveBeenCalled();
        expect(localStorage.getItem("jwt_token")).toBe("t");
    });

    it("mounts the gates in the Kitchen shell (native, kitchen.ic-pizza.com)", async () => {
        mockIsNativePlatform = true;
        setHostname("kitchen.ic-pizza.com");
        await renderGates();

        expect(screen.getByTestId("workstation-only-screen")).toBeTruthy();
        expect(screen.queryByText("board")).toBeNull();
        expect(mockFetchStatus).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem("jwt_token")).toBeNull();
    });
});
