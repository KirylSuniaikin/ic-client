import { describe, it, expect } from "@jest/globals";
import {
    draftFromOption,
    emptyOptionDraft,
    hasOptionErrors,
    isOptionNameRequired,
    isOptionOrderLocked,
    isOptionPriceLocked,
    optionBasicsChanged,
    optionDraftErrors,
    toOptionCreateRequest,
    toOptionUpdateRequest,
} from "./optionDraft";
import { makeGroup } from "../keetaCatalogFixtures.testutil";
import { makeOption } from "../keetaGroupFixtures.testutil";

const FREE = makeOption({ id: 501, sourceKind: null, sourceId: null, name: "Garlic mayo", displayName: "Garlic mayo", keetaPrice: 0.2 });

describe("optionDraft: the draft of an option", () => {
    it("starts a new option empty", () => {
        expect(emptyOptionDraft()).toEqual({ name: "", nameAr: "", price: "" });
    });

    it("holds the stored overrides and the price as text, leaving an inherited name empty", () => {
        expect(draftFromOption(makeOption({ name: null, nameAr: "فطر", keetaPrice: 0.5 }))).toEqual({ name: "", nameAr: "فطر", price: "0.5" });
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
        expect(optionDraftErrors({ name: "Dip", nameAr: "", price }, true).price).toBe(expected);
    });

    it("says whether anything blocks the save", () => {
        expect(hasOptionErrors(optionDraftErrors({ name: "Dip", nameAr: "", price: "0.2" }, true))).toBe(false);
        expect(hasOptionErrors(optionDraftErrors({ name: "Dip", nameAr: "", price: "x" }, true))).toBe(true);
    });
});

describe("optionDraft: the requests", () => {
    it("makes a new option from nothing, with the cleaned names and the parsed price", () => {
        expect(toOptionCreateRequest({ name: " Garlic   mayo ", nameAr: " ", price: "0.20" })).toEqual({
            name: "Garlic mayo",
            nameAr: null,
            keetaPrice: 0.2,
            source: null,
        });
    });

    it("sends the typed price when it is the owner's", () => {
        expect(toOptionUpdateRequest({ name: "Dip", nameAr: "", price: "0.35" }, FREE, false)).toEqual({ name: "Dip", nameAr: null, keetaPrice: 0.35 });
    });

    it("sends a locked price back exactly as stored, whatever the draft holds", () => {
        const option = makeOption({ keetaPrice: 0.5 });

        expect(toOptionUpdateRequest({ name: "Mushroom", nameAr: "", price: "9" }, option, true)).toEqual({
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
