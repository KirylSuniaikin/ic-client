import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import PersonalTopbar from "./PersonalTopbar";

function renderBar(overrides: Partial<React.ComponentProps<typeof PersonalTopbar>> = {}): React.ComponentProps<typeof PersonalTopbar> {
    const props: React.ComponentProps<typeof PersonalTopbar> = {
        userName: "Riley Cook",
        cashStage: "OPEN_SHIFT_CASH_CHECK",
        eventStage: "OPEN_SHIFT_EVENT",
        onCashClick: jest.fn(),
        onShiftStageClick: jest.fn(),
        onShiftsOpen: jest.fn(),
        onProfileOpen: jest.fn(),
        logout: jest.fn(),
        ...overrides,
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

        expect(screen.getByTestId("personal-topbar-profile-button")).toBeTruthy();
        expect(props.onProfileOpen).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("personal-topbar-user").textContent).toBe("Riley Cook");
    });

    it("renders the two stage buttons inline once both stages are known", () => {
        const props = renderBar();

        fireEvent.click(screen.getByRole("button", { name: "Open Cash" }));
        fireEvent.click(screen.getByRole("button", { name: "Open Shift" }));

        expect(props.onCashClick).toHaveBeenCalledTimes(1);
        expect(props.onShiftStageClick).toHaveBeenCalledTimes(1);
    });

    it("renders no stage button while either stage is unknown", () => {
        renderBar({ cashStage: undefined });

        expect(screen.queryByRole("button", { name: /Cash$/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Shift$/ })).toBeNull();
    });

    it("offers exactly Shifts and Logout in the menu, plus the pinned stage buttons", () => {
        renderBar();

        fireEvent.click(screen.getByRole("button", { name: "Menu" }));

        expect(screen.getByText("Shifts")).toBeTruthy();
        expect(screen.getByText("Logout")).toBeTruthy();
        expect(screen.queryByText("New Order")).toBeNull();
        expect(screen.queryByText("Order History")).toBeNull();
        // The bar behind the open drawer is aria-hidden, so the one reachable button is the drawer's.
        expect(screen.getAllByRole("button", { name: "Open Cash" })).toHaveLength(1);
        expect(screen.getAllByRole("button", { name: "Open Cash", hidden: true })).toHaveLength(2);
    });

    it("omits the pinned stage buttons from the menu while a stage is unknown", () => {
        renderBar({ eventStage: undefined });

        fireEvent.click(screen.getByRole("button", { name: "Menu" }));

        expect(screen.queryByRole("button", { name: /Cash$/ })).toBeNull();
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
});
