import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";

import i18n from "../../../shared/i18n";
import MenuSections from "./MenuSections";
import { buildMenuSections } from "../../../shared/utils/menuUtils";
import type { GroupWithMeta } from "../../../shared/utils/menuUtils";
import type { CartItem, MenuItem, PublicMenuCategory } from "../types";
import type { GroupWithCategory } from "./MenuItemCardHorizontal";

function group(name: string, category: string): GroupWithMeta {
    const row: MenuItem = {
        id: name.length, name, category, available: true, is_best_seller: false,
        photo: "", price: 1, size: "", description: "",
    };
    return { name, category, is_best_seller: false, isAvailable: true, items: [row] };
}

// The Arabic name differs from the `menu` key's text on purpose, so the test can tell which one shows.
const PIZZAS: PublicMenuCategory = {
    id: 5, name: "Pizzas", name_ar: "بيتزا اللقطة", built_in: true, sizes: "SML", removable_shown: true,
};
const WRAPS: PublicMenuCategory = {
    id: 9, name: "Wraps", name_ar: "لفائف", built_in: false, sizes: "SML", removable_shown: true,
};
const BOWLS: PublicMenuCategory = {
    id: 10, name: "Bowls", name_ar: null, built_in: false, sizes: "ONE", removable_shown: false,
};

const GROUPS = [group("Pepperoni", "Pizzas"), group("Chicken Wrap", "Wraps"), group("Poke", "Bowls")];

function renderSections(categories: PublicMenuCategory[] | null, groups: GroupWithMeta[] = GROUPS): void {
    render(
        <MenuSections
            sections={buildMenuSections(groups, categories)}
            handleOpenPopup={jest.fn<void, [GroupWithCategory, MenuItem?]>()}
            handleRemoveItemFromCart={jest.fn<void, [CartItem]>()}
            handleAddToCart={jest.fn<void, [CartItem]>()}
            handleChangeQuantity={jest.fn<void, [CartItem, number]>()}
            cartItems={[]}
            isAdmin={false}
        />
    );
}

afterEach(async () => {
    await i18n.changeLanguage("en");
});

describe("MenuSections — section titles", () => {
    it("titles a custom category with its English name", async () => {
        await i18n.changeLanguage("en");
        renderSections([PIZZAS, WRAPS, BOWLS]);

        expect(screen.getByText("Wraps")).toBeTruthy();
        expect(screen.getByText("Bowls")).toBeTruthy();
        expect(screen.queryByText("لفائف")).toBeNull();
    });

    it("titles a custom category with its Arabic name when the site is in Arabic", async () => {
        await i18n.changeLanguage("ar");
        renderSections([PIZZAS, WRAPS, BOWLS]);

        expect(screen.getByText("لفائف")).toBeTruthy();
        expect(screen.queryByText("Wraps")).toBeNull();
    });

    it("falls back to the English name in Arabic when the category has no Arabic name", async () => {
        await i18n.changeLanguage("ar");
        renderSections([PIZZAS, WRAPS, BOWLS]);

        expect(screen.getByText("Bowls")).toBeTruthy();
    });

    it.each(["en", "ar"])("titles a built-in category from the menu namespace, not the snapshot (%s)", async language => {
        await i18n.changeLanguage(language);
        renderSections([PIZZAS, WRAPS, BOWLS]);

        expect(screen.getByText(i18n.getFixedT(language, "menu")("sections.pizzas"))).toBeTruthy();
        expect(screen.queryByText("بيتزا اللقطة")).toBeNull();
    });

    it("titles every built-in from its menu key", async () => {
        await i18n.changeLanguage("en");
        const t = i18n.getFixedT("en", "menu");
        renderSections(null, [
            group("Iftar Box", "Ramadan"),
            group("Pepperoni Baguette", "Baguette Pizzas"),
            group("BBQ Brick", "Brick Pizzas"),
            group("Pizza Combo", "Combo Deals"),
            group("Pepperoni", "Pizzas"),
            group("Wedges", "Sides"),
            group("Ranch", "Sauces"),
            group("Water", "Beverages"),
        ]);

        for (const key of [
            "ramadanOffers", "baguettePizzas", "detroitBrickPizzas", "comboDeals",
            "pizzas", "sides", "sauces", "beverages",
        ]) {
            expect(screen.getByText(t(`sections.${key}`))).toBeTruthy();
        }
    });

    it("titles a category with no snapshot entry by its raw name", async () => {
        await i18n.changeLanguage("ar");
        renderSections(null);

        expect(screen.getByText("Wraps")).toBeTruthy();
    });

    it("titles a custom category named after an Object.prototype member with its own name", async () => {
        await i18n.changeLanguage("en");
        const CONSTRUCTOR: PublicMenuCategory = {
            id: 11, name: "constructor", name_ar: null, built_in: false, sizes: "ONE", removable_shown: false,
        };
        renderSections([PIZZAS, CONSTRUCTOR], [group("Pepperoni", "Pizzas"), group("Odd One", "constructor")]);

        expect(screen.getByText("constructor")).toBeTruthy();
        expect(screen.queryByText(/native code/)).toBeNull();
    });
});
