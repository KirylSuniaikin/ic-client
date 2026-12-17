import { describe, it, expect } from "@jest/globals";
import type { ProductTO } from "../../inventory/types";
import { matchProduct, normalizeForMatch, similarity, tokenizeProductName } from "./productMatcher";

const p = (id: number, name: string): ProductTO => ({
    id, name, targetPrice: 1, price: 1, isInventory: true, isPurchasable: true, isBundle: false, topVendor: null,
});

const catalog = [
    p(1, "Mozzarella"),
    p(2, "Tomato Sauce"),
    p(3, "Tomatoes"),
    p(4, "Olive Oil"),
    p(5, "Flour 00"),
];

describe("tokenizeProductName", () => {
    it("lowercases, strips punctuation and pack sizes", () => {
        expect(tokenizeProductName("MOZZARELLA, 2kg")).toEqual(["mozzarella"]);
        expect(tokenizeProductName("Milk 1 L")).toEqual(["milk"]);
        expect(tokenizeProductName("Olive-Oil (500ml)")).toEqual(["olive", "oil"]);
    });
    it("returns nothing for blank input", () => {
        expect(tokenizeProductName("  ,, ")).toEqual([]);
    });
});

describe("similarity", () => {
    it("is 1 for names equal after normalisation", () => {
        expect(similarity("TOMATO sauce!", "tomato sauce")).toBe(1);
        expect(normalizeForMatch("Tomatoes")).toBe(normalizeForMatch("Tomato"));
    });
    it("is a token Jaccard otherwise", () => {
        expect(similarity("extra virgin olive oil", "olive oil")).toBeCloseTo(0.5);
    });
    it("is 0 with nothing in common", () => {
        expect(similarity("cheese", "flour")).toBe(0);
    });
});

describe("matchProduct", () => {
    it("matches an exact name regardless of case, punctuation and pack size", () => {
        expect(matchProduct("MOZZARELLA 2KG", catalog)?.id).toBe(1);
    });
    it("prefers the exact match over a partial overlap", () => {
        expect(matchProduct("Tomato Sauce", catalog)?.id).toBe(2);
    });
    it("matches plural / singular", () => {
        expect(matchProduct("tomato", catalog)?.id).toBe(3);
    });
    it("matches a reordered multi-word name", () => {
        expect(matchProduct("Oil Olive", catalog)?.id).toBe(4);
    });
    it("returns null below the threshold", () => {
        expect(matchProduct("Chocolate chips", catalog)).toBeNull();
        expect(matchProduct("Sauce for the pasta and the bread", catalog)).toBeNull();
    });
    it("returns null for an empty name or catalogue", () => {
        expect(matchProduct("", catalog)).toBeNull();
        expect(matchProduct("Flour", [])).toBeNull();
    });
    it("keeps the earlier product on a tie", () => {
        expect(matchProduct("Flour", [p(8, "Flour A"), p(9, "Flour B")])?.id).toBe(8);
    });
});
