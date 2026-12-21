import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";

// The card renders its copy via useTranslation("menu") — real i18n resolves to English.
import "../../../shared/i18n";

import MenuItemCardHorizontal, { type GroupWithCategory } from "./MenuItemCardHorizontal";
import type { MenuItem } from "../types";

function makeItem(overrides: Partial<MenuItem> = {}): MenuItem {
    return {
        id: 1,
        name: "Spicy Sauce",
        category: "Sauces",
        size: "",
        price: 0.49,
        available: true,
        is_best_seller: false,
        photo: "",
        description: "",
        ...overrides,
    };
}

function renderCard(item: MenuItem, isAvailable = true): void {
    const group: GroupWithCategory = { name: item.name, category: item.category, isAvailable, items: [item] };
    render(
        <MenuItemCardHorizontal
            group={group}
            onSelect={jest.fn()}
            handleAddToCart={jest.fn()}
            handleRemoveItemFromCart={jest.fn()}
            handleChangeQuantity={jest.fn()}
            cartItems={[]}
            isAdmin={false}
        />
    );
}

describe("MenuItemCardHorizontal — NEW badge", () => {
    it("shows NEW on an available item flagged is_new", () => {
        renderCard(makeItem({ is_new: true }));

        expect(screen.getByTestId("new-badge").textContent).toBe("NEW");
    });

    it("shows no badge on an item that is not new", () => {
        renderCard(makeItem({ is_new: false }));

        expect(screen.queryByTestId("new-badge")).toBeNull();
    });

    it("shows no badge on a sold-out item, like the Bestseller pill", () => {
        renderCard(makeItem({ is_new: true }), false);

        expect(screen.queryByTestId("new-badge")).toBeNull();
    });
});
