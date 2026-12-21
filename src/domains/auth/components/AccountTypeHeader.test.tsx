import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { AccountTypeHeader } from "./AccountTypeHeader";

describe("AccountTypeHeader", () => {
    it("shows the chosen type name", () => {
        const { rerender } = render(<AccountTypeHeader type="WORKSTATION" />);
        expect(screen.getByText("Workstation")).not.toBeNull();
        rerender(<AccountTypeHeader type="PERSONAL" />);
        expect(screen.getByText("Personal account")).not.toBeNull();
    });

    it("calls onChange when Change is clicked", () => {
        const onChange = jest.fn();
        render(<AccountTypeHeader type="PERSONAL" onChange={onChange} />);
        fireEvent.click(screen.getByRole("button", { name: "Change" }));
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    it("renders no Change control without onChange", () => {
        render(<AccountTypeHeader type="PERSONAL" />);
        expect(screen.queryByRole("button", { name: "Change" })).toBeNull();
    });
});
