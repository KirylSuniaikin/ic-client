import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";

import "../../../shared/i18n";

import { ToppingsScroll } from "./ToppingsScroll";

type Props = React.ComponentProps<typeof ToppingsScroll>;

function renderScroll(toppings: Props["toppings"]): void {
    render(<ToppingsScroll toppings={toppings} selectedToppings={[]} onUpdateSelectedToppings={jest.fn()} />);
}

describe("ToppingsScroll — NEW badge", () => {
    it("badges only the drizzle flagged is_new", () => {
        renderScroll([
            { id: 1, name: "Ranch", photo: "", price: 0.4, available: true },
            { id: 2, name: "Spicy", photo: "", price: 0.29, available: true, is_new: true },
        ]);

        const badges = screen.getAllByTestId("new-badge");
        expect(badges).toHaveLength(1);
        expect(screen.getByText("Spicy").parentElement?.contains(badges[0])).toBe(true);
    });
});
