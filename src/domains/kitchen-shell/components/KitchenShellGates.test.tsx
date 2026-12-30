import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { KitchenShellGates } from "./KitchenShellGates";
import type { AppVersionStatusResponse } from "../../../shared/api/appVersion";
import { resetUpdatePromptDismissal } from "./UpdateAvailablePrompt";

let mockInShell = false;
let mockRole: string | null = null;
const mockLogout = jest.fn<void, []>();
const mockFetchStatus = jest.fn<Promise<AppVersionStatusResponse>, []>();
const mountSpy = jest.fn<void, []>();

jest.mock("../../../shared/platform/kitchenShell", () => ({
    isKitchenShell: () => mockInShell,
}));
jest.mock("../../auth/context/AuthProvider", () => ({
    useAuth: () => ({ role: mockRole, logout: mockLogout }),
}));
jest.mock("../../../shared/api/appVersion", () => ({
    fetchAppVersionStatus: () => mockFetchStatus(),
}));

function Child(): React.JSX.Element {
    React.useEffect(() => {
        mountSpy();
    }, []);
    return <div>board</div>;
}

const ok: AppVersionStatusResponse = { status: "OK", latestVersion: null, minSupportedVersion: null, storeUrl: null, iosStoreUrl: null, whatsNew: [] };

async function renderGates(): Promise<void> {
    await act(async () => {
        render(
            <KitchenShellGates>
                <Child />
            </KitchenShellGates>
        );
    });
}

beforeEach(() => {
    mockInShell = false;
    mockRole = null;
    mockLogout.mockReset();
    mockFetchStatus.mockReset();
    mockFetchStatus.mockResolvedValue(ok);
    mountSpy.mockReset();
    localStorage.clear();
});

describe("KitchenShellGates", () => {
    it("renders children and makes no network call outside the shell (web and legacy APK)", async () => {
        // The helper returns false for both; the legacy-APK case is pinned in kitchenShell.test.ts.
        mockRole = "OWNER";
        localStorage.setItem("jwt_token", "t");
        await renderGates();

        expect(screen.getByText("board")).toBeTruthy();
        expect(mockFetchStatus).not.toHaveBeenCalled();
        expect(localStorage.getItem("jwt_token")).toBe("t");
    });

    it.each(["COOK", "MANAGER", "SUPER_MANAGER", "OWNER"])(
        "blocks %s in the shell, unmounts children and removes the token",
        async (role) => {
            mockInShell = true;
            mockRole = role;
            localStorage.setItem("jwt_token", "t");
            await renderGates();

            expect(screen.getByTestId("workstation-only-screen")).toBeTruthy();
            expect(screen.queryByText("board")).toBeNull();
            expect(mountSpy).not.toHaveBeenCalled();
            expect(localStorage.getItem("jwt_token")).toBeNull();
        }
    );

    it.each(["WORKSTATION", null])("renders children for role %p in the shell", async (role) => {
        mockInShell = true;
        mockRole = role;
        localStorage.setItem("jwt_token", "t");
        await renderGates();

        expect(screen.getByText("board")).toBeTruthy();
        expect(localStorage.getItem("jwt_token")).toBe("t");
    });

    it("Back to sign in calls logout", async () => {
        mockInShell = true;
        mockRole = "COOK";
        await renderGates();

        fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
        expect(mockLogout).toHaveBeenCalledTimes(1);
    });

    it("shows the update screen for UPDATE_REQUIRED", async () => {
        mockInShell = true;
        mockRole = "WORKSTATION";
        mockFetchStatus.mockResolvedValue({
            status: "UPDATE_REQUIRED",
            latestVersion: "2.0.0",
            minSupportedVersion: "1.5.0",
            storeUrl: null,
            iosStoreUrl: null, whatsNew: [],
        });
        await renderGates();

        expect(screen.getByTestId("update-required-screen")).toBeTruthy();
        expect(screen.getByText("Version 2.0.0 · required")).toBeTruthy();
        expect(screen.queryByText("board")).toBeNull();
    });

    it("does not block on UPDATE_AVAILABLE and offers the update", async () => {
        resetUpdatePromptDismissal();
        mockInShell = true;
        mockRole = "WORKSTATION";
        mockFetchStatus.mockResolvedValue({
            ...ok,
            status: "UPDATE_AVAILABLE",
            latestVersion: "1.1.0",
            storeUrl: "https://play.google.com/store/apps/details?id=com.ic.kitchen",
        });
        await renderGates();

        expect(screen.getByText("board")).toBeTruthy();
        expect(screen.getByTestId("update-available-prompt")).toBeTruthy();
        expect(screen.getByRole("link", { name: "Update" }).getAttribute("href")).toBe(
            "https://play.google.com/store/apps/details?id=com.ic.kitchen"
        );
    });

    it("shows no update prompt when the version is current", async () => {
        resetUpdatePromptDismissal();
        mockInShell = true;
        mockRole = "WORKSTATION";
        mockFetchStatus.mockResolvedValue(ok);
        await renderGates();

        expect(screen.getByText("board")).toBeTruthy();
        expect(screen.queryByTestId("update-available-prompt")).toBeNull();
    });

    it("shows the blocking screen, not the prompt, for UPDATE_REQUIRED", async () => {
        resetUpdatePromptDismissal();
        mockInShell = true;
        mockRole = "WORKSTATION";
        mockFetchStatus.mockResolvedValue({ ...ok, status: "UPDATE_REQUIRED", latestVersion: "2.0.0", minSupportedVersion: "1.5.0" });
        await renderGates();

        expect(screen.getByTestId("update-required-screen")).toBeTruthy();
        expect(screen.queryByTestId("update-available-prompt")).toBeNull();
    });

    it("fails open when the version check fails", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
        mockInShell = true;
        mockRole = "WORKSTATION";
        mockFetchStatus.mockRejectedValue(new Error("offline"));
        await renderGates();

        expect(screen.getByText("board")).toBeTruthy();
        warn.mockRestore();
    });
});
