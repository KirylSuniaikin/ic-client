import { describe, it, expect } from "@jest/globals";
import {
    draftFromIngredient,
    emptyIngredientDraft,
    ingredientErrors,
    isIngredientRenamed,
    perUnitHint,
    productUnitMismatch,
    toIngredientRequest,
    withDefaultShown,
} from "./ingredientDraft";
import type { IngredientDraft } from "./ingredientDraft";
import { makeIngredient } from "../menuEditorFixtures.testutil";
import { MEASURE_UNITS } from "../../../../shared/utils/unitFormat";

function draftWith(overrides: Partial<IngredientDraft>): IngredientDraft {
    return { ...emptyIngredientDraft("Mozzarella"), ...overrides };
}

describe("ingredientDraft: a new ingredient", () => {
    it("starts in grams, shown to customers and not removable by them (D9)", () => {
        expect(emptyIngredientDraft()).toEqual({
            name: "",
            unit: "GRAMS",
            label: "",
            labelAr: "",
            defaultDeletable: false,
            defaultShowToCustomer: true,
            productId: null,
            manualCost: "",
        });
    });

    it("carries the name it is prefilled with", () => {
        expect(emptyIngredientDraft("Truffle oil").name).toBe("Truffle oil");
    });
});

describe("ingredientDraft: a stored ingredient", () => {
    it("round-trips into a draft and back into the same request", () => {
        const ingredient = makeIngredient({
            name: "Pepperoni",
            unit: "PIECES",
            label: "Beef pepperoni",
            labelAr: "بيبروني",
            defaultDeletable: true,
            defaultShowToCustomer: true,
            productId: 12,
            manualCost: 4.5,
        });

        const draft = draftFromIngredient(ingredient);

        expect(draft).toEqual({
            name: "Pepperoni",
            unit: "PIECES",
            label: "Beef pepperoni",
            labelAr: "بيبروني",
            defaultDeletable: true,
            defaultShowToCustomer: true,
            productId: 12,
            manualCost: "4.5",
        });
        expect(toIngredientRequest(draft)).toEqual({
            name: "Pepperoni",
            unit: "PIECES",
            label: "Beef pepperoni",
            labelAr: "بيبروني",
            defaultDeletable: true,
            defaultShowToCustomer: true,
            productId: 12,
            manualCost: 4.5,
        });
    });

    it("shows missing labels and a missing manual cost as empty text", () => {
        const draft = draftFromIngredient(makeIngredient({ label: null, labelAr: null, manualCost: null, productId: null }));

        expect(draft).toMatchObject({ label: "", labelAr: "", manualCost: "", productId: null });
    });

    it("keeps a stored manual cost of zero as zero, not as no cost", () => {
        const draft = draftFromIngredient(makeIngredient({ manualCost: 0 }));

        expect(draft.manualCost).toBe("0");
        expect(ingredientErrors(draft).manualCost).toBeNull();
        expect(toIngredientRequest(draft).manualCost).toBe(0);
    });
});

describe("ingredientDraft: the Shown default", () => {
    it("turning it off turns Customer may remove off", () => {
        const draft = withDefaultShown(draftWith({ defaultDeletable: true }), false);

        expect(draft.defaultShowToCustomer).toBe(false);
        expect(draft.defaultDeletable).toBe(false);
    });

    it("turning it on leaves Customer may remove as it was", () => {
        expect(withDefaultShown(draftWith({ defaultShowToCustomer: false, defaultDeletable: false }), true)).toMatchObject({
            defaultShowToCustomer: true,
            defaultDeletable: false,
        });
        expect(withDefaultShown(draftWith({ defaultDeletable: true }), true).defaultDeletable).toBe(true);
    });
});

describe("ingredientDraft: validation", () => {
    it("accepts a name and no manual cost", () => {
        expect(ingredientErrors(draftWith({ manualCost: "" }))).toEqual({ name: null, manualCost: null });
    });

    it("asks for a name", () => {
        expect(ingredientErrors(draftWith({ name: "   " })).name).toBe("required");
        expect(ingredientErrors(draftWith({ name: "a".repeat(256) })).name).toBe("tooLong");
    });

    it.each([
        ["4,5", null],
        ["4.500", null],
        ["4.5005", "tooManyDecimals"],
        ["-1", "negative"],
        ["abc", "notNumber"],
        ["1,200.5", "notNumber"],
    ])("judges the manual cost %j: %s", (manualCost, problem) => {
        expect(ingredientErrors(draftWith({ manualCost })).manualCost).toBe(problem);
    });
});

describe("ingredientDraft: the request", () => {
    it("cleans the name, turns blank labels into null and reads a comma as the decimal point", () => {
        const request = toIngredientRequest(
            draftWith({ name: "  Truffle   oil ", label: "   ", labelAr: "", manualCost: "4,5", productId: null })
        );

        expect(request).toEqual({
            name: "Truffle oil",
            unit: "GRAMS",
            label: null,
            labelAr: null,
            defaultDeletable: false,
            defaultShowToCustomer: true,
            productId: null,
            manualCost: 4.5,
        });
    });

    it("sends no manual cost for an empty one", () => {
        expect(toIngredientRequest(draftWith({ manualCost: "" })).manualCost).toBeNull();
    });

    it("trims the labels it sends", () => {
        expect(toIngredientRequest(draftWith({ label: "  Mozzarella cheese ", labelAr: " جبنة " }))).toMatchObject({
            label: "Mozzarella cheese",
            labelAr: "جبنة",
        });
    });

    it("never sends a removable line that customers cannot see, which the contract refuses", () => {
        const request = toIngredientRequest(draftWith({ defaultShowToCustomer: false, defaultDeletable: true }));

        expect(request).toMatchObject({ defaultShowToCustomer: false, defaultDeletable: false });
    });
});

describe("ingredientDraft: perUnitHint", () => {
    it("divides a per-kilogram cost into a per-gram cost", () => {
        expect(perUnitHint(draftWith({ unit: "GRAMS", manualCost: "4.5" }))).toBe("0.004500");
        expect(perUnitHint(draftWith({ unit: "GRAMS", manualCost: "4,5" }))).toBe("0.004500");
    });

    it("divides a per-litre cost into a per-millilitre cost", () => {
        expect(perUnitHint(draftWith({ unit: "ML", manualCost: "2" }))).toBe("0.002000");
    });

    // A three-decimal cost per kilogram divided by a thousand is a six-decimal cost per gram: no figure may round.
    it.each([
        ["0.001", "0.000001"],
        ["0.005", "0.000005"],
        ["7.777", "0.007777"],
        ["1234.567", "1.234567"],
        ["0", "0.000000"],
    ])("shows %s per kilogram as %s per gram, exactly", (manualCost, hint) => {
        expect(perUnitHint(draftWith({ unit: "GRAMS", manualCost }))).toBe(hint);
    });

    it("has no hint for pieces, whose cost is already per piece", () => {
        expect(perUnitHint(draftWith({ unit: "PIECES", manualCost: "4.5" }))).toBeNull();
    });

    it.each(["", "   ", "abc", "-1", "4.5005"])("has no hint for the manual cost %j", manualCost => {
        expect(perUnitHint(draftWith({ unit: "GRAMS", manualCost }))).toBeNull();
    });
});

describe("ingredientDraft: productUnitMismatch", () => {
    it.each(MEASURE_UNITS)("is false when product and ingredient are both %s", unit => {
        expect(productUnitMismatch(unit, unit)).toBe(false);
    });

    it("is true when both units are known and differ", () => {
        expect(productUnitMismatch("PIECES", "GRAMS")).toBe(true);
        expect(productUnitMismatch("GRAMS", "ML")).toBe(true);
        expect(productUnitMismatch("ML", "PIECES")).toBe(true);
    });

    it("is false while the product has no unit, or one the web does not know", () => {
        expect(productUnitMismatch(null, "GRAMS")).toBe(false);
        expect(productUnitMismatch(undefined, "GRAMS")).toBe(false);
        expect(productUnitMismatch("", "GRAMS")).toBe(false);
        expect(productUnitMismatch("KG", "GRAMS")).toBe(false);
    });
});

describe("ingredientDraft: isIngredientRenamed", () => {
    const stored = makeIngredient({ name: "Mozzarella" });

    it("is false for a new ingredient, whatever its name", () => {
        expect(isIngredientRenamed(draftWith({ name: "Anything" }), null)).toBe(false);
    });

    it("is false while the name is the stored one, even typed with stray spaces", () => {
        expect(isIngredientRenamed(draftFromIngredient(stored), stored)).toBe(false);
        expect(isIngredientRenamed(draftWith({ name: "  Mozzarella " }), stored)).toBe(false);
    });

    it("is true once the name differs, and false again when it is typed back", () => {
        expect(isIngredientRenamed(draftWith({ name: "Mozzarella cheese" }), stored)).toBe(true);
        expect(isIngredientRenamed(draftWith({ name: "mozzarella" }), stored)).toBe(true);
        expect(isIngredientRenamed(draftWith({ name: "Mozzarella" }), stored)).toBe(false);
    });
});
