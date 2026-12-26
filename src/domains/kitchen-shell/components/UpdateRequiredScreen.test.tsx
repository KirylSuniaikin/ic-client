import { jest, describe, it, expect } from "@jest/globals";
import { Capacitor } from "@capacitor/core";
import React from "react";
import { render, screen } from "@testing-library/react";
import { UpdateRequiredScreen } from "./UpdateRequiredScreen";
import { KITCHEN_APP_VERSION } from "../../../shared/platform/kitchenApp";

describe("UpdateRequiredScreen", () => {
    it("shows installed and minimum versions, and a store link for a valid https url", () => {
        render(<UpdateRequiredScreen minSupportedVersion="1.5.0" storeUrl="https://play.google.com/store/apps/x" />);

        expect(screen.getByText(`Installed version: ${KITCHEN_APP_VERSION}`)).toBeTruthy();
        expect(screen.getByText("Minimum required version: 1.5.0")).toBeTruthy();
        const link = screen.getByRole("link", { name: "Open Google Play" });
        expect(link.getAttribute("href")).toBe("https://play.google.com/store/apps/x");
        expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    });

    it.each([null, "", "not a url", "http://play.google.com/x", "javascript:alert(1)"])(
        "shows contact text and no link for storeUrl %p",
        (storeUrl) => {
            render(<UpdateRequiredScreen minSupportedVersion={null} storeUrl={storeUrl} />);
            expect(screen.queryByRole("link")).toBeNull();
            expect(screen.getByText("Contact support")).toBeTruthy();
        }
    );

    it("names the App Store on iPhone", () => {
        jest.spyOn(Capacitor, "getPlatform").mockReturnValue("ios");
        render(<UpdateRequiredScreen minSupportedVersion="1.5.0" storeUrl="https://apps.apple.com/app/id1" />);

        const link = screen.getByRole("link", { name: "Open the App Store" });
        expect(link.getAttribute("href")).toBe("https://apps.apple.com/app/id1");
    });

    it("has no dismiss control", () => {
        render(<UpdateRequiredScreen minSupportedVersion="1.5.0" storeUrl={null} />);
        expect(screen.queryByRole("button")).toBeNull();
    });
});
