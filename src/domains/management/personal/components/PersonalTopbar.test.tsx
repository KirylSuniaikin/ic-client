import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import PersonalTopbar from "./PersonalTopbar";

function renderBar(): React.ComponentProps<typeof PersonalTopbar> {
    const props: React.ComponentProps<typeof PersonalTopbar> = {
        userName: "Riley Cook",
        onProfileOpen: jest.fn(),
        logout: jest.fn(),
    };
    render(<PersonalTopbar {...props} />);
    return props;
}

describe("PersonalTopbar", () => {
    it("shows who is signed in", () => {
        renderBar();

        expect(screen.getByTestId("personal-topbar-user").textContent).toBe("Riley Cook");
    });

    it("prints cook under the name unless told another role", () => {
        renderBar();

        expect(screen.getByTestId("personal-topbar-role").textContent).toBe("cook");
    });

    it("prints the given role and offers no profile button for an account without a profile popup", () => {
        render(<PersonalTopbar userName="Noor Creator" roleLabel="content creator" logout={jest.fn()} />);

        expect(screen.getByTestId("personal-topbar-user").textContent).toBe("Noor Creator");
        expect(screen.getByTestId("personal-topbar-role").textContent).toBe("content creator");
        expect(screen.queryByRole("button", { name: "My profile" })).toBeNull();
        expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    });

    it("reopens the profile popup from the name button", () => {
        const props = renderBar();

        fireEvent.click(screen.getByRole("button", { name: "My profile" }));

        expect(props.onProfileOpen).toHaveBeenCalledTimes(1);
    });

    it("renders no open/close or cash button on the bar", () => {
        renderBar();

        expect(screen.queryByRole("button", { name: /Cash$/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Shift$/ })).toBeNull();
    });

    it("has no menu button and no nav drawer", () => {
        renderBar();

        expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
        expect(screen.queryByTestId("MenuIcon")).toBeNull();
        expect(document.querySelector(".MuiDrawer-root")).toBeNull();
        expect(screen.queryByText("Shifts")).toBeNull();
        expect(screen.queryByText("Spoilage")).toBeNull();
    });

    it("signs out from the Sign out button", () => {
        const props = renderBar();

        fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

        expect(props.logout).toHaveBeenCalledTimes(1);
        expect(props.onProfileOpen).not.toHaveBeenCalled();
    });

    it("puts Sign out where the menu button was: the last control, after the name", () => {
        renderBar();

        const buttons = screen.getAllByRole("button");
        expect(buttons.map(b => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["My profile", "Sign out"]);
    });

    describe("phone and desktop widths", () => {
        const originalWidth = window.innerWidth;
        afterEach(() => {
            window.innerWidth = originalWidth;
        });

        it.each([375, 1280])("keeps the name and a one-line Sign out button at width %i", width => {
            window.innerWidth = width;
            renderBar();

            expect(screen.getByTestId("personal-topbar-user").className).toContain("MuiTypography-noWrap");
            expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
        });
    });
});
