import { describe, it, expect } from "@jest/globals";
import { KEETA_SPEC_MAX_LENGTH, isSpecChanged, specDraftErrors, specDraftFromProduct, toSpecUpdateRequest } from "./productSpec";
import { makeProduct } from "../keetaCatalogFixtures.testutil";
import type { ProductUpdateRequest } from "../types";

describe("specDraftFromProduct", () => {
    it("reads the stored size names, null as empty", () => {
        expect(specDraftFromProduct(makeProduct({ spec: "Family", specAr: null }))).toEqual({ spec: "Family", specAr: "" });
        expect(specDraftFromProduct(makeProduct())).toEqual({ spec: "", specAr: "" });
    });
});

describe("specDraftErrors", () => {
    it("accepts 64 characters and refuses 65, in both languages", () => {
        expect(KEETA_SPEC_MAX_LENGTH).toBe(64);
        expect(specDraftErrors({ spec: "a".repeat(64), specAr: "ب".repeat(64) })).toEqual({ spec: null, specAr: null });
        expect(specDraftErrors({ spec: "a".repeat(65), specAr: "" })).toEqual({ spec: "tooLong", specAr: null });
        expect(specDraftErrors({ spec: "", specAr: "ب".repeat(65) })).toEqual({ spec: null, specAr: "tooLong" });
    });

    it("counts the trimmed text, as the server does", () => {
        expect(specDraftErrors({ spec: `  ${"a".repeat(64)}  `, specAr: "" })).toEqual({ spec: null, specAr: null });
    });
});

describe("isSpecChanged", () => {
    const stored = makeProduct({ spec: "Family", specAr: "عائلي" });
    const blank = makeProduct();

    it.each([
        ["the stored values", stored, { spec: "Family", specAr: "عائلي" }, false],
        ["the stored values with spaces around", stored, { spec: "  Family ", specAr: " عائلي" }, false],
        ["a new English name", stored, { spec: "Large", specAr: "عائلي" }, true],
        ["a new Arabic name", stored, { spec: "Family", specAr: "كبير" }, true],
        ["clearing a stored name", stored, { spec: "", specAr: "عائلي" }, true],
        ["blank over nothing stored", blank, { spec: "   ", specAr: "" }, false],
        ["a name over nothing stored", blank, { spec: "Family", specAr: "" }, true],
    ])("%s → %s", (_label, product, draft, changed) => {
        expect(isSpecChanged(draft, product)).toBe(changed);
    });
});

describe("toSpecUpdateRequest", () => {
    it("copies every stored member and sets the trimmed size names", () => {
        const product = makeProduct({
            categoryId: 2,
            name: "Margherita",
            nameAr: "مارغريتا",
            description: "Tomato and mozzarella",
            descriptionAr: "طماطم وموزاريلا",
            keetaPrice: 3.9,
            isSpecialty: null,
            availableTime: { code: 1, values: ["11:00-15:00", "", "", "", "", "", ""] },
            allergens: ["Milk"],
            enabled: false,
            spec: "Old",
            specAr: null,
        });
        const expected: ProductUpdateRequest = {
            categoryId: 2,
            name: "Margherita",
            nameAr: "مارغريتا",
            description: "Tomato and mozzarella",
            descriptionAr: "طماطم وموزاريلا",
            keetaPrice: 3.9,
            isSpecialty: null,
            availableTime: { code: 1, values: ["11:00-15:00", "", "", "", "", "", ""] },
            allergens: ["Milk"],
            enabled: false,
            spec: "Family",
            specAr: "عائلي",
        };

        expect(toSpecUpdateRequest({ ...product, categoryId: 2 }, { spec: "  Family ", specAr: "عائلي" })).toEqual(expected);
    });

    it("sends a blank size name as null, which clears it", () => {
        const product = makeProduct({ categoryId: 2, spec: "Family", specAr: "عائلي" });

        const request = toSpecUpdateRequest({ ...product, categoryId: 2 }, { spec: "  ", specAr: "" });

        expect(request.spec).toBeNull();
        expect(request.specAr).toBeNull();
    });
});
