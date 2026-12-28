import { describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import LearnCard from "./LearnCard";

function Where(): JSX.Element {
    return <div data-testid="where">{useLocation().pathname}</div>;
}

describe("LearnCard", () => {
    it("opens Learn at its own address", () => {
        render(
            <MemoryRouter initialEntries={["/admin"]}>
                <LearnCard />
                <Where />
            </MemoryRouter>
        );

        fireEvent.click(screen.getByRole("button", { name: /Open lessons/ }));

        expect(screen.getByTestId("where").textContent).toBe("/admin/learn");
    });
});
