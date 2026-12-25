import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { resetUpdatePromptDismissal, UpdateAvailablePrompt } from "./UpdateAvailablePrompt";
import { KITCHEN_SHELL_COPY } from "../copy";

let mockShell: "kitchen" | "crew" = "kitchen";
jest.mock("../../../shared/platform/staffShell", () => ({
    getStaffShell: () => mockShell,
}));

const PLAY = "https://play.google.com/store/apps/details?id=com.ic.crew";

beforeEach(() => {
    mockShell = "kitchen";
    resetUpdatePromptDismissal();
});

describe("UpdateAvailablePrompt", () => {
    it("says a new version is out and links Update to the store", () => {
        render(<UpdateAvailablePrompt latestVersion="1.1.1" storeUrl={PLAY} />);

        expect(screen.getByText("A new version is available")).toBeTruthy();
        expect(screen.getByText(/New version: 1\.1\.1\./)).toBeTruthy();
        const update = screen.getByRole("link", { name: "Update" });
        expect(update.getAttribute("href")).toBe(PLAY);
        expect(update.getAttribute("rel")).toBe("noopener noreferrer");
        expect(screen.getByRole("button", { name: "Later" })).toBeTruthy();
    });

    it("names the app it runs in", () => {
        mockShell = "crew";
        render(<UpdateAvailablePrompt latestVersion="1.1.1" storeUrl={PLAY} />);

        expect(screen.getByText(new RegExp(KITCHEN_SHELL_COPY.updateAvailable.crewBody))).toBeTruthy();
    });

    it.each([null, "", "http://play.google.com/x", "javascript:alert(1)"])(
        "hides Update and keeps Later when the store link is %p",
        (storeUrl) => {
            render(<UpdateAvailablePrompt latestVersion="1.1.1" storeUrl={storeUrl} />);

            expect(screen.queryByRole("link")).toBeNull();
            expect(screen.getByRole("button", { name: "Later" })).toBeTruthy();
        }
    );

    it("goes away on Later and stays away when shown again for the same version", () => {
        const first = render(<UpdateAvailablePrompt latestVersion="1.1.1" storeUrl={PLAY} />);
        fireEvent.click(screen.getByRole("button", { name: "Later" }));
        expect(screen.queryByTestId("update-available-prompt")).toBeNull();
        first.unmount();

        render(<UpdateAvailablePrompt latestVersion="1.1.1" storeUrl={PLAY} />);
        expect(screen.queryByTestId("update-available-prompt")).toBeNull();
    });

    it("comes back for a newer version than the dismissed one", () => {
        const first = render(<UpdateAvailablePrompt latestVersion="1.1.1" storeUrl={PLAY} />);
        fireEvent.click(screen.getByRole("button", { name: "Later" }));
        first.unmount();

        render(<UpdateAvailablePrompt latestVersion="1.2.0" storeUrl={PLAY} />);
        expect(screen.getByTestId("update-available-prompt")).toBeTruthy();
    });
});
