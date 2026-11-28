import { describe, it, expect } from "@jest/globals";
import {
    DEFAULT_RELATED_KIND,
    draftFromOption,
    emptyOptionDraft,
    hasOptionErrors,
    isOptionNameRequired,
    isOptionOrderLocked,
    isOptionPriceLocked,
    optionBasicsChanged,
    optionDraftErrors,
    productChoiceLabel,
    relationOf,
    sameRelation,
    toOptionCreateRequest,
    toOptionUpdateRequest,
    toRelatedProductRequest,
} from "./optionDraft";
import type { OptionDraft } from "./optionDraft";
import { makeGroup, makeKeetaCategory, makeProductSummary } from "../keetaCatalogFixtures.testutil";
import { makeOption } from "../keetaGroupFixtures.testutil";

const FREE = makeOption({ id: 501, sourceKind: null, sourceId: null, name: "Garlic mayo", displayName: "Garlic mayo", keetaPrice: 0.2 });

function draft(overrides: Partial<OptionDraft>): OptionDraft {
    return { ...emptyOptionDraft(), ...overrides };
}

describe("optionDraft: the draft of an option", () => {
    it("starts a new option empty, bound to nothing, opening nothing, with a size as the kind to bind", () => {
        expect(emptyOptionDraft()).toEqual({ name: "", nameAr: "", price: "", relatedProductId: null, relatedKind: "SKU", nestedGroupIds: [] });
        expect(DEFAULT_RELATED_KIND).toBe("SKU");
    });

    it("holds the stored overrides and the price as text, leaving an inherited name empty", () => {
        expect(draftFromOption(makeOption({ name: null, nameAr: "فطر", keetaPrice: 0.5 }))).toEqual({
            name: "",
            nameAr: "فطر",
            price: "0.5",
            relatedProductId: null,
            relatedKind: "SKU",
            nestedGroupIds: [],
        });
    });

    it("holds the product the option is bound to and the groups it opens, in their order", () => {
        const bound = makeOption({ relatedProductId: 12, relatedKind: "SPU", relatedProductName: "Margherita" });
        const opening = makeOption({
            nestedGroups: [
                { groupId: 7, code: "grp-7", displayName: "Dough", sequence: 1 },
                { groupId: 3, code: "grp-3", displayName: "Extras", sequence: 2 },
            ],
        });

        expect(draftFromOption(bound)).toMatchObject({ relatedProductId: 12, relatedKind: "SPU", nestedGroupIds: [] });
        expect(draftFromOption(opening)).toMatchObject({ relatedProductId: null, relatedKind: "SKU", nestedGroupIds: [7, 3] });
    });

    it("writes no price as an empty field", () => {
        expect(draftFromOption(makeOption({ keetaPrice: null })).price).toBe("");
    });
});

describe("optionDraft: the errors", () => {
    it("requires the name of a free option, and only once required", () => {
        expect(optionDraftErrors(emptyOptionDraft(), true).name).toBe("required");
        expect(optionDraftErrors(emptyOptionDraft(), false).name).toBeNull();
    });

    it.each([
        ["", null],
        ["0.20", null],
        ["1,5", null],
        ["0.123", "tooManyDecimals"],
        ["-1", "negative"],
        ["abc", "notNumber"],
    ])("reads the price %j as %j", (price, expected) => {
        expect(optionDraftErrors(draft({ name: "Dip", price }), true).price).toBe(expected);
    });

    it("says whether anything blocks the save", () => {
        expect(hasOptionErrors(optionDraftErrors(draft({ name: "Dip", price: "0.2" }), true))).toBe(false);
        expect(hasOptionErrors(optionDraftErrors(draft({ name: "Dip", price: "x" }), true))).toBe(true);
    });
});

describe("optionDraft: the requests", () => {
    it("makes a new option from nothing, with the cleaned names and the parsed price", () => {
        expect(toOptionCreateRequest(draft({ name: " Garlic   mayo ", nameAr: " ", price: "0.20" }))).toEqual({
            name: "Garlic mayo",
            nameAr: null,
            keetaPrice: 0.2,
            source: null,
        });
    });

    it("sends the typed price when it is the owner's", () => {
        expect(toOptionUpdateRequest(draft({ name: "Dip", price: "0.35" }), FREE, false)).toEqual({ name: "Dip", nameAr: null, keetaPrice: 0.35 });
    });

    it("sends a locked price back exactly as stored, whatever the draft holds", () => {
        const option = makeOption({ keetaPrice: 0.5 });

        expect(toOptionUpdateRequest(draft({ name: "Mushroom", price: "9" }), option, true)).toEqual({
            name: "Mushroom",
            nameAr: null,
            keetaPrice: 0.5,
        });
    });

    it("sees no change in a draft that writes what is stored", () => {
        expect(optionBasicsChanged(draftFromOption(FREE), FREE, false)).toBe(false);
        expect(optionBasicsChanged({ ...draftFromOption(FREE), price: "0.20" }, FREE, false)).toBe(false);
    });

    it("sees a renamed or repriced option as changed", () => {
        expect(optionBasicsChanged({ ...draftFromOption(FREE), name: "Aioli" }, FREE, false)).toBe(true);
        expect(optionBasicsChanged({ ...draftFromOption(FREE), price: "0.3" }, FREE, false)).toBe(true);
    });
});

describe("optionDraft: the related product", () => {
    it("sends the product with its kind, and no kind without a product", () => {
        expect(toRelatedProductRequest({ relatedProductId: 12, relatedKind: "SKU" })).toEqual({ productId: 12, kind: "SKU" });
        expect(toRelatedProductRequest({ relatedProductId: 12, relatedKind: "SPU" })).toEqual({ productId: 12, kind: "SPU" });
        expect(toRelatedProductRequest({ relatedProductId: null, relatedKind: "SKU" })).toEqual({ productId: null, kind: null });
    });

    it("reads the relation an option holds in the shape a request carries", () => {
        expect(relationOf(makeOption({ relatedProductId: 12, relatedKind: "SKU" }))).toEqual({ productId: 12, kind: "SKU" });
        expect(relationOf(makeOption({ relatedProductId: null, relatedKind: null }))).toEqual({ productId: null, kind: null });
    });

    it("compares two relations by product and kind", () => {
        expect(sameRelation({ productId: 12, kind: "SKU" }, { productId: 12, kind: "SKU" })).toBe(true);
        expect(sameRelation({ productId: 12, kind: "SKU" }, { productId: 12, kind: "SPU" })).toBe(false);
        expect(sameRelation({ productId: null, kind: null }, { productId: 12, kind: "SKU" })).toBe(false);
    });

    it("names a product choice by its name and its category, or by its code", () => {
        const categories = [makeKeetaCategory({ id: 1, displayName: "Pizza" })];

        expect(productChoiceLabel(makeProductSummary({ displayName: "Margherita M", categoryId: 1 }), categories)).toBe("Margherita M · Pizza");
        expect(productChoiceLabel(makeProductSummary({ displayName: null, code: "spu-12", categoryId: 99 }), categories)).toBe("spu-12");
    });
});

describe("optionDraft: the rules", () => {
    it("requires a name for a new option and a free one, not for one made from something", () => {
        expect(isOptionNameRequired(null)).toBe(true);
        expect(isOptionNameRequired(FREE)).toBe(true);
        expect(isOptionNameRequired(makeOption({ sourceKind: "EXTRA" }))).toBe(false);
        expect(isOptionNameRequired(makeOption({ sourceKind: null, flag: "THIN" }))).toBe(false);
    });

    it.each([
        ["EXTRA", "CUSTOM", true],
        ["TOPPING", "DRIZZLE", true],
        ["COMPONENT", "REMOVE", false],
        ["MENU_ITEM", "COMBO_DRINK", false],
        [null, "CUSTOM", false],
        [null, "BETTER_TOGETHER", true],
        ["MENU_ITEM", "BETTER_TOGETHER", true],
    ] as const)("locks the price of a %s option in a %s group: %s (K5)", (sourceKind, role, locked) => {
        expect(isOptionPriceLocked(makeOption({ sourceKind }), makeGroup({ role }))).toBe(locked);
    });

    it("locks the option order of an ingredient-removal group only (K5)", () => {
        expect(isOptionOrderLocked({ role: "REMOVE" })).toBe(true);
        expect(isOptionOrderLocked({ role: "CUSTOM" })).toBe(false);
        expect(isOptionOrderLocked({ role: "EXTRAS_M" })).toBe(false);
    });
});
