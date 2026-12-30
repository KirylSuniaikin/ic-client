import { describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { resetUpdatePromptDismissal, UpdateAvailablePrompt } from "./UpdateAvailablePrompt";

const PLAY = "https://play.google.com/store/apps/details?id=com.ic.crew";

beforeEach(() => {
    resetUpdatePromptDismissal();
});

describe("UpdateAvailablePrompt", () => {
    it("says a new version is out and links Update to the store", () => {
        render(<UpdateAvailablePrompt latestVersion="1.1.1" whatsNew={[]} storeUrl={PLAY} />);

        expect(screen.getByText("New update is ready")).toBeTruthy();
        expect(screen.getByText("Version 1.1.1 · optional")).toBeTruthy();
        const update = screen.getByRole("link", { name: "Update" });
        expect(update.getAttribute("href")).toBe(PLAY);
        expect(update.getAttribute("rel")).toBe("noopener noreferrer");
        expect(screen.getByRole("button", { name: "Not now" })).toBeTruthy();
    });

    it("lists the lines the server sent instead of the general one", () => {
        render(<UpdateAvailablePrompt latestVersion="1.1.1" whatsNew={["Faster printing"]} storeUrl={PLAY} />);

        expect(screen.getByText("Faster printing")).toBeTruthy();
        expect(screen.queryByText("Bug fixes and improvements")).toBeNull();
    });

    it.each([null, "", "http://play.google.com/x", "javascript:alert(1)"])(
        "hides Update and keeps Not now when the store link is %p",
        (storeUrl) => {
            render(<UpdateAvailablePrompt latestVersion="1.1.1" whatsNew={[]} storeUrl={storeUrl} />);

            expect(screen.queryByRole("link")).toBeNull();
            expect(screen.getByRole("button", { name: "Not now" })).toBeTruthy();
        }
    );

    it("goes away on Not now and stays away when shown again for the same version", () => {
        const first = render(<UpdateAvailablePrompt latestVersion="1.1.1" whatsNew={[]} storeUrl={PLAY} />);
        fireEvent.click(screen.getByRole("button", { name: "Not now" }));
        expect(screen.queryByTestId("update-available-prompt")).toBeNull();
        first.unmount();

        render(<UpdateAvailablePrompt latestVersion="1.1.1" whatsNew={[]} storeUrl={PLAY} />);
        expect(screen.queryByTestId("update-available-prompt")).toBeNull();
    });

    it("comes back for a newer version than the dismissed one", () => {
        const first = render(<UpdateAvailablePrompt latestVersion="1.1.1" whatsNew={[]} storeUrl={PLAY} />);
        fireEvent.click(screen.getByRole("button", { name: "Not now" }));
        first.unmount();

        render(<UpdateAvailablePrompt latestVersion="1.2.0" whatsNew={[]} storeUrl={PLAY} />);
        expect(screen.getByTestId("update-available-prompt")).toBeTruthy();
    });
});
