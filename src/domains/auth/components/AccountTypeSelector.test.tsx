import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import {
    AccountTypeSelector,
    readStoredAccountType,
    storeAccountType,
    ACCOUNT_TYPE_STORAGE_KEY,
} from "./AccountTypeSelector";

describe("AccountTypeSelector", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it("renders both options and reflects the value", () => {
        render(<AccountTypeSelector value="PERSONAL" onChange={jest.fn()} />);
        expect(screen.getByRole("button", { name: "Workstation" }).getAttribute("aria-pressed")).toBe("false");
        expect(screen.getByRole("button", { name: "Personal account" }).getAttribute("aria-pressed")).toBe("true");
    });

    it("calls onChange with the clicked option", () => {
        const onChange = jest.fn();
        render(<AccountTypeSelector value="PERSONAL" onChange={onChange} />);
        fireEvent.click(screen.getByRole("button", { name: "Workstation" }));
        expect(onChange).toHaveBeenCalledWith("WORKSTATION");
    });

    it("does not report a deselect when the active option is clicked again", () => {
        const onChange = jest.fn();
        render(<AccountTypeSelector value="PERSONAL" onChange={onChange} />);
        fireEvent.click(screen.getByRole("button", { name: "Personal account" }));
        expect(onChange).not.toHaveBeenCalled();
    });

    it("renders nothing when hidden", () => {
        const { container } = render(<AccountTypeSelector value="PERSONAL" onChange={jest.fn()} hidden />);
        expect(container.firstChild).toBeNull();
    });

    it("disables both options when disabled", () => {
        render(<AccountTypeSelector value="PERSONAL" onChange={jest.fn()} disabled />);
        expect((screen.getByRole("button", { name: "Workstation" }) as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByRole("button", { name: "Personal account" }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("defaults to PERSONAL and ignores an invalid stored value", () => {
        expect(readStoredAccountType()).toBe("PERSONAL");
        localStorage.setItem(ACCOUNT_TYPE_STORAGE_KEY, "nonsense");
        expect(readStoredAccountType()).toBe("PERSONAL");
    });

    it("falls back to the default and does not throw when localStorage is unavailable", () => {
        const getSpy = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        const setSpy = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        try {
            expect(readStoredAccountType()).toBe("PERSONAL");
            expect(() => storeAccountType("WORKSTATION")).not.toThrow();
        } finally {
            getSpy.mockRestore();
            setSpy.mockRestore();
        }
    });

    it("round-trips a stored choice", () => {
        storeAccountType("WORKSTATION");
        expect(readStoredAccountType()).toBe("WORKSTATION");
    });
});
