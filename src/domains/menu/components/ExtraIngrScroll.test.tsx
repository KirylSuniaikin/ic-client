import { describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";

// ExtraIngrScroll renders its copy via useTranslation("menu") — real i18n instance resolves to English.
import "../../../shared/i18n";

import { ExtraIngrScroll } from "./ExtraIngrScroll";
import type { ExtraIngr } from "../types";

type ExtraFixture = ExtraIngr & { size: string; price: number };

function renderScroll(ingredients: ExtraFixture[]): void {
    render(
        <ExtraIngrScroll
            ingredients={ingredients as unknown as ExtraIngr[]}
            selected={[]}
            onToggle={() => undefined}
        />
    );
}

describe("ExtraIngrScroll — price label", () => {
    it("shows FREE instead of +0 for an extra priced 0", () => {
        renderScroll([{ id: 9, name: "Crispy Crust", size: "M", price: 0 }]);

        const card = screen.getByText("Crispy Crust").parentElement as HTMLElement;
        expect(card.textContent).toContain("FREE");
        expect(card.textContent).not.toContain("+0");
    });

    it("keeps the +price label for a paid extra", () => {
        renderScroll([{ id: 5, name: "Mushroom", size: "M", price: 0.5 }]);

        const card = screen.getByText("Mushroom").parentElement as HTMLElement;
        expect(card.textContent).toContain("+0.5");
    });
});

describe("ExtraIngrScroll — NEW extras", () => {
    it("should list NEW extras first and badge only them", () => {
        renderScroll([
            { id: 5, name: "Mushroom", size: "M", price: 0.5 },
            { id: 9, name: "Crispy Crust", size: "M", price: 0, is_new: true },
        ]);

        const names = screen.getAllByText(/^(Mushroom|Crispy Crust)$/).map(el => el.textContent);
        expect(names).toEqual(["Crispy Crust", "Mushroom"]);
        const badges = screen.getAllByTestId("new-badge");
        expect(badges).toHaveLength(1);
        expect(screen.getByText("Crispy Crust").parentElement?.contains(badges[0])).toBe(true);
    });
});
