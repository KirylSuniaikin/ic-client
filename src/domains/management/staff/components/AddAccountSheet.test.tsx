import { jest, describe, it, expect } from "@jest/globals";
import { render, screen, fireEvent } from "@testing-library/react";
import AddAccountSheet from "./AddAccountSheet";

describe("AddAccountSheet", () => {
    it("offers Workstation and Personal account", () => {
        render(<AddAccountSheet open onClose={jest.fn()} onSelect={jest.fn()} />);

        expect(screen.getByText("Add account")).toBeTruthy();
        expect(screen.getByTestId("add-account-workstation").textContent).toContain("Workstation");
        expect(screen.getByTestId("add-account-personal").textContent).toContain("Personal account");
    });

    it("reports the picked kind", () => {
        const onSelect = jest.fn();
        render(<AddAccountSheet open onClose={jest.fn()} onSelect={onSelect} />);

        fireEvent.click(screen.getByTestId("add-account-workstation"));
        fireEvent.click(screen.getByTestId("add-account-personal"));

        expect(onSelect.mock.calls).toEqual([["WORKSTATION"], ["PERSONAL"]]);
    });

    it("renders nothing while closed", () => {
        render(<AddAccountSheet open={false} onClose={jest.fn()} onSelect={jest.fn()} />);

        expect(screen.queryByTestId("add-account-workstation")).toBeNull();
    });
});
