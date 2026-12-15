import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { AddFab, ADD_FAB_CLEARANCE } from "./AddFab";

describe("AddFab", () => {
    it("is a round + button named for what it adds, and adds on click", () => {
        const onClick = jest.fn<void, []>();
        render(<AddFab ariaLabel="Add invoice" testId="add-invoice" onClick={onClick} />);

        const fab = screen.getByRole("button", { name: "Add invoice" });
        expect(fab.classList.contains("MuiFab-root")).toBe(true);
        expect(screen.getByTestId("AddIcon")).toBeTruthy();
        expect(fab.getAttribute("data-testid")).toBe("add-invoice");
        fireEvent.click(fab);
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("leaves room for itself and the phone's home indicator under a table", () => {
        expect(ADD_FAB_CLEARANCE).toContain("env(safe-area-inset-bottom)");
    });
});
