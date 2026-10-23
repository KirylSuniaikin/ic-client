import { describe, it, expect } from "@jest/globals";
import { makeProduct } from "../keetaCatalogFixtures.testutil";
import { blankToNull, draftFromProduct, emptyDraft, isValidPrice, parsePrice, toUpdateRequest } from "./productDraft";

describe("isValidPrice", () => {
    it.each(["", "  ", "4", "4.5", "4.500", "0.125"])("accepts %j", text => {
        expect(isValidPrice(text)).toBe(true);
    });

    it.each(["4.1234", "-1", "abc", "4,5", ".5", "4."])("refuses %j", text => {
        expect(isValidPrice(text)).toBe(false);
    });
});

describe("parsePrice", () => {
    it("reads an empty price as no price", () => {
        expect(parsePrice("  ")).toBeNull();
    });

    it("reads an amount as a number", () => {
        expect(parsePrice("4.500")).toBe(4.5);
    });
});

describe("blankToNull", () => {
    it("strips the text and turns an empty one into null", () => {
        expect(blankToNull("  Pizza ")).toBe("Pizza");
        expect(blankToNull("   ")).toBeNull();
    });
});

describe("draftFromProduct", () => {
    it("shows overrides that are not set as empty fields, so the inherited wording stays a placeholder", () => {
        const draft = draftFromProduct(makeProduct());

        expect(draft.name).toBe("");
        expect(draft.description).toBe("");
        expect(draft.specialty).toBe("inherit");
    });

    it("carries the stored overrides, price, flags, allergens and group order", () => {
        const draft = draftFromProduct(
            makeProduct({
                name: "Deluxe",
                keetaPrice: 5.25,
                isSpecialty: false,
                enabled: false,
                allergens: ["Milk"],
                groups: [
                    { groupId: 22, code: "grp-22", displayName: "B", sequence: 10 },
                    { groupId: 21, code: "grp-21", displayName: "A", sequence: 20 },
                ],
            })
        );

        expect(draft).toMatchObject({
            name: "Deluxe",
            price: "5.25",
            specialty: "no",
            enabled: false,
            allergens: ["Milk"],
            groupIds: [22, 21],
        });
    });
});

describe("toUpdateRequest", () => {
    it("sends the whole product, blanks as null and the chosen flag as a boolean", () => {
        const request = toUpdateRequest(
            { ...emptyDraft(3), name: " Deluxe ", price: "5.250", specialty: "yes", allergens: ["Eggs"] },
            3
        );

        expect(request).toEqual({
            categoryId: 3,
            name: "Deluxe",
            nameAr: null,
            description: null,
            descriptionAr: null,
            keetaPrice: 5.25,
            isSpecialty: true,
            availableTime: null,
            allergens: ["Eggs"],
            enabled: true,
        });
    });

    it("sends null for a product that follows the web menu's featured flag", () => {
        expect(toUpdateRequest(emptyDraft(3), 3).isSpecialty).toBeNull();
    });
});
