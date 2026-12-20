import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { AccountTypeChooser } from "./AccountTypeChooser";

describe("AccountTypeChooser", () => {
    it("shows the heading and both options with exact accessible names", () => {
        render(<AccountTypeChooser onSelect={jest.fn()} />);
        expect(screen.getByText("How are you signing in?")).not.toBeNull();
        expect(screen.getByRole("button", { name: "Workstation" })).not.toBeNull();
        expect(screen.getByRole("button", { name: "Personal account" })).not.toBeNull();
    });

    it("describes each option by its subtitle", () => {
        render(<AccountTypeChooser onSelect={jest.fn()} />);
        expect(screen.getByText("Kitchen tablet or till of a branch").id).toBe(
            screen.getByRole("button", { name: "Workstation" }).getAttribute("aria-describedby")
        );
        expect(screen.getByText("Your score, shifts and salary slips").id).toBe(
            screen.getByRole("button", { name: "Personal account" }).getAttribute("aria-describedby")
        );
    });

    it("reports the clicked type", () => {
        const onSelect = jest.fn();
        render(<AccountTypeChooser onSelect={onSelect} />);
        fireEvent.click(screen.getByRole("button", { name: "Workstation" }));
        expect(onSelect).toHaveBeenCalledWith("WORKSTATION");
        fireEvent.click(screen.getByRole("button", { name: "Personal account" }));
        expect(onSelect).toHaveBeenLastCalledWith("PERSONAL");
    });

    it("is idempotent on a double tap: every call carries the same type", () => {
        const onSelect = jest.fn();
        render(<AccountTypeChooser onSelect={onSelect} />);
        const button = screen.getByRole("button", { name: "Workstation" });
        fireEvent.click(button);
        fireEvent.click(button);
        expect(onSelect.mock.calls).toEqual([["WORKSTATION"], ["WORKSTATION"]]);
    });

    it("disables both buttons when disabled", () => {
        render(<AccountTypeChooser onSelect={jest.fn()} disabled />);
        expect((screen.getByRole("button", { name: "Workstation" }) as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByRole("button", { name: "Personal account" }) as HTMLButtonElement).disabled).toBe(true);
    });
});
