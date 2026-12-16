import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import PersonalTopbar from "./PersonalTopbar";

function renderBar(): React.ComponentProps<typeof PersonalTopbar> {
    const props: React.ComponentProps<typeof PersonalTopbar> = {
        userName: "Riley Cook",
        onShiftsOpen: jest.fn(),
        onProfileOpen: jest.fn(),
        onWriteOffsOpen: jest.fn(),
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

    it("offers exactly Shifts, Spoilage and Logout in the menu, with no stage buttons", () => {
        renderBar();

        fireEvent.click(screen.getByRole("button", { name: "Menu" }));

        expect(screen.getByText("Shifts")).toBeTruthy();
        expect(screen.getByText("Spoilage")).toBeTruthy();
        expect(screen.getByText("Logout")).toBeTruthy();
        expect(screen.queryByText("New Order")).toBeNull();
        expect(screen.queryByText("Order History")).toBeNull();
        expect(screen.queryByRole("button", { name: /Cash$/, hidden: true })).toBeNull();
        expect(screen.queryByRole("button", { name: /Shift$/, hidden: true })).toBeNull();
    });

    it("fires the Shifts and Logout handlers from the menu", () => {
        const props = renderBar();

        fireEvent.click(screen.getByRole("button", { name: "Menu" }));
        fireEvent.click(screen.getByText("Shifts"));
        fireEvent.click(screen.getByRole("button", { name: "Menu" }));
        fireEvent.click(screen.getByText("Logout"));

        expect(props.onShiftsOpen).toHaveBeenCalledTimes(1);
        expect(props.logout).toHaveBeenCalledTimes(1);
    });

    it("fires the Spoilage handler from the menu", () => {
        const props = renderBar();

        fireEvent.click(screen.getByRole("button", { name: "Menu" }));
        fireEvent.click(screen.getByText("Spoilage"));

        expect(props.onWriteOffsOpen).toHaveBeenCalledTimes(1);
    });
});
