import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import CollapsibleCard from "./CollapsibleCard";

describe("CollapsibleCard action slot", () => {
    it("renders the action in the header", () => {
        render(<CollapsibleCard title="P&L" action={<button>Act</button>}>body</CollapsibleCard>);

        expect(screen.getByRole("button", { name: "Act" })).toBeTruthy();
    });

    it("does not toggle the card when the action is clicked, but does when the header is", () => {
        const onAction = jest.fn();
        render(<CollapsibleCard title="P&L" action={<button onClick={onAction}>Act</button>}>body</CollapsibleCard>);

        fireEvent.click(screen.getByRole("button", { name: "Act" }));
        expect(onAction).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("button", { name: "Expand P&L" })).toBeTruthy();

        fireEvent.click(screen.getByText("P&L"));
        expect(screen.getByRole("button", { name: "Collapse P&L" })).toBeTruthy();
    });
});
