import { describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { UpdateRequiredScreen } from "./UpdateRequiredScreen";

const PLAY = "https://play.google.com/store/apps/x";

describe("UpdateRequiredScreen", () => {
    it("shows the version, says it is required and links Update to the store", () => {
        render(<UpdateRequiredScreen latestVersion="1.5.0" whatsNew={[]} storeUrl={PLAY} />);

        expect(screen.getByText("Update required")).toBeTruthy();
        expect(screen.getByText("Version 1.5.0 · required")).toBeTruthy();
        expect(screen.getByText("Bug fixes and improvements")).toBeTruthy();
        const link = screen.getByRole("link", { name: "Update" });
        expect(link.getAttribute("href")).toBe(PLAY);
        expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    });

    it.each([null, "", "not a url", "http://play.google.com/x", "javascript:alert(1)"])(
        "shows contact text and no link for storeUrl %p",
        (storeUrl) => {
            render(<UpdateRequiredScreen latestVersion={null} whatsNew={[]} storeUrl={storeUrl} />);
            expect(screen.queryByRole("link")).toBeNull();
            expect(screen.getByText("Contact support")).toBeTruthy();
        }
    );

    it("has no dismiss control", () => {
        render(<UpdateRequiredScreen latestVersion="1.5.0" whatsNew={[]} storeUrl={PLAY} />);
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.queryByText("Not now")).toBeNull();
    });
});
