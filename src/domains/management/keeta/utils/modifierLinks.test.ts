import { describe, it, expect } from "@jest/globals";

import { isNestedLinkLocked, isProductLinkLocked, matchesProductQuery, productSections } from "./modifierLinks";
import type { KeetaGroupRole } from "../types";
import { makeKeetaCategory, makeProductSummary } from "../keetaCatalogFixtures.testutil";

describe("isProductLinkLocked", () => {
    const TABLE: [number | null, KeetaGroupRole, boolean][] = [
        [5, "EXTRAS_M", true],
        [5, "BETTER_TOGETHER", true],
        [5, "REMOVE", true],
        [5, "CUSTOM", false],
        [null, "EXTRAS_M", false],
        [null, "CUSTOM", false],
    ];
    it.each(TABLE)("a product with menuItemId %p and a %s group: locked %p", (menuItemId, role, locked) => {
        expect(isProductLinkLocked({ menuItemId }, { role })).toBe(locked);
    });
});

describe("isNestedLinkLocked", () => {
    const TABLE: [KeetaGroupRole, KeetaGroupRole, boolean][] = [
        ["COMBO_PIZZA_M", "DOUGH", true],
        ["COMBO_PIZZA_L", "EXTRAS_L", true],
        ["BETTER_TOGETHER", "REMOVE", true],
        ["COMBO_PIZZA_M", "CUSTOM", false],
        ["CUSTOM", "DOUGH", false],
        ["CUSTOM", "CUSTOM", false],
    ];
    it.each(TABLE)("an option of a %s group opening a %s group: locked %p", (optionRole, nestedRole, locked) => {
        expect(isNestedLinkLocked({ role: optionRole }, { role: nestedRole })).toBe(locked);
    });
});

describe("productSections", () => {
    const PIZZA = makeKeetaCategory({ id: 1, displayName: "Pizza", sequence: 20 });
    const DRINKS = makeKeetaCategory({ id: 2, displayName: "Drinks", sequence: 10 });
    const SIDES = makeKeetaCategory({ id: 3, displayName: "Sides", sequence: 10 });
    const UNSEQUENCED = makeKeetaCategory({ id: 4, displayName: "Specials", sequence: null });
    const EMPTY = makeKeetaCategory({ id: 5, displayName: "Desserts", sequence: 1 });

    const MARGHERITA = makeProductSummary({ id: 12, categoryId: 1, displayName: "Margherita Medium" });
    const PEPPERONI = makeProductSummary({ id: 11, categoryId: 1, displayName: "Pepperoni Medium" });
    const COLA = makeProductSummary({ id: 30, categoryId: 2, displayName: "Cola" });
    const FRIES = makeProductSummary({ id: 40, categoryId: 3, displayName: "Fries" });
    const SPECIAL = makeProductSummary({ id: 50, categoryId: 4, displayName: "Chef special" });
    const ORPHAN = makeProductSummary({ id: 60, categoryId: 99, displayName: "Orphan" });
    const LOOSE = makeProductSummary({ id: 70, categoryId: null, displayName: "Loose" });

    it("orders the categories by sequence, then id, with the unsequenced ones after, and keeps the server's product order", () => {
        const sections = productSections(
            [MARGHERITA, PEPPERONI, COLA, FRIES, SPECIAL],
            [PIZZA, UNSEQUENCED, SIDES, DRINKS, EMPTY]
        );

        expect(sections.map(section => section.category?.id ?? null)).toEqual([2, 3, 1, 4]);
        expect(sections[2].products.map(product => product.id)).toEqual([12, 11]);
    });

    it("leaves out a category without products", () => {
        const sections = productSections([COLA], [EMPTY, DRINKS]);

        expect(sections.map(section => section.category?.id ?? null)).toEqual([2]);
    });

    it("puts the products with no category, or a category it does not know, last in one section", () => {
        const sections = productSections([ORPHAN, COLA, LOOSE], [DRINKS]);

        expect(sections.map(section => section.category?.id ?? null)).toEqual([2, null]);
        expect(sections[1].products.map(product => product.id)).toEqual([60, 70]);
    });

    it("returns no section for no product", () => {
        expect(productSections([], [PIZZA])).toEqual([]);
    });
});

describe("matchesProductQuery", () => {
    const PEPPERONI = makeProductSummary({ code: "PIZ-PEP-M", displayName: "Pepperoni Pizza", displayNameAr: "بيتزا ببروني" });

    it("matches the English name regardless of case", () => {
        expect(matchesProductQuery(PEPPERONI, "pEPPer")).toBe(true);
        expect(matchesProductQuery(PEPPERONI, "margherita")).toBe(false);
    });

    it("matches the Arabic name", () => {
        expect(matchesProductQuery(PEPPERONI, "ببروني")).toBe(true);
    });

    it("matches the code", () => {
        expect(matchesProductQuery(PEPPERONI, "piz-pep")).toBe(true);
    });

    it("matches everything for a blank query", () => {
        expect(matchesProductQuery(PEPPERONI, "")).toBe(true);
        expect(matchesProductQuery(PEPPERONI, "   ")).toBe(true);
    });

    it("ignores surrounding spaces", () => {
        expect(matchesProductQuery(PEPPERONI, "  pepperoni  ")).toBe(true);
    });

    it("never matches a missing name", () => {
        expect(matchesProductQuery(makeProductSummary({ code: "X1", displayName: null, displayNameAr: null }), "null")).toBe(false);
    });
});
