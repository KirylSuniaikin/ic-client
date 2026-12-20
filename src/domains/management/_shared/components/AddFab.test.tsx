import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { AddButton, AddFab, ADD_FAB_CLEARANCE } from "./AddFab";

function asPhone(): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: query.includes("max-width"),
            media: query,
            onchange: null,
            addListener: (): void => {},
            removeListener: (): void => {},
            addEventListener: (): void => {},
            removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function both(onClick: () => void): void {
    render(<>
        <AddButton ariaLabel="Add invoice" testId="add-invoice" onClick={onClick} />
        <AddFab ariaLabel="Add invoice" testId="add-invoice" onClick={onClick} />
    </>);
}

describe("Add action", () => {
    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("is a round floating + on a phone, named for what it adds", () => {
        asPhone();
        const onClick = jest.fn<void, []>();
        both(onClick);

        const buttons = screen.getAllByRole("button", { name: "Add invoice" });
        expect(buttons).toHaveLength(1);
        expect(buttons[0].classList.contains("MuiFab-root")).toBe(true);
        expect(screen.getByTestId("AddIcon")).toBeTruthy();
        expect(buttons[0].getAttribute("data-testid")).toBe("add-invoice");
        fireEvent.click(buttons[0]);
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("is an outlined + Add button on a tablet or PC, with no floating +", () => {
        const onClick = jest.fn<void, []>();
        both(onClick);

        const buttons = screen.getAllByRole("button", { name: "Add invoice" });
        expect(buttons).toHaveLength(1);
        expect(buttons[0].classList.contains("MuiFab-root")).toBe(false);
        expect(buttons[0].textContent).toBe("Add");
        expect(buttons[0].getAttribute("data-testid")).toBe("add-invoice");
        fireEvent.click(buttons[0]);
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("leaves room for the + and the home indicator under a table only on a phone", () => {
        expect(ADD_FAB_CLEARANCE.xs).toContain("env(safe-area-inset-bottom)");
        expect(ADD_FAB_CLEARANCE.sm).toBe("16px");
    });
});
