import { describe, it, expect } from "@jest/globals";
import { makeModifierOption, onePrice, perSizePrices } from "../modifierGroupFixtures.testutil";
import { CLEARED_PHOTO, uploadedPhoto } from "./photoDraft";
import {
    OptionDraftInvalidError,
    draftFromOption,
    emptyOptionDraft,
    hasOptionErrors,
    isOptionLocked,
    newRecipeLine,
    optionErrors,
    recipeSizes,
    toOptionRequest,
} from "./modifierOptionDraft";
import type { OptionDraft, OptionGroupContext } from "./modifierOptionDraft";

const FREE: OptionGroupContext = {
    pricing: "ONE_PRICE",
    max: null,
    otherDefaults: 0,
    locked: { options: false, rule: false, pricing: true, archive: false },
    kind: "CHOICE",
};
const SYSTEM: OptionGroupContext = { ...FREE, locked: { options: true, rule: true, pricing: true, archive: true }, kind: "SYSTEM" };

function filled(overrides: Partial<OptionDraft> = {}): OptionDraft {
    return { ...emptyOptionDraft("ONE_PRICE"), name: "Ranch", prices: [{ size: null, price: "0.5", keetaPrice: "", storedKeetaPrice: null, offered: true }], ...overrides };
}

describe("emptyOptionDraft", () => {
    it("starts with one offered price for ONE_PRICE", () => {
        const draft = emptyOptionDraft("ONE_PRICE");

        expect(draft.prices).toEqual([{ size: null, price: "", keetaPrice: "", storedKeetaPrice: null, offered: true }]);
        expect(draft.isNew).toBe(false);
        expect(draft.isDefault).toBe(false);
        expect(draft.recipe).toEqual([]);
    });

    it("starts with S, M and L all offered for PER_SIZE", () => {
        const draft = emptyOptionDraft("PER_SIZE");

        expect(draft.prices.map(row => [row.size, row.offered])).toEqual([["S", true], ["M", true], ["L", true]]);
    });
});

describe("draftFromOption", () => {
    it("types every figure and puts the sizes in S, M, L order", () => {
        const option = makeModifierOption({
            nameAr: null,
            isNew: true,
            isDefault: true,
            prices: [...perSizePrices({ S: 0.3, M: 0.4, L: 0.5 }, { S: 0.35, M: 0.45, L: 0.55 })].reverse(),
        });

        const draft = draftFromOption(option);

        expect(draft.nameAr).toBe("");
        expect(draft.isNew).toBe(true);
        expect(draft.isDefault).toBe(true);
        expect(draft.prices.map(row => [row.size, row.price, row.keetaPrice, row.storedKeetaPrice])).toEqual([
            ["S", "0.3", "0.35", 0.35],
            ["M", "0.4", "0.45", 0.45],
            ["L", "0.5", "0.55", 0.55],
        ]);
    });

    it("keeps an un-offered size un-offered and an empty Keeta price empty", () => {
        const prices = perSizePrices({ S: 1, M: 2, L: 3 }).map(row => (row.size === "M" ? { ...row, offered: false } : row));

        const draft = draftFromOption(makeModifierOption({ prices }));

        expect(draft.prices.map(row => row.offered)).toEqual([true, false, true]);
        expect(draft.prices.every(row => row.keetaPrice === "" && row.storedKeetaPrice === null)).toBe(true);
    });
});

describe("optionErrors", () => {
    it.each([
        ["a blank name", { name: "  " }, "name", "required"],
        ["a name over 255 characters", { name: "x".repeat(256) }, "name", "tooLong"],
    ] as const)("reports %s", (_label, patch, field, expected) => {
        expect(optionErrors(filled(patch), FREE)[field]).toBe(expected);
    });

    it.each([
        ["", "required"],
        ["abc", "notNumber"],
        ["-1", "negative"],
        ["1.234", "tooManyDecimals"],
    ] as const)("reports the price %p as %s", (price, expected) => {
        const draft = filled({ prices: [{ size: null, price, keetaPrice: "", storedKeetaPrice: null, offered: true }] });

        expect(optionErrors(draft, FREE).prices[0].price).toBe(expected);
    });

    it("lets a new option go without a Keeta price", () => {
        expect(optionErrors(filled(), FREE).prices[0].keetaPrice).toBeNull();
    });

    it("requires the Keeta price once one is stored", () => {
        const draft = filled({ prices: [{ size: null, price: "0.5", keetaPrice: "", storedKeetaPrice: 0.4, offered: true }] });

        expect(optionErrors(draft, FREE).prices[0].keetaPrice).toBe("required");
    });

    it("refuses a malformed Keeta price", () => {
        const draft = filled({ prices: [{ size: null, price: "0.5", keetaPrice: "1.234", storedKeetaPrice: null, offered: true }] });

        expect(optionErrors(draft, FREE).prices[0].keetaPrice).toBe("tooManyDecimals");
    });

    it("needs at least one offered size", () => {
        const draft = emptyOptionDraft("PER_SIZE");
        const none = { ...draft, name: "Bacon", prices: draft.prices.map(row => ({ ...row, price: "1", offered: false })) };

        expect(optionErrors(none, { ...FREE, pricing: "PER_SIZE" }).sizeNeeded).toBe(true);
        expect(optionErrors({ ...none, prices: none.prices.map((row, index) => ({ ...row, offered: index === 1 })) }, FREE).sizeNeeded).toBe(false);
    });

    it.each([
        [1, 0, true, false],
        [1, 1, true, true],
        [2, 1, true, false],
        [2, 2, true, true],
        [null, 5, true, false],
        [1, 1, false, false],
    ] as const)("with max %p and %p other defaults, default=%p gives defaultsAboveMax=%p", (max, otherDefaults, isDefault, expected) => {
        expect(optionErrors(filled({ isDefault }), { ...FREE, max, otherDefaults }).defaultsAboveMax).toBe(expected);
    });

    it("does not check the defaults of a locked group", () => {
        expect(optionErrors(filled({ isDefault: true }), { ...SYSTEM, max: 1, otherDefaults: 1 }).defaultsAboveMax).toBe(false);
    });

    it("has no error on a valid draft, and hasOptionErrors sees each kind", () => {
        expect(hasOptionErrors(optionErrors(filled(), FREE))).toBe(false);
        expect(hasOptionErrors(optionErrors(filled({ name: "" }), FREE))).toBe(true);
        expect(hasOptionErrors(optionErrors(filled({ isDefault: true }), { ...FREE, max: 1, otherDefaults: 1 }))).toBe(true);
    });
});

describe("isOptionLocked", () => {
    it("is true for a group with locked options or a SYSTEM kind", () => {
        expect(isOptionLocked(FREE)).toBe(false);
        expect(isOptionLocked(SYSTEM)).toBe(true);
        expect(isOptionLocked({ ...FREE, kind: "SYSTEM" })).toBe(true);
    });
});

describe("toOptionRequest", () => {
    it("maps a new option: cleaned name, null Keeta price, null Arabic name, no photo", () => {
        const request = toOptionRequest(filled({ name: "  Ranch   dip ", nameAr: "  ", isNew: true }));

        expect(request).toEqual({
            name: "Ranch dip",
            nameAr: null,
            photoId: null,
            clearPhoto: false,
            isNew: true,
            isDefault: false,
            prices: [{ size: null, price: 0.5, keetaPrice: null, offered: true }],
            recipe: [],
        });
    });

    it.each([
        ["an uploaded photo", uploadedPhoto({ id: 9, url: "https://x/p.jpg", contentType: "image/jpeg", sizeBytes: 10, width: null, height: null, warnings: [] }), 9, false],
        ["a removed photo", CLEARED_PHOTO, null, true],
    ] as const)("sends %s", (_label, photo, photoId, clearPhoto) => {
        const request = toOptionRequest(filled({ photo }));

        expect(request.photoId).toBe(photoId);
        expect(request.clearPhoto).toBe(clearPhoto);
    });

    it("sends each size with its Keeta price and Offered flag", () => {
        const stored = makeModifierOption({ prices: perSizePrices({ S: 0.3, M: 0.4, L: 0.5 }, { S: 0.35, M: 0.45, L: 0.55 }).map(row => (row.size === "L" ? { ...row, offered: false } : row)) });

        expect(toOptionRequest(draftFromOption(stored)).prices).toEqual([
            { size: "S", price: 0.3, keetaPrice: 0.35, offered: true },
            { size: "M", price: 0.4, keetaPrice: 0.45, offered: true },
            { size: "L", price: 0.5, keetaPrice: 0.55, offered: false },
        ]);
    });

    it("sends the stored recipe back unchanged (the request is a full replace)", () => {
        const recipe = [
            { componentId: 7, componentName: "Cheese", unit: "GRAMS" as const, amounts: [{ size: "S" as const, amount: 10 }, { size: "M" as const, amount: 12.5 }, { size: "L" as const, amount: 0.0001 }] },
            { componentId: 8, componentName: "Chili", unit: "PIECES" as const, amounts: [{ size: null, amount: 2 }] },
        ];

        const request = toOptionRequest(draftFromOption(makeModifierOption({ recipe, prices: onePrice(1) })));

        expect(request.recipe).toEqual([
            { componentId: 7, amounts: [{ size: "S", amount: 10 }, { size: "M", amount: 12.5 }, { size: "L", amount: 0.0001 }] },
            { componentId: 8, amounts: [{ size: null, amount: 2 }] },
        ]);
    });

    it("sends an empty recipe as []", () => {
        expect(toOptionRequest(draftFromOption(makeModifierOption())).recipe).toEqual([]);
    });

    it("throws when it is built from a draft with a missing price", () => {
        expect(() => toOptionRequest(emptyOptionDraft("ONE_PRICE"))).toThrow(OptionDraftInvalidError);
    });
});

describe("recipe lines", () => {
    const CHEESE = { id: 7, name: "Cheese", unit: "GRAMS" as const };
    const PER_SIZE: OptionGroupContext = { ...FREE, pricing: "PER_SIZE" };

    it.each([
        ["ONE_PRICE", [null]],
        ["PER_SIZE", ["S", "M", "L"]],
    ] as const)("recipeSizes gives the sizes of %s", (pricing, expected) => {
        expect(recipeSizes(pricing)).toEqual(expected);
    });

    it("starts a new line with an empty amount for every size of the mode", () => {
        expect(newRecipeLine(CHEESE, "ONE_PRICE")).toEqual({ componentId: 7, componentName: "Cheese", unit: "GRAMS", amounts: [{ size: null, amount: "" }] });
        expect(newRecipeLine(CHEESE, "PER_SIZE").amounts.map(amount => amount.size)).toEqual(["S", "M", "L"]);
    });

    it.each([
        ["", "required"],
        ["0", "notPositive"],
        ["0.0", "notPositive"],
        ["-1", "negative"],
        ["abc", "notNumber"],
        ["1.23456", "tooManyDecimals"],
        ["0.0001", null],
        ["12,5", null],
    ] as const)("reports the amount %p as %s", (amount, expected) => {
        const draft = filled({ recipe: [{ ...newRecipeLine(CHEESE, "ONE_PRICE"), amounts: [{ size: null, amount }] }] });

        expect(optionErrors(draft, FREE).recipe[0].amounts).toEqual([expected]);
    });

    it("needs an amount for every size of a PER_SIZE group, and names the missing one", () => {
        const line = { ...newRecipeLine(CHEESE, "PER_SIZE"), amounts: [{ size: "S" as const, amount: "5" }, { size: "L" as const, amount: "7" }] };
        const draft = { ...emptyOptionDraft("PER_SIZE"), name: "Bacon", recipe: [line] };

        expect(optionErrors(draft, PER_SIZE).recipe[0].amounts).toEqual([null, "required", null]);
    });

    it("flags the second line of the same ingredient as a duplicate", () => {
        const line = { ...newRecipeLine(CHEESE, "ONE_PRICE"), amounts: [{ size: null, amount: "5" }] };

        const errors = optionErrors(filled({ recipe: [line, line] }), FREE).recipe;

        expect(errors.map(error => error.duplicate)).toEqual([false, true]);
        expect(hasOptionErrors(optionErrors(filled({ recipe: [line, line] }), FREE))).toBe(true);
    });

    it("blocks the save on an empty amount and passes a filled line into the request", () => {
        const empty = filled({ recipe: [newRecipeLine(CHEESE, "ONE_PRICE")] });
        const line = { ...newRecipeLine(CHEESE, "ONE_PRICE"), amounts: [{ size: null, amount: "2.5" }] };

        expect(hasOptionErrors(optionErrors(empty, FREE))).toBe(true);
        expect(toOptionRequest(filled({ recipe: [line] })).recipe).toEqual([{ componentId: 7, amounts: [{ size: null, amount: 2.5 }] }]);
    });
});
