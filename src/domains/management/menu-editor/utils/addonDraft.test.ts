import { describe, it, expect } from "@jest/globals";
import {
    AddonDraftInvalidError,
    draftFromExtra,
    draftFromTopping,
    emptyExtraDraft,
    emptyToppingDraft,
    extraErrors,
    hasExtraErrors,
    hasToppingErrors,
    isAddonRenamed,
    shownError,
    toExtraRequest,
    toToppingRequest,
    toppingErrors,
} from "./addonDraft";
import type { ExtraDraft, ExtraSizeDraft, ToppingDraft } from "./addonDraft";
import { PIZZA_SIZES } from "./menuRules";
import { CLEARED_PHOTO, UNCHANGED_PHOTO, uploadedPhoto } from "./photoDraft";
import type { MenuSize } from "../types";
import { makeExtraGroup, makeMenuPhoto, makeTopping } from "../menuEditorFixtures.testutil";

function withSize(draft: ExtraDraft, size: MenuSize, changes: Partial<ExtraSizeDraft>): ExtraDraft {
    return { ...draft, sizes: draft.sizes.map(row => (row.size === size ? { ...row, ...changes } : row)) };
}

function rowOf(draft: ExtraDraft, size: MenuSize): ExtraSizeDraft {
    const row = draft.sizes.find(candidate => candidate.size === size);
    if (row === undefined) throw new Error(`the draft has no ${size} row`);
    return row;
}

/** A new extra with all three sizes priced, as the sheet would hold it just before Create. */
function filledNewExtra(): ExtraDraft {
    let draft: ExtraDraft = { ...emptyExtraDraft(), name: "  Jalapeno   Slices " };
    draft = withSize(draft, "S", { price: "0,3", keetaPrice: "0.35" });
    draft = withSize(draft, "M", { price: "0.4", keetaPrice: "0.450" });
    draft = withSize(draft, "L", { price: "0.5", keetaPrice: "0.55" });
    return draft;
}

describe("addonDraft: a new extra", () => {
    it("starts empty, in S, M and L, and not offered in any size (D1)", () => {
        expect(emptyExtraDraft()).toEqual({
            name: "",
            nameAr: "",
            photo: UNCHANGED_PHOTO,
            sizes: [
                { size: "S", extraId: null, price: "", keetaPrice: "", storedKeetaPrice: null, available: false },
                { size: "M", extraId: null, price: "", keetaPrice: "", storedKeetaPrice: null, available: false },
                { size: "L", extraId: null, price: "", keetaPrice: "", storedKeetaPrice: null, available: false },
            ],
        });
    });

    it("needs a name and both prices in every size", () => {
        const errors = extraErrors(emptyExtraDraft(), true);

        expect(errors.name).toBe("required");
        for (const size of PIZZA_SIZES) {
            expect(errors.sizes[size]).toEqual({ price: "required", keetaPrice: "required" });
        }
        expect(hasExtraErrors(errors)).toBe(true);
    });

    it("sends the exact request: the name cleaned, commas read, every size, not offered", () => {
        const draft = filledNewExtra();

        expect(hasExtraErrors(extraErrors(draft, true))).toBe(false);
        expect(toExtraRequest(draft)).toEqual({
            name: "Jalapeno Slices",
            nameAr: null,
            photoId: null,
            clearPhoto: false,
            sizes: [
                { extraId: null, size: "S", price: 0.3, keetaPrice: 0.35, available: false },
                { extraId: null, size: "M", price: 0.4, keetaPrice: 0.45, available: false },
                { extraId: null, size: "L", price: 0.5, keetaPrice: 0.55, available: false },
            ],
        });
    });

    it("sends the Arabic name trimmed, a blank one as null, and the offered switches as set", () => {
        const draft = withSize({ ...filledNewExtra(), nameAr: "  هالبينو " }, "M", { available: true });

        const request = toExtraRequest(draft);

        expect(request.nameAr).toBe("هالبينو");
        expect(request.sizes.map(row => row.available)).toEqual([false, true, false]);
        expect(toExtraRequest({ ...draft, nameAr: "   " }).nameAr).toBeNull();
    });

    it("sends the uploaded photo's id, or a clear, with the photo fields", () => {
        expect(toExtraRequest({ ...filledNewExtra(), photo: uploadedPhoto(makeMenuPhoto({ id: 41 })) })).toMatchObject({ photoId: 41, clearPhoto: false });
        expect(toExtraRequest({ ...filledNewExtra(), photo: CLEARED_PHOTO })).toMatchObject({ photoId: null, clearPhoto: true });
        expect(toExtraRequest(filledNewExtra())).toMatchObject({ photoId: null, clearPhoto: false });
    });
});

describe("addonDraft: the name", () => {
    it("is required, and cleaned before it is judged", () => {
        expect(extraErrors({ ...filledNewExtra(), name: "   " }, true).name).toBe("required");
        expect(extraErrors({ ...filledNewExtra(), name: "x   y" }, true).name).toBeNull();
    });

    it("fits 255 characters once cleaned and no more", () => {
        expect(extraErrors({ ...filledNewExtra(), name: "x".repeat(255) }, true).name).toBeNull();
        expect(extraErrors({ ...filledNewExtra(), name: "x".repeat(256) }, true).name).toBe("tooLong");
    });
});

describe("addonDraft: the prices of an extra", () => {
    it("allows two decimals in both prices, with trailing zeros", () => {
        const draft = withSize(filledNewExtra(), "S", { price: "0.30", keetaPrice: "0.350" });

        expect(extraErrors(draft, true).sizes.S).toEqual({ price: null, keetaPrice: null });
    });

    it("refuses a third decimal in our price and in the Keeta price", () => {
        const draft = withSize(filledNewExtra(), "S", { price: "0.305", keetaPrice: "0.355" });

        expect(extraErrors(draft, true).sizes.S).toEqual({ price: "tooManyDecimals", keetaPrice: "tooManyDecimals" });
    });

    it("refuses text that is not a figure, and a negative one", () => {
        const draft = withSize(withSize(filledNewExtra(), "S", { price: "abc" }), "M", { keetaPrice: "-1" });

        const errors = extraErrors(draft, true);

        expect(errors.sizes.S.price).toBe("notNumber");
        expect(errors.sizes.M.keetaPrice).toBe("negative");
    });

    it("reads a comma as the decimal point and refuses a thousands separator", () => {
        expect(extraErrors(withSize(filledNewExtra(), "S", { price: "1,5" }), true).sizes.S.price).toBeNull();
        expect(extraErrors(withSize(filledNewExtra(), "S", { price: "1,800.5" }), true).sizes.S.price).toBe("notNumber");
    });
});

describe("addonDraft: a stored extra", () => {
    const STORED = makeExtraGroup({
        groupId: 20,
        name: "Extra Cheese",
        nameAr: "جبنة إضافية",
        sizes: [
            { extraId: 201, size: "S", price: 0.3, keetaPrice: 0.35, available: true },
            { extraId: 202, size: "M", price: 0.4, keetaPrice: null, available: false },
            { extraId: 203, size: "L", price: 0.5, keetaPrice: 0.55, available: true },
        ],
    });

    it("round-trips into a draft and back into the same sizes", () => {
        const draft = draftFromExtra(STORED);

        expect(draft).toEqual({
            name: "Extra Cheese",
            nameAr: "جبنة إضافية",
            photo: UNCHANGED_PHOTO,
            sizes: [
                { size: "S", extraId: 201, price: "0.3", keetaPrice: "0.35", storedKeetaPrice: 0.35, available: true },
                { size: "M", extraId: 202, price: "0.4", keetaPrice: "", storedKeetaPrice: null, available: false },
                { size: "L", extraId: 203, price: "0.5", keetaPrice: "0.55", storedKeetaPrice: 0.55, available: true },
            ],
        });
        expect(toExtraRequest(draft)).toEqual({
            name: "Extra Cheese",
            nameAr: "جبنة إضافية",
            photoId: null,
            clearPhoto: false,
            sizes: [
                { extraId: 201, size: "S", price: 0.3, keetaPrice: 0.35, available: true },
                { extraId: 202, size: "M", price: 0.4, keetaPrice: null, available: false },
                { extraId: 203, size: "L", price: 0.5, keetaPrice: 0.55, available: true },
            ],
        });
    });

    it("keeps the id of every size, in S, M, L order even when the server listed them otherwise", () => {
        const draft = draftFromExtra({ ...STORED, sizes: [...STORED.sizes].reverse() });

        expect(draft.sizes.map(row => [row.size, row.extraId])).toEqual([["S", 201], ["M", 202], ["L", 203]]);
    });

    it("shows a missing nameAr as empty text", () => {
        expect(draftFromExtra({ ...STORED, nameAr: null }).nameAr).toBe("");
    });

    it("has no error as it stands", () => {
        expect(hasExtraErrors(extraErrors(draftFromExtra(STORED), false))).toBe(false);
    });

    it("cannot have a stored Keeta price emptied: the server would read null as leave it", () => {
        const draft = withSize(draftFromExtra(STORED), "S", { keetaPrice: "" });

        expect(extraErrors(draft, false).sizes.S).toEqual({ price: null, keetaPrice: "required" });
    });

    it("lets a size that never had a Keeta price stay without one, and sends null", () => {
        const draft = draftFromExtra(STORED);

        expect(extraErrors(draft, false).sizes.M.keetaPrice).toBeNull();
        expect(toExtraRequest(draft).sizes[1].keetaPrice).toBeNull();
    });

    it("needs our price in every size it has", () => {
        const draft = withSize(draftFromExtra(STORED), "L", { price: "" });

        expect(extraErrors(draft, false).sizes.L.price).toBe("required");
    });

    it("sends only the edit when one price changes, keeping every id", () => {
        const draft = withSize(draftFromExtra(STORED), "M", { price: "0,45" });

        expect(toExtraRequest(draft).sizes.map(row => [row.extraId, row.price])).toEqual([[201, 0.3], [202, 0.45], [203, 0.5]]);
    });
});

describe("addonDraft: an extra missing a size", () => {
    const TWO_SIZES = makeExtraGroup({
        sizes: [
            { extraId: 202, size: "M", price: 0.4, keetaPrice: 0.45, available: true },
            { extraId: 203, size: "L", price: 0.5, keetaPrice: 0.55, available: true },
        ],
    });

    it("gets an empty, not offered row for the size it lacks", () => {
        const draft = draftFromExtra(TWO_SIZES);

        expect(rowOf(draft, "S")).toEqual({ size: "S", extraId: null, price: "", keetaPrice: "", storedKeetaPrice: null, available: false });
    });

    it("leaves that row out of the request, and out of the errors, while it is empty", () => {
        const draft = draftFromExtra(TWO_SIZES);

        expect(extraErrors(draft, false).sizes.S).toEqual({ price: null, keetaPrice: null });
        expect(toExtraRequest(draft).sizes.map(row => row.size)).toEqual(["M", "L"]);
    });

    it("sends the row as a new size once the owner fills it", () => {
        const draft = withSize(draftFromExtra(TWO_SIZES), "S", { price: "0.3", keetaPrice: "0.35", available: true });

        expect(extraErrors(draft, false).sizes.S).toEqual({ price: null, keetaPrice: null });
        expect(toExtraRequest(draft).sizes[0]).toEqual({ extraId: null, size: "S", price: 0.3, keetaPrice: 0.35, available: true });
    });

    it("needs both prices once either is typed", () => {
        expect(extraErrors(withSize(draftFromExtra(TWO_SIZES), "S", { price: "0.3" }), false).sizes.S).toEqual({ price: null, keetaPrice: "required" });
        expect(extraErrors(withSize(draftFromExtra(TWO_SIZES), "S", { keetaPrice: "0.35" }), false).sizes.S).toEqual({ price: "required", keetaPrice: null });
    });

    it("counts a blank-looking row as empty", () => {
        const draft = withSize(draftFromExtra(TWO_SIZES), "S", { price: "  ", keetaPrice: " " });

        expect(extraErrors(draft, false).sizes.S).toEqual({ price: null, keetaPrice: null });
        expect(toExtraRequest(draft).sizes).toHaveLength(2);
    });
});

describe("addonDraft: a request built from an unchecked draft", () => {
    it("is refused with a typed error instead of sending a made-up figure", () => {
        expect(() => toExtraRequest(withSize(emptyExtraDraft(), "S", { price: "abc", keetaPrice: "1" }))).toThrow(AddonDraftInvalidError);
        expect(() => toToppingRequest(emptyToppingDraft())).toThrow(AddonDraftInvalidError);
    });
});

describe("addonDraft: a drizzle", () => {
    const STORED = makeTopping({ id: 30, name: "Ranch Drizzle", nameAr: "صوص رانش", price: 0.3, keetaPrice: 0.35, available: true });

    function toppingWith(changes: Partial<ToppingDraft>): ToppingDraft {
        return { ...draftFromTopping(STORED), ...changes };
    }

    it("starts empty and not offered (D1)", () => {
        expect(emptyToppingDraft()).toEqual({
            name: "",
            nameAr: "",
            price: "",
            keetaPrice: "",
            storedKeetaPrice: null,
            available: false,
            photo: UNCHANGED_PHOTO,
        });
    });

    it("needs a name and both prices when new", () => {
        const errors = toppingErrors(emptyToppingDraft(), true);

        expect(errors).toEqual({ name: "required", price: "required", keetaPrice: "required" });
        expect(hasToppingErrors(errors)).toBe(true);
    });

    it("sends the exact request for a new drizzle: cleaned name, commas read, not offered", () => {
        const draft: ToppingDraft = { ...emptyToppingDraft(), name: " Garlic   Drizzle ", nameAr: " ثوم ", price: "0,3", keetaPrice: "0.35" };

        expect(hasToppingErrors(toppingErrors(draft, true))).toBe(false);
        expect(toToppingRequest(draft)).toEqual({
            name: "Garlic Drizzle",
            nameAr: "ثوم",
            price: 0.3,
            keetaPrice: 0.35,
            available: false,
            photoId: null,
            clearPhoto: false,
        });
    });

    it("round-trips a stored drizzle into the same request", () => {
        const draft = draftFromTopping(STORED);

        expect(draft).toEqual({
            name: "Ranch Drizzle",
            nameAr: "صوص رانش",
            price: "0.3",
            keetaPrice: "0.35",
            storedKeetaPrice: 0.35,
            available: true,
            photo: UNCHANGED_PHOTO,
        });
        expect(toToppingRequest(draft)).toEqual({
            name: "Ranch Drizzle",
            nameAr: "صوص رانش",
            price: 0.3,
            keetaPrice: 0.35,
            available: true,
            photoId: null,
            clearPhoto: false,
        });
    });

    it("allows two decimals and refuses a third, in both prices", () => {
        expect(toppingErrors(toppingWith({ price: "0.30", keetaPrice: "0.350" }), false)).toEqual({ name: null, price: null, keetaPrice: null });
        expect(toppingErrors(toppingWith({ price: "0.305", keetaPrice: "0.355" }), false)).toEqual({
            name: null,
            price: "tooManyDecimals",
            keetaPrice: "tooManyDecimals",
        });
    });

    it("cannot have a stored Keeta price emptied", () => {
        expect(toppingErrors(toppingWith({ keetaPrice: "" }), false).keetaPrice).toBe("required");
    });

    it("lets a drizzle that never had a Keeta price stay without one, and sends null", () => {
        const draft = draftFromTopping(makeTopping({ keetaPrice: null }));

        expect(toppingErrors(draft, false).keetaPrice).toBeNull();
        expect(toToppingRequest(draft).keetaPrice).toBeNull();
    });

    it("needs a Keeta price when creating even if the stored one is somehow null", () => {
        expect(toppingErrors({ ...emptyToppingDraft(), name: "x", price: "1" }, true).keetaPrice).toBe("required");
    });

    it("sends the photo fields of the draft", () => {
        expect(toToppingRequest(toppingWith({ photo: uploadedPhoto(makeMenuPhoto({ id: 41 })) }))).toMatchObject({ photoId: 41, clearPhoto: false });
        expect(toToppingRequest(toppingWith({ photo: CLEARED_PHOTO }))).toMatchObject({ photoId: null, clearPhoto: true });
    });

    it("judges the name as the other forms do", () => {
        expect(toppingErrors(toppingWith({ name: "  " }), false).name).toBe("required");
        expect(toppingErrors(toppingWith({ name: "x".repeat(256) }), false).name).toBe("tooLong");
    });
});

describe("addonDraft: rename detection", () => {
    it("is true only when the cleaned name differs from the stored one", () => {
        expect(isAddonRenamed("Extra Cheese", "Extra Cheese")).toBe(false);
        expect(isAddonRenamed("  Extra   Cheese ", "Extra Cheese")).toBe(false);
        expect(isAddonRenamed("Extra Cheddar", "Extra Cheese")).toBe(true);
        expect(isAddonRenamed("extra cheese", "Extra Cheese")).toBe(true);
    });

    it("is false when nothing is stored yet", () => {
        expect(isAddonRenamed("Anything", null)).toBe(false);
    });
});

describe("addonDraft: when an error shows (D3)", () => {
    it("holds back required until Save was pressed, and shows everything else at once", () => {
        expect(shownError("required", false)).toBeNull();
        expect(shownError("required", true)).toBe("required");
        expect(shownError("tooLong", false)).toBe("tooLong");
        expect(shownError("tooManyDecimals", false)).toBe("tooManyDecimals");
        expect(shownError(null, true)).toBeNull();
    });
});
