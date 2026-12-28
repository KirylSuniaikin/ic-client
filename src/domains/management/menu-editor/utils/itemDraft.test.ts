import { describe, it, expect } from "@jest/globals";

import {
    ItemDraftInvalidError,
    draftFromGroup,
    emptyItemDraft,
    hasItemErrors,
    isItemDirty,
    isRenamed,
    itemErrors,
    toCostPreviewRequest,
    toSaveRequest,
    withCategory,
} from "./itemDraft";
import type { ItemDraft, ItemDraftErrors, SizeDraft } from "./itemDraft";
import { MENU_CATEGORIES, ruleFor } from "./menuRules";
import type { CategoryRule, MenuCategory, SizeKey } from "./menuRules";
import { CLEARED_PHOTO, uploadedPhoto } from "./photoDraft";
import { EMPTY_RECIPE, addRecipeRow, setRecipeAmount, setRecipeShown } from "./recipeDraft";
import type { RecipeDraft } from "./recipeDraft";
import type { CostPreviewRequest, ItemGroupSaveRequest, MenuItemGroupTO, SizeDetailTO } from "../types";
import {
    BUILT_IN_CATEGORIES,
    makeCategory,
    makeGroup,
    makeIngredient,
    makeMenuPhoto,
    makeRecipeLine,
    makeSizeDetail,
} from "../menuEditorFixtures.testutil";

const ONE_SIZE_CATEGORIES: MenuCategory[] = ["Brick Pizzas", "Baguette Pizzas", "Sides", "Sauces", "Beverages", "Ramadan"];

/** The live categories: the 8 built-ins, the custom "Wraps" (S/M/L) and the custom "Bowls" (one size). */
const CATEGORIES = [...BUILT_IN_CATEGORIES, makeCategory(), makeCategory({ id: 10, category: "Bowls", position: 100, sizes: "ONE", removableShown: false })];

/** The rule each function below is handed, as the form hands it: from the live categories. */
function ruleOf(category: string): CategoryRule {
    return ruleFor(category, CATEGORIES);
}

function emptyDraft(category: string): ItemDraft {
    return emptyItemDraft(category, ruleOf(category));
}

function fromGroup(group: MenuItemGroupTO): ItemDraft {
    return draftFromGroup(group, ruleOf(group.category));
}

function toCategory(draft: ItemDraft, category: string): ItemDraft {
    return withCategory(draft, category, ruleOf(category));
}

function errorsOf(draft: ItemDraft, creating: boolean): ItemDraftErrors {
    return itemErrors(draft, creating, ruleOf(draft.category));
}

function saveRequest(draft: ItemDraft): ItemGroupSaveRequest {
    return toSaveRequest(draft, ruleOf(draft.category));
}

function previewRequest(draft: ItemDraft): CostPreviewRequest | null {
    return toCostPreviewRequest(draft, ruleOf(draft.category));
}

/** A draft with the size rows' fields replaced by key. */
function withSizes(draft: ItemDraft, patches: Partial<Record<SizeKey, Partial<SizeDraft>>>): ItemDraft {
    return { ...draft, sizes: draft.sizes.map(row => ({ ...row, ...patches[row.key] })) };
}

function keys(draft: ItemDraft): SizeKey[] {
    return draft.sizes.map(row => row.key);
}

/** A pizza draft with a valid name and every price filled in. */
function validNewPizza(): ItemDraft {
    return withSizes(
        { ...emptyDraft("Pizzas"), name: "Truffle Pizza" },
        { S: { price: "3.5", keetaPrice: "3.9" }, M: { price: "4.5", keetaPrice: "4.95" }, L: { price: "5.5", keetaPrice: "5.99" } }
    );
}

function sidesGroup(overrides: Partial<MenuItemGroupTO> = {}): MenuItemGroupTO {
    return makeGroup({
        groupId: 30,
        category: "Sides",
        name: "Cheesy Garlic Baguette",
        nameAr: "باغيت بالجبن والثوم",
        description: "Garlic butter and mozzarella",
        descriptionAr: null,
        bestSeller: false,
        sizes: [
            makeSizeDetail({
                menuItemId: 301,
                size: null,
                price: 1.7,
                keetaPrice: 1.9,
                recipe: [makeRecipeLine({ componentId: 7, amount: 120, deletable: false, showToCustomer: true, position: 1 })],
            }),
        ],
        visibleBranchIds: ["branch-a"],
        ...overrides,
    });
}

describe("emptyItemDraft", () => {
    it("starts a pizza with its three sizes, every row new and every figure empty", () => {
        const draft = emptyDraft("Pizzas");

        expect(draft.category).toBe("Pizzas");
        expect(draft.sizes).toEqual([
            { key: "S", size: "S", menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null },
            { key: "M", size: "M", menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null },
            { key: "L", size: "L", menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null },
        ]);
    });

    it("starts every other creatable category with one size, which is null", () => {
        for (const category of ONE_SIZE_CATEGORIES) {
            expect(emptyDraft(category).sizes).toEqual([
                { key: "single", size: null, menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null },
            ]);
        }
    });

    it("starts a combo with no size rows at all, since combos are never created here", () => {
        expect(emptyDraft("Combo Deals").sizes).toEqual([]);
    });

    it("starts empty and hidden: no text, not a best seller, no photo change, no recipe, on no branch", () => {
        expect(emptyDraft("Sides")).toMatchObject({
            name: "",
            nameAr: "",
            description: "",
            descriptionAr: "",
            bestSeller: false,
            photo: { photoId: null, url: null, clear: false },
            recipe: { rows: [] },
            visibleBranchIds: [],
        });
    });

    it.each(MENU_CATEGORIES)("starts %s in its own category", category => {
        expect(emptyDraft(category).category).toBe(category);
    });
});

describe("withCategory", () => {
    it("rebuilds the size rows for the new category and keeps the other fields", () => {
        const typed: ItemDraft = { ...validNewPizza(), nameAr: "ترافل", bestSeller: true };

        const draft = toCategory(typed, "Sides");

        expect(draft.category).toBe("Sides");
        expect(keys(draft)).toEqual(["single"]);
        expect(draft).toMatchObject({ name: "Truffle Pizza", nameAr: "ترافل", bestSeller: true });
    });

    it("drops the prices of sizes the new category does not have", () => {
        const draft = toCategory(validNewPizza(), "Sides");

        expect(draft.sizes[0]).toMatchObject({ key: "single", price: "", keetaPrice: "" });
    });

    it("keeps the prices of a size the two categories share", () => {
        const sides = withSizes(emptyDraft("Sides"), { single: { price: "1,8", keetaPrice: "1.9" } });

        const draft = toCategory(sides, "Brick Pizzas");

        expect(draft.sizes).toEqual([{ key: "single", size: null, menuItemId: null, price: "1,8", keetaPrice: "1.9", storedKeetaPrice: null }]);
    });

    it("keeps every price when the category does not change its sizes", () => {
        const draft = toCategory(validNewPizza(), "Pizzas");

        expect(draft.sizes.map(row => [row.price, row.keetaPrice])).toEqual([["3.5", "3.9"], ["4.5", "4.95"], ["5.5", "5.99"]]);
    });

    it("gives a one-size item the three pizza sizes, empty, when it becomes a pizza", () => {
        const sides = withSizes(emptyDraft("Sides"), { single: { price: "1.8", keetaPrice: "1.9" } });

        const draft = toCategory(sides, "Pizzas");

        expect(keys(draft)).toEqual(["S", "M", "L"]);
        expect(draft.sizes.every(row => row.price === "" && row.keetaPrice === "")).toBe(true);
    });
});

describe("draftFromGroup", () => {
    it("starts a new item on Keeta, and copies a stored item's switch", () => {
        expect(emptyDraft("Pizzas").onKeeta).toBe(true);
        expect(fromGroup(makeGroup({ onKeeta: false })).onKeeta).toBe(false);
    });

    it("always sends the switch as a boolean, for a new item and a stored one", () => {
        const stored = fromGroup(makeGroup({ onKeeta: false }));

        expect(saveRequest(validNewPizza()).onKeeta).toBe(true);
        expect(saveRequest(stored).onKeeta).toBe(false);
    });

    it("turns the stored group into the form's texts", () => {
        const draft = fromGroup(makeGroup());

        expect(draft).toMatchObject({
            category: "Pizzas",
            name: "Pepperoni",
            nameAr: "بيبروني",
            description: "Beef pepperoni and mozzarella",
            descriptionAr: "",
            bestSeller: true,
            photo: { photoId: null, url: null, clear: false },
            visibleBranchIds: ["branch-a"],
        });
        expect(draft.sizes).toEqual([
            { key: "S", size: "S", menuItemId: 101, price: "3.5", keetaPrice: "3.9", storedKeetaPrice: 3.9 },
            { key: "M", size: "M", menuItemId: 102, price: "4.5", keetaPrice: "4.95", storedKeetaPrice: 4.95 },
            { key: "L", size: "L", menuItemId: 103, price: "5.5", keetaPrice: "5.99", storedKeetaPrice: 5.99 },
        ]);
    });

    it("reads missing optional texts as empty and a missing Keeta price as empty with nothing stored", () => {
        const group = makeGroup({
            nameAr: null,
            description: null,
            descriptionAr: null,
            sizes: [makeSizeDetail({ menuItemId: 101, size: "S", keetaPrice: null }), makeSizeDetail({ menuItemId: 102, size: "M" }), makeSizeDetail({ menuItemId: 103, size: "L" })],
        });

        const draft = fromGroup(group);

        expect(draft).toMatchObject({ nameAr: "", description: "", descriptionAr: "" });
        expect(draft.sizes[0]).toMatchObject({ keetaPrice: "", storedKeetaPrice: null });
    });

    it("puts the sizes in the order S, M, L whatever order they arrive in", () => {
        const sizes = makeGroup().sizes;

        const draft = fromGroup(makeGroup({ sizes: [sizes[2], sizes[0], sizes[1]] }));

        expect(keys(draft)).toEqual(["S", "M", "L"]);
    });

    it("adds a size a stored pizza lacks as a new row, so the group can be saved with all three (D6)", () => {
        const sizes = makeGroup().sizes;

        const draft = fromGroup(makeGroup({ sizes: [sizes[0], sizes[2]] }));

        expect(draft.sizes).toEqual([
            expect.objectContaining({ key: "S", menuItemId: 101 }),
            { key: "M", size: "M", menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null },
            expect.objectContaining({ key: "L", menuItemId: 103 }),
        ]);
    });

    it("adds all three sizes to a stored pizza that has just one of them", () => {
        const draft = fromGroup(makeGroup({ sizes: [makeGroup().sizes[1]] }));

        expect(keys(draft)).toEqual(["S", "M", "L"]);
        expect(draft.sizes.map(row => row.menuItemId)).toEqual([null, 102, null]);
    });

    it("adds nothing to a group of another category: its sizes are as stored", () => {
        expect(keys(fromGroup(sidesGroup()))).toEqual(["single"]);
        const combo = makeGroup({ category: "Combo Deals", name: "Pizza Combo", sizes: [makeGroup().sizes[0], makeGroup().sizes[2]] });
        expect(keys(fromGroup(combo))).toEqual(["S", "L"]);
        const unknown = makeGroup({ category: "Desserts", sizes: [makeGroup().sizes[1]] });
        expect(keys(fromGroup(unknown))).toEqual(["M"]);
    });

    it("reads the recipe of every size into the grid", () => {
        const draft = fromGroup(makeGroup());

        expect(draft.recipe.rows.map(row => row.name)).toEqual(["Mozzarella", "Pepperoni"]);
        expect(draft.recipe.rows[0].amounts).toEqual({ S: "90", M: "120", L: "160" });
    });

    it("does not share the group's list of branch ids", () => {
        const group = makeGroup();

        const draft = fromGroup(group);
        draft.visibleBranchIds.push("branch-b");

        expect(group.visibleBranchIds).toEqual(["branch-a"]);
    });
});

describe("itemErrors: the name", () => {
    it("requires a name, however many spaces are typed", () => {
        expect(errorsOf({ ...validNewPizza(), name: "" }, true).name).toBe("required");
        expect(errorsOf({ ...validNewPizza(), name: "    " }, true).name).toBe("required");
    });

    it("accepts 255 characters and refuses 256", () => {
        expect(errorsOf({ ...validNewPizza(), name: "a".repeat(255) }, true).name).toBeNull();
        expect(errorsOf({ ...validNewPizza(), name: "a".repeat(256) }, true).name).toBe("tooLong");
    });

    it("counts the name as it will be sent, with its spaces collapsed", () => {
        const padded = `${"a".repeat(255)}   `;

        expect(errorsOf({ ...validNewPizza(), name: padded }, true).name).toBeNull();
    });
});

describe("itemErrors: our price", () => {
    function priceError(text: string): string | null {
        const draft = withSizes(validNewPizza(), { S: { price: text } });
        return errorsOf(draft, true).sizes.S?.price ?? null;
    }

    it("is required, and a comma is the decimal point", () => {
        expect(priceError("")).toBe("required");
        expect(priceError("   ")).toBe("required");
        expect(priceError("3,5")).toBeNull();
        expect(priceError("3.50")).toBeNull();
    });

    it("allows two decimals and no more", () => {
        expect(priceError("3.55")).toBeNull();
        expect(priceError("3.505")).toBe("tooManyDecimals");
    });

    it("refuses what is not a figure, and a figure below zero", () => {
        expect(priceError("abc")).toBe("notNumber");
        expect(priceError("1,800.5")).toBe("notNumber");
        expect(priceError("-1")).toBe("negative");
    });

    it("is checked on every size of the draft by its key", () => {
        const draft = withSizes(validNewPizza(), { M: { price: "" }, L: { price: "x" } });

        const errors = errorsOf(draft, true);

        expect(errors.sizes.S).toEqual({ price: null, keetaPrice: null });
        expect(errors.sizes.M?.price).toBe("required");
        expect(errors.sizes.L?.price).toBe("notNumber");
    });
});

describe("itemErrors: the Keeta price", () => {
    function keetaError(category: MenuCategory, text: string, creating = true, patch: Partial<SizeDraft> = {}): string | null {
        const base = emptyDraft(category);
        const draft: ItemDraft = { ...base, name: "Item", sizes: base.sizes.map(row => ({ ...row, price: "1", keetaPrice: text, ...patch })) };
        return errorsOf(draft, creating).sizes[base.sizes[0].key]?.keetaPrice ?? null;
    }

    it("allows three decimals for a pizza and for most other items", () => {
        expect(keetaError("Pizzas", "4.950")).toBeNull();
        expect(keetaError("Pizzas", "4.999")).toBeNull();
        expect(keetaError("Pizzas", "4.9999")).toBe("tooManyDecimals");
        expect(keetaError("Sides", "1.905")).toBeNull();
        expect(keetaError("Beverages", "1.9051")).toBe("tooManyDecimals");
    });

    it("allows two decimals for a sauce, which Keeta sells as an option", () => {
        expect(keetaError("Sauces", "0.35")).toBeNull();
        expect(keetaError("Sauces", "0.355")).toBe("tooManyDecimals");
    });

    it("reads a comma as the decimal point, and refuses what is not a figure", () => {
        expect(keetaError("Pizzas", "4,95")).toBeNull();
        expect(keetaError("Pizzas", "four")).toBe("notNumber");
        expect(keetaError("Pizzas", "-4")).toBe("negative");
    });

    it("is required when the item is created", () => {
        expect(keetaError("Pizzas", "", true)).toBe("required");
        expect(keetaError("Pizzas", "  ", true)).toBe("required");
    });

    it("is required of a row that does not exist yet, even on an update", () => {
        expect(keetaError("Pizzas", "", false, { menuItemId: null })).toBe("required");
    });

    it("is required of a row that has one stored, since an empty one would read as leave it as it is", () => {
        expect(keetaError("Sides", "", false, { menuItemId: 301, storedKeetaPrice: 1.9 })).toBe("required");
    });

    it("may stay empty on an update when the row has none stored", () => {
        expect(keetaError("Sides", "", false, { menuItemId: 301, storedKeetaPrice: null })).toBeNull();
    });

    it("allows two decimals, the cautious rule, for a category the web does not know", () => {
        const draft = fromGroup(makeGroup({ category: "Desserts", name: "Tiramisu" }));

        expect(errorsOf(withSizes(draft, { S: { keetaPrice: "3.95" } }), false).sizes.S?.keetaPrice).toBeNull();
        expect(errorsOf(withSizes(draft, { S: { keetaPrice: "3.955" } }), false).sizes.S?.keetaPrice).toBe("tooManyDecimals");
    });
});

describe("itemErrors: a group as it was stored", () => {
    const STORED: Array<[string, MenuItemGroupTO]> = [
        ["a pizza", makeGroup()],
        ["a one-size item", sidesGroup()],
        ["a combo, whose name is locked", makeGroup({ category: "Combo Deals", name: "Pizza Combo", nameLocked: true })],
        ["an item of a category the web does not know", makeGroup({ category: "Desserts", name: "Tiramisu" })],
    ];

    it.each(STORED)("has no error for %s, so saving it untouched is allowed", (_, group) => {
        expect(hasItemErrors(errorsOf(fromGroup(group), false))).toBe(false);
    });

    it("holds a stored pizza that lacks a size to filling it in first (D6)", () => {
        const sizes = makeGroup().sizes;
        const draft = fromGroup(makeGroup({ sizes: [sizes[0], sizes[2]] }));

        const errors = errorsOf(draft, false);

        expect(errors.sizes.M).toEqual({ price: "required", keetaPrice: "required" });
        expect(errors.sizes.S).toEqual({ price: null, keetaPrice: null });
        expect(hasItemErrors(errors)).toBe(true);
    });
});

describe("hasItemErrors", () => {
    it("is false for a draft that is ready to send", () => {
        expect(hasItemErrors(errorsOf(validNewPizza(), true))).toBe(false);
    });

    it("is true for a name error, an error in our price and an error in the Keeta price", () => {
        expect(hasItemErrors(errorsOf({ ...validNewPizza(), name: "" }, true))).toBe(true);
        expect(hasItemErrors(errorsOf(withSizes(validNewPizza(), { M: { price: "" } }), true))).toBe(true);
        expect(hasItemErrors(errorsOf(withSizes(validNewPizza(), { L: { keetaPrice: "" } }), true))).toBe(true);
    });
});

describe("toSaveRequest: a new item", () => {
    it("sends the exact create body: the name cleaned, commas read, every size, the photo, no recipe, the switched-on branch", () => {
        const draft: ItemDraft = withSizes(
            {
                ...emptyDraft("Pizzas"),
                name: "  Truffle   Pizza ",
                nameAr: "بيتزا ترافل",
                bestSeller: true,
                photo: uploadedPhoto(makeMenuPhoto({ id: 41 })),
                visibleBranchIds: ["branch-a"],
            },
            { S: { price: "3,5", keetaPrice: "3.9" }, M: { price: "4.5", keetaPrice: "4.950" }, L: { price: "5.5", keetaPrice: "5.99" } }
        );

        const request = saveRequest(draft);

        const expected: ItemGroupSaveRequest = {
            category: "Pizzas",
            name: "Truffle Pizza",
            nameAr: "بيتزا ترافل",
            description: null,
            descriptionAr: null,
            bestSeller: true,
            isNew: false,
            photoId: 41,
            clearPhoto: false,
            sizes: [
                { menuItemId: null, size: "S", price: 3.5, keetaPrice: 3.9, recipe: [] },
                { menuItemId: null, size: "M", price: 4.5, keetaPrice: 4.95, recipe: [] },
                { menuItemId: null, size: "L", price: 5.5, keetaPrice: 5.99, recipe: [] },
            ],
            visibleBranchIds: ["branch-a"],
            onKeeta: true,
        };
        expect(request).toEqual(expected);
    });

    it("sends one null-size row for a one-size category", () => {
        const draft = withSizes({ ...emptyDraft("Sides"), name: "Fries" }, { single: { price: "1.2", keetaPrice: "1.3" } });

        expect(saveRequest(draft).sizes).toEqual([{ menuItemId: null, size: null, price: 1.2, keetaPrice: 1.3, recipe: [] }]);
    });

    it("sends blank optional texts as null and trims the others", () => {
        const draft: ItemDraft = { ...validNewPizza(), nameAr: "   ", description: "  Hand stretched  ", descriptionAr: "" };

        expect(saveRequest(draft)).toMatchObject({ nameAr: null, description: "Hand stretched", descriptionAr: null });
    });

    it("refuses to build a request from a figure that is not one", () => {
        const draft = withSizes(validNewPizza(), { S: { price: "abc" } });

        expect(() => saveRequest(draft)).toThrow(ItemDraftInvalidError);
        expect(() => saveRequest(withSizes(validNewPizza(), { M: { price: "" } }))).toThrow(ItemDraftInvalidError);
    });
});

describe("toSaveRequest: a stored item", () => {
    it("sends the exact update body when only the price changed, the recipe unchanged", () => {
        const draft = withSizes(fromGroup(sidesGroup()), { single: { price: "1.8" } });

        const request = saveRequest(draft);

        const expected: ItemGroupSaveRequest = {
            category: "Sides",
            name: "Cheesy Garlic Baguette",
            nameAr: "باغيت بالجبن والثوم",
            description: "Garlic butter and mozzarella",
            descriptionAr: null,
            bestSeller: false,
            isNew: false,
            photoId: null,
            clearPhoto: false,
            sizes: [
                {
                    menuItemId: 301,
                    size: null,
                    price: 1.8,
                    keetaPrice: 1.9,
                    recipe: [{ componentId: 7, amount: 120, deletable: false, showToCustomer: true }],
                },
            ],
            visibleBranchIds: ["branch-a"],
            onKeeta: true,
        };
        expect(request).toEqual(expected);
    });

    it("sends the recipe of a stored pizza back exactly as stored, for every size", () => {
        const group = makeGroup();

        const request = saveRequest(fromGroup(group));

        expect(request.sizes.map(row => row.recipe)).toEqual(
            group.sizes.map((sized: SizeDetailTO) =>
                [...sized.recipe]
                    .sort((first, second) => first.position - second.position)
                    .map(stored => ({ componentId: stored.componentId, amount: stored.amount, deletable: stored.deletable, showToCustomer: stored.showToCustomer }))
            )
        );
    });

    it("sends the id of every row it knows and null for a row it adds (D6)", () => {
        const sizes = makeGroup().sizes;
        const draft = withSizes(fromGroup(makeGroup({ sizes: [sizes[0], sizes[2]] })), { M: { price: "4.5", keetaPrice: "4.95" } });

        expect(saveRequest(draft).sizes.map(row => [row.size, row.menuItemId])).toEqual([["S", 101], ["M", null], ["L", 103]]);
    });

    it("sends a null Keeta price when the owner left it empty and none is stored: leave it as it is", () => {
        const draft = withSizes(fromGroup(sidesGroup({ sizes: [makeSizeDetail({ menuItemId: 301, size: null, price: 1.7, keetaPrice: null, recipe: [] })] })), {});

        expect(saveRequest(draft).sizes[0].keetaPrice).toBeNull();
    });

    it("keeps the stored name of a group whose name is locked", () => {
        const locked = makeGroup({ name: "Margherita", nameLocked: true });

        expect(saveRequest(fromGroup(locked)).name).toBe("Margherita");
    });

    it("sends the branches that are on, sorted as strings, so the body never depends on the click order", () => {
        const draft: ItemDraft = { ...fromGroup(makeGroup()), visibleBranchIds: ["branch-b", "9", "branch-a", "10"] };

        expect(saveRequest(draft).visibleBranchIds).toEqual(["10", "9", "branch-a", "branch-b"]);
    });

    it("sends the switched-on branches, sorted, for a draft being created", () => {
        expect(saveRequest({ ...validNewPizza(), visibleBranchIds: ["branch-b", "branch-a"] }).visibleBranchIds).toEqual(["branch-a", "branch-b"]);
    });

    it("leaves the draft's own list of branches in the order it was clicked in", () => {
        const draft: ItemDraft = { ...fromGroup(makeGroup()), visibleBranchIds: ["branch-b", "branch-a"] };

        saveRequest(draft);

        expect(draft.visibleBranchIds).toEqual(["branch-b", "branch-a"]);
    });

    it("sends a photo upload as its id, a removal as clearPhoto, and no change as neither", () => {
        const base = fromGroup(makeGroup());

        expect(saveRequest({ ...base, photo: uploadedPhoto(makeMenuPhoto({ id: 41 })) })).toMatchObject({ photoId: 41, clearPhoto: false });
        expect(saveRequest({ ...base, photo: CLEARED_PHOTO })).toMatchObject({ photoId: null, clearPhoto: true });
        expect(saveRequest(base)).toMatchObject({ photoId: null, clearPhoto: false });
    });

    it("sends no recipe for a combo, whatever the draft holds, since a combo's cost comes from what the customer picks", () => {
        const combo = makeGroup({ category: "Combo Deals", name: "Pizza Combo", nameLocked: true });
        const draft = fromGroup(combo);
        expect(draft.recipe.rows.length).toBeGreaterThan(0);

        expect(saveRequest(draft).sizes.every(row => row.recipe.length === 0)).toBe(true);
    });

    it("sends the recipe of a category the web does not know, as stored", () => {
        const unknown = makeGroup({ category: "Desserts", name: "Tiramisu" });

        expect(saveRequest(fromGroup(unknown)).sizes[0].recipe).toHaveLength(2);
    });
});

describe("isRenamed", () => {
    it("is false for a new item, whatever it is called", () => {
        expect(isRenamed({ ...emptyDraft("Pizzas"), name: "Anything" }, null)).toBe(false);
    });

    it("is false while the name is the stored one, however it is spaced", () => {
        const group = makeGroup();

        expect(isRenamed(fromGroup(group), group)).toBe(false);
        expect(isRenamed({ ...fromGroup(group), name: "  Pepperoni " }, group)).toBe(false);
    });

    it("is true once the name differs from the stored one, in a letter or in case", () => {
        const group = makeGroup();

        expect(isRenamed({ ...fromGroup(group), name: "Pepperoni Deluxe" }, group)).toBe(true);
        expect(isRenamed({ ...fromGroup(group), name: "pepperoni" }, group)).toBe(true);
    });

    it("is false again when the name is typed back", () => {
        const group = makeGroup();
        const renamed = { ...fromGroup(group), name: "Pepperoni X" };

        expect(isRenamed({ ...renamed, name: "Pepperoni" }, group)).toBe(false);
    });
});

describe("isItemDirty", () => {
    const baseline = fromGroup(makeGroup());

    it("is false for the baseline itself and for a copy of it", () => {
        expect(isItemDirty(baseline, baseline)).toBe(false);
        expect(isItemDirty(fromGroup(makeGroup()), baseline)).toBe(false);
    });

    const CHANGES: Array<[string, Partial<ItemDraft>]> = [
        ["the category", { category: "Sides" }],
        ["the name", { name: "Pepperoni X" }],
        ["the Arabic name", { nameAr: "بيبروني حار" }],
        ["the description", { description: "Spicy" }],
        ["the Arabic description", { descriptionAr: "حار" }],
        ["the best seller flag", { bestSeller: false }],
        ["the Keeta switch", { onKeeta: false }],
        ["the photo", { photo: uploadedPhoto(makeMenuPhoto({ id: 41 })) }],
        ["a removed photo", { photo: CLEARED_PHOTO }],
        ["the branches", { visibleBranchIds: ["branch-a", "branch-b"] }],
        ["an emptied branch list", { visibleBranchIds: [] }],
    ];

    it.each(CHANGES)("is true when %s changes", (_, patch) => {
        expect(isItemDirty({ ...baseline, ...patch }, baseline)).toBe(true);
    });

    it("is true when a price or a Keeta price changes", () => {
        expect(isItemDirty(withSizes(baseline, { M: { price: "4.6" } }), baseline)).toBe(true);
        expect(isItemDirty(withSizes(baseline, { L: { keetaPrice: "" } }), baseline)).toBe(true);
    });

    it("is true when the recipe changes", () => {
        const edited: ItemDraft = {
            ...baseline,
            recipe: { rows: baseline.recipe.rows.map((row, index) => (index === 0 ? { ...row, amounts: { ...row.amounts, S: "95" } } : row)) },
        };

        expect(isItemDirty(edited, baseline)).toBe(true);
    });

    it("is true when one ingredient takes the place of another that has the same flags and amounts", () => {
        const swapped: ItemDraft = {
            ...baseline,
            recipe: { rows: baseline.recipe.rows.map((row, index) => (index === 1 ? { ...row, componentId: 9, name: "Salami" } : row)) },
        };

        expect(isItemDirty(swapped, baseline)).toBe(true);
    });

    it("is true when an ingredient is added to the recipe or taken out of it, and when one of its switches is turned", () => {
        const [first, second] = baseline.recipe.rows;
        const added: RecipeDraft = { rows: [...baseline.recipe.rows, { ...second, componentId: 9, name: "Olives", amounts: {} }] };
        const flagged: RecipeDraft = { rows: baseline.recipe.rows.map((row, index) => (index === 0 ? { ...row, deletable: !row.deletable } : row)) };

        expect(isItemDirty({ ...baseline, recipe: { rows: [first] } }, baseline)).toBe(true);
        expect(isItemDirty({ ...baseline, recipe: added }, baseline)).toBe(true);
        expect(isItemDirty({ ...baseline, recipe: flagged }, baseline)).toBe(true);
    });

    it("compares texts trimmed: a space typed around a name is not a change", () => {
        expect(isItemDirty({ ...baseline, name: " Pepperoni  ", description: ` ${baseline.description} ` }, baseline)).toBe(false);
        expect(isItemDirty(withSizes(baseline, { S: { price: " 3.5 " } }), baseline)).toBe(false);
    });

    it("compares the branches as a set, so the order they were clicked in does not matter", () => {
        const two = { ...baseline, visibleBranchIds: ["branch-a", "branch-b"] };

        expect(isItemDirty({ ...two, visibleBranchIds: ["branch-b", "branch-a"] }, two)).toBe(false);
    });

    it("is true when a row is added to the sizes", () => {
        expect(isItemDirty({ ...baseline, sizes: baseline.sizes.slice(0, 2) }, baseline)).toBe(true);
    });
});

/** Mozzarella (not removable) and Pepperoni (removable), both shown, with the amounts given per size. */
function recipeOf(amounts: Array<[number, SizeKey, string]>): RecipeDraft {
    let recipe = addRecipeRow(EMPTY_RECIPE, makeIngredient({ id: 7, name: "Mozzarella", defaultDeletable: false, defaultShowToCustomer: true }));
    recipe = addRecipeRow(recipe, makeIngredient({ id: 8, name: "Pepperoni", unit: "GRAMS", defaultDeletable: true, defaultShowToCustomer: true }));
    for (const [componentId, key, text] of amounts) recipe = setRecipeAmount(recipe, componentId, key, text);
    return recipe;
}

describe("withCategory: the recipe", () => {
    it("drops the amounts of the sizes the new category lacks and keeps the ingredients, to be filled in or removed", () => {
        const pizza: ItemDraft = { ...validNewPizza(), recipe: recipeOf([[7, "S", "90"], [7, "L", "160"], [8, "M", "55"]]) };

        const sides = toCategory(pizza, "Sides");

        expect(sides.recipe.rows.map(row => [row.componentId, row.amounts])).toEqual([[7, {}], [8, {}]]);
    });

    it("keeps the amounts of a size both categories have", () => {
        const sides: ItemDraft = { ...emptyDraft("Sides"), recipe: recipeOf([[7, "single", "120"]]) };

        expect(toCategory(sides, "Beverages").recipe.rows[0].amounts).toEqual({ single: "120" });
    });

    it("drops the single size's amounts when a one-size item becomes a pizza", () => {
        const sides: ItemDraft = { ...emptyDraft("Sides"), recipe: recipeOf([[7, "single", "120"]]) };

        expect(toCategory(sides, "Pizzas").recipe.rows[0].amounts).toEqual({});
    });

    it("leaves the recipe the very same object when no size is lost", () => {
        const pizza: ItemDraft = { ...validNewPizza(), recipe: recipeOf([[7, "S", "90"]]) };

        expect(toCategory(pizza, "Pizzas").recipe).toBe(pizza.recipe);
    });
});

describe("itemErrors: the recipe", () => {
    it("has no error for rows that each have a good amount, and none for an empty recipe", () => {
        const draft: ItemDraft = { ...validNewPizza(), recipe: recipeOf([[7, "S", "90"], [7, "M", "120"], [8, "M", "55"]]) };

        expect(errorsOf(draft, true).recipe.size).toBe(0);
        expect(errorsOf(validNewPizza(), true).recipe.size).toBe(0);
    });

    it("reports a row with no amount in any size, and a row with a bad figure, by ingredient id", () => {
        const draft: ItemDraft = { ...validNewPizza(), recipe: recipeOf([[7, "S", "0"], [7, "M", "120"]]) };

        const errors = errorsOf(draft, true);

        expect(errors.recipe.get(7)).toEqual({ empty: false, invalid: ["S"] });
        expect(errors.recipe.get(8)).toEqual({ empty: true, invalid: [] });
        expect(errors.recipe.size).toBe(2);
    });

    it("looks at the sizes the draft has", () => {
        const sides: ItemDraft = { ...emptyDraft("Sides"), name: "Fries", recipe: recipeOf([[7, "S", "90"], [8, "single", "40"]]) };

        const errors = errorsOf(sides, true);

        expect(errors.recipe.get(7)).toEqual({ empty: true, invalid: [] });
        expect(errors.recipe.has(8)).toBe(false);
    });

    it("has nothing to report for a category without a recipe, whatever the draft holds", () => {
        const combo = fromGroup(makeGroup({ category: "Combo Deals", name: "Pizza Combo", nameLocked: true }));
        const broken: ItemDraft = { ...combo, recipe: recipeOf([]) };

        expect(errorsOf(broken, false).recipe.size).toBe(0);
        expect(hasItemErrors(errorsOf(broken, false))).toBe(false);
    });

    it("has no error for the recipe of a group as it was stored", () => {
        expect(errorsOf(fromGroup(makeGroup()), false).recipe.size).toBe(0);
        expect(errorsOf(fromGroup(sidesGroup()), false).recipe.size).toBe(0);
    });
});

describe("hasItemErrors: the recipe", () => {
    it("is true for a draft whose only problem is a recipe row", () => {
        const draft: ItemDraft = { ...validNewPizza(), recipe: recipeOf([[7, "S", "90"]]) };

        // Pepperoni (8) has no amount anywhere.
        expect(hasItemErrors(errorsOf(draft, true))).toBe(true);
    });

    it("is false once every row has an amount", () => {
        const draft: ItemDraft = { ...validNewPizza(), recipe: recipeOf([[7, "S", "90"], [8, "L", "75"]]) };

        expect(hasItemErrors(errorsOf(draft, true))).toBe(false);
    });
});

describe("toSaveRequest: the recipe", () => {
    it("sends the exact create body with recipe lines: the array order is the position and the flags ride on every size", () => {
        const draft: ItemDraft = withSizes(
            {
                ...emptyDraft("Pizzas"),
                name: "  Truffle   Pizza ",
                nameAr: "بيتزا ترافل",
                bestSeller: true,
                photo: uploadedPhoto(makeMenuPhoto({ id: 41 })),
                recipe: recipeOf([[7, "S", "90"], [7, "M", "120,5"], [7, "L", "160"], [8, "M", "55"], [8, "L", "75"]]),
            },
            { S: { price: "3,5", keetaPrice: "3.9" }, M: { price: "4.5", keetaPrice: "4.950" }, L: { price: "5.5", keetaPrice: "5.99" } }
        );

        const request = saveRequest(draft);

        const expected: ItemGroupSaveRequest = {
            category: "Pizzas",
            name: "Truffle Pizza",
            nameAr: "بيتزا ترافل",
            description: null,
            descriptionAr: null,
            bestSeller: true,
            isNew: false,
            photoId: 41,
            clearPhoto: false,
            sizes: [
                { menuItemId: null, size: "S", price: 3.5, keetaPrice: 3.9, recipe: [{ componentId: 7, amount: 90, deletable: false, showToCustomer: true }] },
                {
                    menuItemId: null,
                    size: "M",
                    price: 4.5,
                    keetaPrice: 4.95,
                    recipe: [
                        { componentId: 7, amount: 120.5, deletable: false, showToCustomer: true },
                        { componentId: 8, amount: 55, deletable: true, showToCustomer: true },
                    ],
                },
                {
                    menuItemId: null,
                    size: "L",
                    price: 5.5,
                    keetaPrice: 5.99,
                    recipe: [
                        { componentId: 7, amount: 160, deletable: false, showToCustomer: true },
                        { componentId: 8, amount: 75, deletable: true, showToCustomer: true },
                    ],
                },
            ],
            visibleBranchIds: [],
            onKeeta: true,
        };
        expect(request).toEqual(expected);
    });

    it("leaves an ingredient out of the sizes it has no amount in", () => {
        const draft: ItemDraft = { ...validNewPizza(), recipe: recipeOf([[7, "S", "90"], [8, "M", "55"], [8, "L", "75"]]) };

        expect(saveRequest(draft).sizes.map(row => row.recipe.map(line => line.componentId))).toEqual([[7], [8], [8]]);
    });

    it("sends the flags a row was given in the grid, a hidden ingredient included", () => {
        const recipe = setRecipeShown(recipeOf([[7, "S", "90"], [8, "S", "40"]]), 8, false);

        const request = saveRequest({ ...validNewPizza(), recipe });

        expect(request.sizes[0].recipe).toEqual([
            { componentId: 7, amount: 90, deletable: false, showToCustomer: true },
            { componentId: 8, amount: 40, deletable: false, showToCustomer: false },
        ]);
    });

    it("sends no recipe for a combo even when the draft holds rows", () => {
        const combo = fromGroup(makeGroup({ category: "Combo Deals", name: "Pizza Combo", nameLocked: true }));

        expect(saveRequest({ ...combo, recipe: recipeOf([[7, "S", "90"]]) }).sizes.every(row => row.recipe.length === 0)).toBe(true);
    });
});

describe("toCostPreviewRequest", () => {
    function pizzaWith(amounts: Array<[number, SizeKey, string]>): ItemDraft {
        return { ...validNewPizza(), recipe: recipeOf(amounts) };
    }

    it("is null for a draft with no recipe line at all", () => {
        expect(previewRequest(validNewPizza())).toBeNull();
        expect(previewRequest(emptyDraft("Sides"))).toBeNull();
    });

    it("is null while the only amounts typed are not good ones", () => {
        expect(previewRequest(pizzaWith([[7, "S", "0"], [8, "M", "lots"]]))).toBeNull();
    });

    it("is null for a category without a recipe, whatever the draft holds", () => {
        const combo = fromGroup(makeGroup({ category: "Combo Deals", name: "Pizza Combo", nameLocked: true }));

        expect(previewRequest(combo)).toBeNull();
    });

    it("asks about the sizes that have a good line and leaves the others out", () => {
        const request = previewRequest(pizzaWith([[7, "M", "120"], [8, "M", "55"], [8, "L", "0"]]));

        const expected: CostPreviewRequest = {
            sizes: [
                {
                    key: "M",
                    price: 4.5,
                    keetaPrice: 4.95,
                    lines: [{ componentId: 7, amount: 120 }, { componentId: 8, amount: 55 }],
                },
            ],
        };
        expect(request).toEqual(expected);
    });

    it("carries a size's prices as figures, a comma read as the point", () => {
        const draft = withSizes(pizzaWith([[7, "S", "90"]]), { S: { price: "3,5", keetaPrice: "3,9" } });

        expect(previewRequest(draft)?.sizes[0]).toMatchObject({ key: "S", price: 3.5, keetaPrice: 3.9 });
    });

    it("sends null for a price that is empty or not a figure the server would accept, and still asks", () => {
        const draft = withSizes(pizzaWith([[7, "S", "90"], [7, "M", "120"], [7, "L", "160"]]), {
            S: { price: "", keetaPrice: "" },
            M: { price: "abc", keetaPrice: "-1" },
            L: { price: "5.555", keetaPrice: "5.9999" },
        });

        const request = previewRequest(draft);

        expect(request?.sizes.map(row => [row.key, row.price, row.keetaPrice])).toEqual([
            ["S", null, null],
            ["M", null, null],
            ["L", null, null],
        ]);
    });

    it("counts the Keeta decimals of the category: two for a sauce", () => {
        const sauce: ItemDraft = withSizes({ ...emptyDraft("Sauces"), recipe: recipeOf([[7, "single", "30"]]) }, { single: { price: "0.5", keetaPrice: "0.355" } });
        const beverage: ItemDraft = withSizes({ ...emptyDraft("Beverages"), recipe: recipeOf([[7, "single", "330"]]) }, { single: { price: "0.5", keetaPrice: "0.355" } });

        expect(previewRequest(sauce)?.sizes[0].keetaPrice).toBeNull();
        expect(previewRequest(beverage)?.sizes[0].keetaPrice).toBe(0.355);
    });

    it("files a one-size item under single", () => {
        const sides: ItemDraft = withSizes({ ...emptyDraft("Sides"), recipe: recipeOf([[7, "single", "120"]]) }, { single: { price: "1.8", keetaPrice: "1.9" } });

        expect(previewRequest(sides)).toEqual({ sizes: [{ key: "single", price: 1.8, keetaPrice: 1.9, lines: [{ componentId: 7, amount: 120 }] }] });
    });

    it("asks about a stored pizza exactly as it is stored", () => {
        const request = previewRequest(fromGroup(makeGroup()));

        const expected: CostPreviewRequest = {
            sizes: [
                { key: "S", price: 3.5, keetaPrice: 3.9, lines: [{ componentId: 7, amount: 90 }, { componentId: 8, amount: 40 }] },
                { key: "M", price: 4.5, keetaPrice: 4.95, lines: [{ componentId: 7, amount: 120 }, { componentId: 8, amount: 55 }] },
                { key: "L", price: 5.5, keetaPrice: 5.99, lines: [{ componentId: 7, amount: 160 }, { componentId: 8, amount: 75 }] },
            ],
        };
        expect(request).toEqual(expected);
    });

    it("follows the sizes of the draft: no entry for a size the item does not have", () => {
        const sides: ItemDraft = { ...emptyDraft("Sides"), recipe: recipeOf([[7, "S", "90"], [7, "single", "120"]]) };

        expect(previewRequest(sides)?.sizes.map(row => row.key)).toEqual(["single"]);
    });
});

describe("a custom category", () => {
    it("starts a new item of an S/M/L custom category with S, M and L, every row new", () => {
        const draft = emptyDraft("Wraps");

        expect(draft.category).toBe("Wraps");
        expect(draft.sizes).toEqual([
            { key: "S", size: "S", menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null },
            { key: "M", size: "M", menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null },
            { key: "L", size: "L", menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null },
        ]);
    });

    it("moves a new pizza into a one-size custom category with one null row, keeping the other fields", () => {
        const draft = toCategory({ ...validNewPizza(), nameAr: "ترافل" }, "Bowls");

        expect(draft.category).toBe("Bowls");
        expect(draft.sizes).toEqual([{ key: "single", size: null, menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null }]);
        expect(draft).toMatchObject({ name: "Truffle Pizza", nameAr: "ترافل" });
    });

    it("takes a recipe, checked as in any category with one: a line needs an amount", () => {
        const draft: ItemDraft = { ...emptyDraft("Wraps"), name: "Chicken Wrap", recipe: recipeOf([[7, "S", "90"]]) };

        expect(errorsOf(draft, true).recipe.get(8)).toEqual({ empty: true, invalid: [] });
    });

    it("allows three Keeta decimals", () => {
        const draft = withSizes({ ...emptyDraft("Wraps"), name: "Chicken Wrap" }, { S: { price: "2", keetaPrice: "2.255" } });

        expect(errorsOf(draft, true).sizes.S?.keetaPrice).toBeNull();
    });

    it("sends the category's exact name with its three sizes and their recipe", () => {
        const draft = withSizes(
            { ...emptyDraft("Wraps"), name: "Chicken Wrap", recipe: recipeOf([[7, "S", "90"], [7, "M", "120"], [7, "L", "160"], [8, "M", "40"]]) },
            { S: { price: "2", keetaPrice: "2.2" }, M: { price: "2.5", keetaPrice: "2.7" }, L: { price: "3", keetaPrice: "3.3" } }
        );

        const request = saveRequest(draft);

        expect(request.category).toBe("Wraps");
        expect(request.sizes.map(row => [row.size, row.price, row.recipe.map(line => line.componentId)])).toEqual([
            ["S", 2, [7]],
            ["M", 2.5, [7, 8]],
            ["L", 3, [7]],
        ]);
    });
});
