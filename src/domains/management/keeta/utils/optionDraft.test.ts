import { describe, it, expect } from "@jest/globals";
import {
    DEFAULT_RELATED_KIND,
    basicsChanged,
    draftFromOption,
    emptyOptionDraft,
    isValidOptionPrice,
    productChoiceLabel,
    relationOf,
    sameRelation,
    sourceChoices,
    toOptionCreateRequest,
    toOptionUpdateRequest,
    toRelatedProductRequest,
} from "./optionDraft";
import { makeCategory, makeProductSummary, makeSources } from "../keetaCatalogFixtures.testutil";
import { makeOption } from "../keetaGroupFixtures.testutil";
import { KEETA_CHOSEN_SOURCE_KINDS } from "../types";
import type { KeetaOptionSourceKind } from "../types";
import enKeetaAdmin from "../../../../shared/i18n/locales/en/keetaAdmin.json";
import arKeetaAdmin from "../../../../shared/i18n/locales/ar/keetaAdmin.json";

// A record, not an array: adding a kind to KeetaOptionSourceKind fails `tsc` here until it is listed.
const SOURCE_KINDS: Record<KeetaOptionSourceKind, true> = {
    FLAG: true,
    EXTRA: true,
    TOPPING: true,
    COMPONENT: true,
    MENU_ITEM: true,
};

describe("optionDraft: the draft of an option", () => {
    it("starts a new option free, with no price and no relation, defaulting a related product to a size", () => {
        expect(emptyOptionDraft()).toEqual({
            sourceKind: null,
            sourceId: null,
            name: "",
            nameAr: "",
            price: "",
            relatedProductId: null,
            relatedKind: DEFAULT_RELATED_KIND,
            nestedGroupIds: [],
        });
        expect(DEFAULT_RELATED_KIND).toBe("SKU");
    });

    it("holds the stored overrides, price, relation and nested groups of an existing option", () => {
        const option = makeOption({
            name: "Mushroom",
            nameAr: "فطر",
            keetaPrice: 0.75,
            relatedProductId: 12,
            relatedKind: "SPU",
            nestedGroups: [
                { groupId: 4, code: "grp-4", displayName: "Dough", sequence: 10 },
                { groupId: 2, code: "grp-2", displayName: "Extras", sequence: 20 },
            ],
        });

        expect(draftFromOption(option)).toMatchObject({
            name: "Mushroom",
            nameAr: "فطر",
            price: "0.75",
            relatedProductId: 12,
            relatedKind: "SPU",
            nestedGroupIds: [4, 2],
        });
    });

    it("leaves an inherited name and a missing price empty", () => {
        const draft = draftFromOption(makeOption({ name: null, nameAr: null, keetaPrice: null }));

        expect(draft).toMatchObject({ name: "", nameAr: "", price: "" });
    });
});

describe("optionDraft: the price", () => {
    it.each(["", "  ", "0", "1", "0.5", "0.25", " 3.00 "])("accepts %j", text => {
        expect(isValidOptionPrice(text)).toBe(true);
    });

    it.each(["0.125", "-1", "1,5", "free", "1."])("refuses %j", text => {
        expect(isValidOptionPrice(text)).toBe(false);
    });
});

describe("optionDraft: the requests", () => {
    it("creates a free option from the trimmed names and the parsed price", () => {
        const request = toOptionCreateRequest({ ...emptyOptionDraft(), name: " Ranch ", nameAr: "", price: "0.50" });

        expect(request).toEqual({ name: "Ranch", nameAr: null, keetaPrice: 0.5, source: null });
    });

    it("creates a sourced option with the kind and id of its source", () => {
        const request = toOptionCreateRequest({ ...emptyOptionDraft(), sourceKind: "TOPPING", sourceId: 5 });

        expect(request.source).toEqual({ kind: "TOPPING", id: 5 });
    });

    it("makes a free option of a kind whose item has not been chosen yet", () => {
        const request = toOptionCreateRequest({ ...emptyOptionDraft(), sourceKind: "TOPPING", sourceId: null });

        expect(request.source).toBeNull();
    });

    it("updates only the names and the price", () => {
        expect(toOptionUpdateRequest({ ...emptyOptionDraft(), name: "Ranch", price: "" })).toEqual({
            name: "Ranch",
            nameAr: null,
            keetaPrice: null,
        });
    });
});

describe("optionDraft: the related product", () => {
    it("sends the product with its kind", () => {
        expect(toRelatedProductRequest({ relatedProductId: 12, relatedKind: "SKU" })).toEqual({ productId: 12, kind: "SKU" });
    });

    it("sends no kind when no product is chosen, whatever kind was last picked", () => {
        expect(toRelatedProductRequest({ relatedProductId: null, relatedKind: "SPU" })).toEqual({ productId: null, kind: null });
    });

    it("reads the relation an option holds in the shape a request carries", () => {
        expect(relationOf(makeOption({ relatedProductId: 12, relatedKind: "SPU" }))).toEqual({ productId: 12, kind: "SPU" });
        expect(relationOf(makeOption({ relatedProductId: null, relatedKind: null }))).toEqual({ productId: null, kind: null });
    });

    it("tells a changed product or kind from an unchanged relation", () => {
        const held = { productId: 12, kind: "SKU" } as const;

        expect(sameRelation(held, { productId: 12, kind: "SKU" })).toBe(true);
        expect(sameRelation(held, { productId: 12, kind: "SPU" })).toBe(false);
        expect(sameRelation(held, { productId: null, kind: null })).toBe(false);
    });

    it("names a product with its category, or alone when the category is not known", () => {
        const cola = makeProductSummary({ id: 21, displayName: "Cola", categoryId: 2 });
        const categories = [makeCategory({ id: 2, displayName: "Drinks" })];

        expect(productChoiceLabel(cola, categories)).toBe("Cola · Drinks");
        expect(productChoiceLabel(cola, [])).toBe("Cola");
        expect(productChoiceLabel(makeProductSummary({ displayName: null, code: "spu-9", categoryId: null }), categories)).toBe("spu-9");
    });
});

describe("optionDraft: what an option can be made from", () => {
    const sources = makeSources({
        extras: [
            { id: 8, name: "Mushrooms", size: "Medium" },
            { id: 9, name: "Olives", size: null },
        ],
        toppings: [{ id: 3, name: "Ranch" }],
        components: [
            { id: 1, name: "Olive", label: "Olives", removable: true },
            { id: 2, name: "Basil", label: null, removable: true },
        ],
    });

    it("labels an extra with its size, a drizzle by name and an ingredient by its customer label", () => {
        expect(sourceChoices(sources, "EXTRA", [])).toEqual([
            { id: 8, label: "Mushrooms Medium" },
            { id: 9, label: "Olives" },
        ]);
        expect(sourceChoices(sources, "TOPPING", [])).toEqual([{ id: 3, label: "Ranch" }]);
        expect(sourceChoices(sources, "COMPONENT", [])).toEqual([
            { id: 1, label: "Olives" },
            { id: 2, label: "Basil" },
        ]);
    });

    it("labels a menu item with its size and category", () => {
        expect(sourceChoices(sources, "MENU_ITEM", [])).toEqual([
            { id: 5, label: "Pepperoni Medium · Pizza" },
            { id: 6, label: "Tiramisu · Desserts" },
        ]);
    });

    it("leaves out the rows of that kind the group already offers, but not another kind's row with the same id", () => {
        const offered = [
            makeOption({ id: 90, sourceKind: "EXTRA", sourceId: 8 }),
            makeOption({ id: 91, sourceKind: "TOPPING", sourceId: 9 }),
        ];

        expect(sourceChoices(sources, "EXTRA", offered).map(choice => choice.id)).toEqual([9]);
    });

    it("offers nothing until the sources have been read", () => {
        expect(sourceChoices(null, "EXTRA", [])).toEqual([]);
    });
});

describe("optionDraft: whether the names or price changed", () => {
    const option = makeOption({ name: "Mushroom", nameAr: null, keetaPrice: 0.5 });

    it("sees an untouched draft as unchanged, whatever zeros the price was typed with", () => {
        const draft = { ...draftFromOption(option), price: "0.50" };

        expect(basicsChanged(draft, option)).toBe(false);
    });

    it.each([
        ["name", { name: "Mushrooms" }],
        ["Arabic name", { nameAr: "فطر" }],
        ["price", { price: "0.75" }],
        ["cleared price", { price: "" }],
    ])("sees a changed %s", (_label, change) => {
        expect(basicsChanged({ ...draftFromOption(option), ...change }, option)).toBe(true);
    });

    it("does not count a changed relation as a change of the basics", () => {
        expect(basicsChanged({ ...draftFromOption(option), relatedProductId: 12 }, option)).toBe(false);
    });
});

describe("optionDraft: the source kinds in both languages", () => {
    it.each([...Object.keys(SOURCE_KINDS), "FREE"])("has a label for %s in English and Arabic", kind => {
        expect(Object.keys(enKeetaAdmin.catalog.options.sourceKinds)).toContain(kind);
        expect(Object.keys(arKeetaAdmin.catalog.options.sourceKinds)).toContain(kind);
    });

    it("lets an owner build an option from every kind but a flag, which only the seed makes", () => {
        expect([...KEETA_CHOSEN_SOURCE_KINDS].sort()).toEqual(Object.keys(SOURCE_KINDS).filter(kind => kind !== "FLAG").sort());
    });
});
