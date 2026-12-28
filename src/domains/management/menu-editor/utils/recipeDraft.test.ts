import { describe, it, expect } from "@jest/globals";

import {
    EMPTY_RECIPE,
    RecipeDraftInvalidError,
    addRecipeRow,
    amountProblem,
    keepSizeKeys,
    previewLinesFor,
    recipeErrors,
    recipeFromSizes,
    recipeLinesFor,
    moveRecipeRows,
    removeRecipeRow,
    sameRecipe,
    setRecipeAmount,
    setRecipeRemovable,
    setRecipeShown,
} from "./recipeDraft";
import type { RecipeDraft, RecipeRow } from "./recipeDraft";
import type { RecipeLineRequest, RecipeLineTO, SizeDetailTO } from "../types";
import type { SizeKey } from "./menuRules";
import { makeGroup, makeIngredient, makeRecipeLine, makeSizeDetail } from "../menuEditorFixtures.testutil";

const PIZZA_KEYS: SizeKey[] = ["S", "M", "L"];

function line(componentId: number, name: string, position: number, amount: number, overrides: Partial<RecipeLineTO> = {}): RecipeLineTO {
    return makeRecipeLine({ componentId, componentName: name, position, amount, ...overrides });
}

function size(key: "S" | "M" | "L" | null, recipe: RecipeLineTO[]): SizeDetailTO {
    return makeSizeDetail({ size: key, menuItemId: key === null ? 1 : { S: 101, M: 102, L: 103 }[key], recipe });
}

function names(recipe: RecipeDraft): string[] {
    return recipe.rows.map(row => row.name);
}

function row(overrides: Partial<RecipeRow> = {}): RecipeRow {
    return {
        componentId: 7,
        name: "Mozzarella",
        label: null,
        unit: "GRAMS",
        deletable: false,
        showToCustomer: true,
        amounts: { S: "90" },
        ...overrides,
    };
}

function storedLines(sizeDetail: SizeDetailTO): RecipeLineRequest[] {
    return [...sizeDetail.recipe]
        .sort((first, second) => first.position - second.position)
        .map(stored => ({ componentId: stored.componentId, amount: stored.amount, deletable: stored.deletable, showToCustomer: stored.showToCustomer }));
}

describe("recipeFromSizes", () => {
    it("makes one row per ingredient, with an amount for every size that uses it", () => {
        const recipe = recipeFromSizes(makeGroup().sizes);

        expect(recipe.rows.map(entry => [entry.componentId, entry.name])).toEqual([
            [7, "Mozzarella"],
            [8, "Pepperoni"],
        ]);
        expect(recipe.rows[0].amounts).toEqual({ S: "90", M: "120", L: "160" });
        expect(recipe.rows[1].amounts).toEqual({ S: "40", M: "55", L: "75" });
    });

    it("takes the unit, label and flags of the ingredient from its lines", () => {
        const recipe = recipeFromSizes([
            size("S", [line(7, "Mozzarella", 1, 90, { label: "Cheese", unit: "GRAMS", deletable: true, showToCustomer: true })]),
            size("M", [line(9, "Olives", 1, 12, { unit: "PIECES", deletable: false, showToCustomer: false })]),
        ]);

        expect(recipe.rows[0]).toMatchObject({ componentId: 7, label: "Cheese", unit: "GRAMS", deletable: true, showToCustomer: true });
        expect(recipe.rows[1]).toMatchObject({ componentId: 9, label: null, unit: "PIECES", deletable: false, showToCustomer: false });
    });

    it("gives an ingredient used in only some sizes an amount for those sizes alone", () => {
        const recipe = recipeFromSizes([
            size("S", [line(7, "Mozzarella", 1, 90)]),
            size("M", [line(7, "Mozzarella", 1, 120), line(9, "Basil", 2, 5)]),
            size("L", [line(7, "Mozzarella", 1, 160), line(9, "Basil", 2, 8)]),
        ]);

        expect(names(recipe)).toEqual(["Mozzarella", "Basil"]);
        expect(recipe.rows[1].amounts).toEqual({ M: "5", L: "8" });
        expect(recipe.rows[1].amounts.S).toBeUndefined();
    });

    it("orders the rows by the smallest position an ingredient has in any size", () => {
        const recipe = recipeFromSizes([
            size("S", [line(7, "Mozzarella", 1, 90), line(8, "Pepperoni", 3, 40)]),
            size("M", [line(9, "Basil", 1, 5), line(7, "Mozzarella", 2, 120), line(8, "Pepperoni", 2, 55)]),
        ]);

        // Basil is first in M (1); Mozzarella is first in S (1); Pepperoni's smallest is 2, in M.
        expect(names(recipe)).toEqual(["Mozzarella", "Basil", "Pepperoni"]);
    });

    it("breaks a tie in position by the size that holds it, S before M before L before the single size", () => {
        const recipe = recipeFromSizes([
            size("L", [line(5, "Fifth", 1, 1)]),
            size("M", [line(4, "Fourth", 1, 1)]),
            size("S", [line(9, "Ninth", 1, 1)]),
        ]);

        expect(names(recipe)).toEqual(["Ninth", "Fourth", "Fifth"]);
    });

    it("breaks a tie in both position and size by the ingredient's id", () => {
        const recipe = recipeFromSizes([size(null, [line(12, "Twelve", 1, 1), line(3, "Three", 1, 1)])]);

        expect(names(recipe)).toEqual(["Three", "Twelve"]);
    });

    it("reads sizes that list the same ingredients in different orders into one grid order", () => {
        const recipe = recipeFromSizes([
            size("S", [line(7, "Mozzarella", 1, 90), line(8, "Pepperoni", 2, 40)]),
            size("M", [line(8, "Pepperoni", 1, 55), line(7, "Mozzarella", 2, 120)]),
        ]);

        // Both come first somewhere (position 1); S is the earlier size, so its first ingredient leads.
        expect(names(recipe)).toEqual(["Mozzarella", "Pepperoni"]);
        expect(recipe.rows[0].amounts).toEqual({ S: "90", M: "120" });
        expect(recipe.rows[1].amounts).toEqual({ S: "40", M: "55" });
    });

    it("takes the name and flags from the first size met, S before M", () => {
        const recipe = recipeFromSizes([
            size("M", [line(7, "Mozzarella (M)", 1, 120, { deletable: false })]),
            size("S", [line(7, "Mozzarella (S)", 1, 90, { deletable: true })]),
        ]);

        expect(recipe.rows[0]).toMatchObject({ name: "Mozzarella (S)", deletable: true });
    });

    it("keeps the single size of a one-size item under the key single", () => {
        const recipe = recipeFromSizes([size(null, [line(7, "Mozzarella", 1, 120)])]);

        expect(recipe.rows[0].amounts).toEqual({ single: "120" });
    });

    it("writes an amount as the shortest text that reads back as the same figure", () => {
        const recipe = recipeFromSizes([size("S", [line(7, "Mozzarella", 1, 120.5), line(8, "Salt", 2, 0.0004)])]);

        expect(recipe.rows[0].amounts.S).toBe("120.5");
        expect(recipe.rows[1].amounts.S).toBe("0.0004");
    });

    it("reads a group with no recipe as an empty recipe", () => {
        expect(recipeFromSizes([size("S", []), size("M", [])])).toEqual({ rows: [] });
        expect(recipeFromSizes([])).toEqual({ rows: [] });
    });

    it("reads lines whatever order the server sent them in", () => {
        const recipe = recipeFromSizes([size("S", [line(8, "Pepperoni", 2, 40), line(7, "Mozzarella", 1, 90)])]);

        expect(names(recipe)).toEqual(["Mozzarella", "Pepperoni"]);
    });

    it("leaves the lines and sizes it was given as they were", () => {
        const sizes = [size("M", [line(8, "Pepperoni", 2, 55), line(7, "Mozzarella", 1, 120)]), size("S", [line(7, "Mozzarella", 1, 90)])];
        const before = JSON.stringify(sizes);

        recipeFromSizes(sizes);

        expect(JSON.stringify(sizes)).toBe(before);
    });

    it("lets the size that holds an ingredient's smallest position settle a tie with another ingredient", () => {
        const recipe = recipeFromSizes([
            size("S", [line(5, "Basil", 2, 4), line(6, "Salt", 3, 1)]),
            size("M", [line(5, "Basil", 1, 6), line(9, "Oregano", 1, 2)]),
            size("L", [line(6, "Salt", 1, 2)]),
        ]);

        // Basil, Oregano and Salt all come first (position 1) in some size. Salt's is in L, Basil's in M and
        // Oregano's in M too, so Salt comes last, and the tie between Basil and Oregano goes by id.
        expect(names(recipe)).toEqual(["Basil", "Oregano", "Salt"]);
    });
});

describe("recipeLinesFor", () => {
    it("gives back exactly the stored lines of every size of a group", () => {
        const group = makeGroup();
        const recipe = recipeFromSizes(group.sizes);

        expect(recipeLinesFor(recipe, "S")).toEqual(storedLines(group.sizes[0]));
        expect(recipeLinesFor(recipe, "M")).toEqual(storedLines(group.sizes[1]));
        expect(recipeLinesFor(recipe, "L")).toEqual(storedLines(group.sizes[2]));
    });

    it("sends every row's flags on its line in every size", () => {
        const recipe = recipeFromSizes(makeGroup().sizes);

        for (const key of PIZZA_KEYS) {
            expect(recipeLinesFor(recipe, key).map(entry => [entry.componentId, entry.deletable, entry.showToCustomer])).toEqual([
                [7, false, true],
                [8, true, true],
            ]);
        }
    });

    it("leaves out the rows that have no amount for the size", () => {
        const recipe: RecipeDraft = {
            rows: [row({ componentId: 7, amounts: { S: "90", M: "120" } }), row({ componentId: 9, name: "Basil", amounts: { M: "5" } }), row({ componentId: 4, name: "Salt", amounts: { M: "  " } })],
        };

        expect(recipeLinesFor(recipe, "S").map(entry => entry.componentId)).toEqual([7]);
        expect(recipeLinesFor(recipe, "M").map(entry => entry.componentId)).toEqual([7, 9]);
        expect(recipeLinesFor(recipe, "L")).toEqual([]);
    });

    it("keeps the rows in grid order, which is the position the server stores", () => {
        const recipe: RecipeDraft = {
            rows: [row({ componentId: 9, name: "Basil", amounts: { S: "5" } }), row({ componentId: 7, amounts: { S: "90" } })],
        };

        expect(recipeLinesFor(recipe, "S").map(entry => entry.componentId)).toEqual([9, 7]);
    });

    it("saves sizes that stored the same ingredients in different orders in the grid's one order", () => {
        const recipe = recipeFromSizes([
            size("S", [line(7, "Mozzarella", 1, 90), line(8, "Pepperoni", 2, 40)]),
            size("M", [line(8, "Pepperoni", 1, 55), line(7, "Mozzarella", 2, 120)]),
        ]);

        // M stored Pepperoni first; the grid has one order for every size, so M is sent Mozzarella first.
        expect(recipeLinesFor(recipe, "S").map(entry => [entry.componentId, entry.amount])).toEqual([[7, 90], [8, 40]]);
        expect(recipeLinesFor(recipe, "M").map(entry => [entry.componentId, entry.amount])).toEqual([[7, 120], [8, 55]]);
    });

    it("reads a comma as the decimal point", () => {
        const recipe: RecipeDraft = { rows: [row({ amounts: { S: "120,5" } })] };

        expect(recipeLinesFor(recipe, "S")[0].amount).toBe(120.5);
    });

    it("refuses an amount that is not a figure, which the caller should have caught", () => {
        const recipe: RecipeDraft = { rows: [row({ amounts: { S: "lots" } })] };

        expect(() => recipeLinesFor(recipe, "S")).toThrow(RecipeDraftInvalidError);
    });

    it("has no lines for an empty recipe", () => {
        expect(recipeLinesFor(EMPTY_RECIPE, "single")).toEqual([]);
    });
});

describe("sameRecipe", () => {
    const base: RecipeDraft = { rows: [row({ amounts: { S: "90", M: "120" } }), row({ componentId: 8, name: "Pepperoni", deletable: true, amounts: { S: "40" } })] };

    it("is true for a recipe and itself, and for two read from the same sizes", () => {
        expect(sameRecipe(base, base)).toBe(true);
        expect(sameRecipe(recipeFromSizes(makeGroup().sizes), recipeFromSizes(makeGroup().sizes))).toBe(true);
        expect(sameRecipe(EMPTY_RECIPE, { rows: [] })).toBe(true);
    });

    it("is false when an amount differs", () => {
        const edited: RecipeDraft = { rows: [row({ amounts: { S: "95", M: "120" } }), base.rows[1]] };

        expect(sameRecipe(base, edited)).toBe(false);
    });

    it("is false when an amount is added to or removed from a size", () => {
        const added: RecipeDraft = { rows: [row({ amounts: { S: "90", M: "120", L: "160" } }), base.rows[1]] };
        const removed: RecipeDraft = { rows: [row({ amounts: { S: "90" } }), base.rows[1]] };

        expect(sameRecipe(base, added)).toBe(false);
        expect(sameRecipe(base, removed)).toBe(false);
    });

    it("compares an amount as trimmed text, and an empty amount as no amount", () => {
        const padded: RecipeDraft = { rows: [row({ amounts: { S: " 90 ", M: "120", L: "" } }), base.rows[1]] };

        expect(sameRecipe(base, padded)).toBe(true);
    });

    it("is false when a flag differs", () => {
        const removable: RecipeDraft = { rows: [row({ deletable: true, amounts: { S: "90", M: "120" } }), base.rows[1]] };
        const hidden: RecipeDraft = { rows: [row({ showToCustomer: false, amounts: { S: "90", M: "120" } }), base.rows[1]] };

        expect(sameRecipe(base, removable)).toBe(false);
        expect(sameRecipe(base, hidden)).toBe(false);
    });

    it("is false when the order or the ingredients differ", () => {
        expect(sameRecipe(base, { rows: [base.rows[1], base.rows[0]] })).toBe(false);
        expect(sameRecipe(base, { rows: [base.rows[0]] })).toBe(false);
        expect(sameRecipe(base, EMPTY_RECIPE)).toBe(false);
    });

    it("is false when one ingredient takes the place of another that has the same flags and amounts", () => {
        const swapped: RecipeDraft = { rows: [base.rows[0], { ...base.rows[1], componentId: 9, name: "Salami" }] };

        expect(sameRecipe(base, swapped)).toBe(false);
    });

    it("does not look at the name or label, which the owner does not edit here", () => {
        const renamed: RecipeDraft = { rows: [{ ...base.rows[0], name: "Mozzarella block", label: "Cheese" }, base.rows[1]] };

        expect(sameRecipe(base, renamed)).toBe(true);
    });
});

describe("recipeLinesFor: an amount the server would refuse", () => {
    it.each([["0"], ["0.0000"], ["-2"], ["1.23456"], ["lots"]])("refuses %s, which the error check should have caught", text => {
        const recipe: RecipeDraft = { rows: [row({ amounts: { S: text } })] };

        expect(() => recipeLinesFor(recipe, "S")).toThrow(RecipeDraftInvalidError);
    });

    it("accepts four decimals, the most the contract allows", () => {
        const recipe: RecipeDraft = { rows: [row({ amounts: { S: "0.0001" } })] };

        expect(recipeLinesFor(recipe, "S")[0].amount).toBe(0.0001);
    });
});

describe("amountProblem", () => {
    it("is null for a figure above 0 with at most four decimals, a comma counting as the point", () => {
        for (const text of ["1", "120", "0.5", "0,5", "0.0001", "120.50", " 90 "]) {
            expect(amountProblem(text)).toBeNull();
        }
    });

    it("is null for blank text, which is no amount at all rather than a bad one", () => {
        expect(amountProblem("")).toBeNull();
        expect(amountProblem("   ")).toBeNull();
    });

    it("names what is wrong with the rest", () => {
        expect(amountProblem("0")).toBe("notPositive");
        expect(amountProblem("0.0000")).toBe("notPositive");
        expect(amountProblem("-2")).toBe("negative");
        expect(amountProblem("1.23456")).toBe("tooManyDecimals");
        expect(amountProblem("lots")).toBe("notNumber");
        expect(amountProblem("1,800.5")).toBe("notNumber");
    });
});

describe("addRecipeRow", () => {
    const base: RecipeDraft = { rows: [row({ amounts: { S: "90" } })] };

    it("appends the ingredient with its name, label and unit and no amounts", () => {
        const added = addRecipeRow(base, makeIngredient({ id: 12, name: "Truffle oil", label: "Oil", unit: "ML" }));

        expect(added.rows).toHaveLength(2);
        expect(added.rows[1]).toEqual({
            componentId: 12,
            name: "Truffle oil",
            label: "Oil",
            unit: "ML",
            deletable: false,
            showToCustomer: true,
            amounts: {},
        });
    });

    it("starts the row flagged as the ingredient's defaults say", () => {
        const added = addRecipeRow(base, makeIngredient({ id: 12, defaultShowToCustomer: true, defaultDeletable: true }));

        expect(added.rows[1]).toMatchObject({ showToCustomer: true, deletable: true });
    });

    it("makes a hidden ingredient unremovable, however its default says", () => {
        const added = addRecipeRow(base, makeIngredient({ id: 12, defaultShowToCustomer: false, defaultDeletable: true }));

        expect(added.rows[1]).toMatchObject({ showToCustomer: false, deletable: false });
    });

    it("leaves the rows it did not touch as the very same objects", () => {
        const added = addRecipeRow(base, makeIngredient({ id: 12 }));

        expect(added.rows[0]).toBe(base.rows[0]);
    });

    it("lists each ingredient once: one already there is not added again", () => {
        const added = addRecipeRow(base, makeIngredient({ id: 7 }));

        expect(added).toBe(base);
    });

    it("does not change the recipe it was given", () => {
        const before = JSON.stringify(base);

        addRecipeRow(base, makeIngredient({ id: 12 }));

        expect(JSON.stringify(base)).toBe(before);
    });
});

describe("removeRecipeRow", () => {
    const base: RecipeDraft = { rows: [row(), row({ componentId: 8, name: "Pepperoni" }), row({ componentId: 9, name: "Basil" })] };

    it("takes the row out and keeps the others, the same objects, in order", () => {
        const removed = removeRecipeRow(base, 8);

        expect(removed.rows.map(entry => entry.componentId)).toEqual([7, 9]);
        expect(removed.rows[0]).toBe(base.rows[0]);
        expect(removed.rows[1]).toBe(base.rows[2]);
    });

    it("hands back the same recipe when the ingredient is not in it", () => {
        expect(removeRecipeRow(base, 99)).toBe(base);
    });
});

describe("moveRecipeRows", () => {
    const base: RecipeDraft = { rows: [row(), row({ componentId: 8, name: "Pepperoni" }), row({ componentId: 9, name: "Basil" })] };

    it("puts the same rows in the order asked for, which is unsaved until the save", () => {
        const moved = moveRecipeRows(base, [9, 7, 8]);

        expect(moved.rows).toEqual([base.rows[2], base.rows[0], base.rows[1]]);
        expect(sameRecipe(moved, base)).toBe(false);
    });

    it.each([[[7, 8, 9]], [[7, 8]], [[7, 8, 99]]])("hands back the same recipe for %j", ids => {
        expect(moveRecipeRows(base, ids)).toBe(base);
    });
});

describe("setRecipeAmount", () => {
    const base: RecipeDraft = {
        rows: [row({ amounts: { S: "90", M: "120" } }), row({ componentId: 8, name: "Pepperoni", amounts: { S: "40" } })],
    };

    it("stores the text, trimmed, for that size only", () => {
        const edited = setRecipeAmount(base, 7, "L", "  160 ");

        expect(edited.rows[0].amounts).toEqual({ S: "90", M: "120", L: "160" });
    });

    it("replaces an amount that was there", () => {
        expect(setRecipeAmount(base, 7, "S", "95").rows[0].amounts).toEqual({ S: "95", M: "120" });
    });

    it("keeps a comma as typed: it is read as the point where the amount is used", () => {
        expect(setRecipeAmount(base, 7, "S", "120,5").rows[0].amounts.S).toBe("120,5");
    });

    it("removes the size when the text is empty or only spaces", () => {
        expect(setRecipeAmount(base, 7, "M", "").rows[0].amounts).toEqual({ S: "90" });
        expect(setRecipeAmount(base, 7, "M", "   ").rows[0].amounts).toEqual({ S: "90" });
    });

    it("leaves the other rows as the very same objects", () => {
        const edited = setRecipeAmount(base, 7, "S", "95");

        expect(edited.rows[1]).toBe(base.rows[1]);
        expect(edited.rows[0]).not.toBe(base.rows[0]);
    });

    it("hands back the same recipe when nothing changes: the same text, or an empty one for a size not in use", () => {
        expect(setRecipeAmount(base, 7, "S", "90")).toBe(base);
        expect(setRecipeAmount(base, 7, "S", " 90 ")).toBe(base);
        expect(setRecipeAmount(base, 8, "L", "")).toBe(base);
    });

    it("hands back the same recipe for an ingredient that is not in it", () => {
        expect(setRecipeAmount(base, 99, "S", "5")).toBe(base);
    });

    it("does not change the row it was given", () => {
        const before = JSON.stringify(base);

        setRecipeAmount(base, 7, "S", "95");
        setRecipeAmount(base, 7, "M", "");

        expect(JSON.stringify(base)).toBe(before);
    });
});

describe("setRecipeShown and setRecipeRemovable", () => {
    const removable: RecipeDraft = { rows: [row({ deletable: true }), row({ componentId: 8, name: "Pepperoni" })] };

    it("hiding an ingredient also takes away the customer's say in removing it", () => {
        const hidden = setRecipeShown(removable, 7, false);

        expect(hidden.rows[0]).toMatchObject({ showToCustomer: false, deletable: false });
    });

    it("showing it again does not give the say back: that is a choice of its own", () => {
        const shownAgain = setRecipeShown(setRecipeShown(removable, 7, false), 7, true);

        expect(shownAgain.rows[0]).toMatchObject({ showToCustomer: true, deletable: false });
    });

    it("lets the customer remove a shown ingredient, and not any more once the switch is turned off", () => {
        const on = setRecipeRemovable(removable, 8, true);
        expect(on.rows[1].deletable).toBe(true);

        expect(setRecipeRemovable(on, 8, false).rows[1].deletable).toBe(false);
    });

    it("ignores a request to make a hidden ingredient removable, since customers cannot remove what they cannot see", () => {
        const hidden = setRecipeShown(removable, 8, false);

        expect(setRecipeRemovable(hidden, 8, true)).toBe(hidden);
        expect(hidden.rows[1]).toMatchObject({ showToCustomer: false, deletable: false });
    });

    it("leaves the other rows as the very same objects", () => {
        expect(setRecipeShown(removable, 7, false).rows[1]).toBe(removable.rows[1]);
        expect(setRecipeRemovable(removable, 8, true).rows[0]).toBe(removable.rows[0]);
    });

    it("hands back the same recipe when nothing changes", () => {
        expect(setRecipeShown(removable, 7, true)).toBe(removable);
        expect(setRecipeShown(removable, 8, true)).toBe(removable);
        expect(setRecipeRemovable(removable, 7, true)).toBe(removable);
        expect(setRecipeRemovable(removable, 8, false)).toBe(removable);
        const hidden = setRecipeShown(removable, 8, false);
        expect(setRecipeShown(hidden, 8, false)).toBe(hidden);
    });

    it("hands back the same recipe for an ingredient that is not in it", () => {
        expect(setRecipeShown(removable, 99, false)).toBe(removable);
        expect(setRecipeRemovable(removable, 99, true)).toBe(removable);
    });

    it("sends the flags on every size's line once they are changed", () => {
        const edited = setRecipeShown(setRecipeRemovable({ rows: [row({ amounts: { S: "90", M: "120" } })] }, 7, true), 7, false);

        expect(recipeLinesFor(edited, "S")[0]).toMatchObject({ deletable: false, showToCustomer: false });
        expect(recipeLinesFor(edited, "M")[0]).toMatchObject({ deletable: false, showToCustomer: false });
    });
});

describe("keepSizeKeys", () => {
    const base: RecipeDraft = {
        rows: [row({ amounts: { S: "90", M: "120", L: "160" } }), row({ componentId: 8, name: "Pepperoni", amounts: { single: "40" } }), row({ componentId: 9, name: "Basil", amounts: {} })],
    };

    it("drops the amounts of sizes that are gone and keeps every row", () => {
        const kept = keepSizeKeys(base, ["single"]);

        expect(kept.rows.map(entry => entry.componentId)).toEqual([7, 8, 9]);
        expect(kept.rows[0].amounts).toEqual({});
        expect(kept.rows[1].amounts).toEqual({ single: "40" });
    });

    it("keeps the amounts of the sizes that stay", () => {
        expect(keepSizeKeys(base, ["S", "L", "single"]).rows[0].amounts).toEqual({ S: "90", L: "160" });
    });

    it("leaves the rows it did not change as the very same objects", () => {
        const kept = keepSizeKeys(base, ["single"]);

        expect(kept.rows[1]).toBe(base.rows[1]);
        expect(kept.rows[2]).toBe(base.rows[2]);
        expect(kept.rows[0]).not.toBe(base.rows[0]);
    });

    it("hands back the same recipe when every size stays", () => {
        expect(keepSizeKeys(base, ["S", "M", "L", "single"])).toBe(base);
        expect(keepSizeKeys(EMPTY_RECIPE, ["single"])).toBe(EMPTY_RECIPE);
    });
});

describe("recipeErrors", () => {
    const KEYS: SizeKey[] = ["S", "M", "L"];

    it("has nothing to say about a recipe whose rows all have a good amount", () => {
        expect(recipeErrors(recipeFromSizes(makeGroup().sizes), KEYS).size).toBe(0);
        expect(recipeErrors(EMPTY_RECIPE, KEYS).size).toBe(0);
    });

    it("accepts a row that uses only some of the sizes", () => {
        const recipe: RecipeDraft = { rows: [row({ amounts: { M: "120" } })] };

        expect(recipeErrors(recipe, KEYS).size).toBe(0);
    });

    it("calls a row with no text in any size empty", () => {
        const recipe: RecipeDraft = { rows: [row({ amounts: {} }), row({ componentId: 8, name: "Basil", amounts: { S: "   " } })] };

        const errors = recipeErrors(recipe, KEYS);

        expect(errors.get(7)).toEqual({ empty: true, invalid: [] });
        expect(errors.get(8)).toEqual({ empty: true, invalid: [] });
    });

    it("lists the sizes whose text is not a figure above 0 with at most four decimals, in the order of the keys", () => {
        const recipe: RecipeDraft = { rows: [row({ amounts: { L: "-2", S: "0", M: "1.23456" } })] };

        expect(recipeErrors(recipe, KEYS).get(7)).toEqual({ empty: false, invalid: ["S", "M", "L"] });
    });

    it("lists a bad size beside a good one without calling the row empty", () => {
        const recipe: RecipeDraft = { rows: [row({ amounts: { S: "90", M: "lots" } })] };

        expect(recipeErrors(recipe, KEYS).get(7)).toEqual({ empty: false, invalid: ["M"] });
    });

    it("reads a comma as the decimal point", () => {
        const recipe: RecipeDraft = { rows: [row({ amounts: { S: "120,5" } })] };

        expect(recipeErrors(recipe, KEYS).size).toBe(0);
    });

    it("reports only the rows with a problem, by ingredient id", () => {
        const recipe: RecipeDraft = {
            rows: [row({ amounts: { S: "90" } }), row({ componentId: 8, name: "Basil", amounts: {} }), row({ componentId: 9, name: "Salt", amounts: { S: "0" } })],
        };

        expect([...recipeErrors(recipe, KEYS).keys()]).toEqual([8, 9]);
    });

    it("looks only at the sizes asked for: an amount for a size the item no longer has is not a use", () => {
        const recipe: RecipeDraft = { rows: [row({ amounts: { S: "90" } })] };

        expect(recipeErrors(recipe, ["single"]).get(7)).toEqual({ empty: true, invalid: [] });
    });
});

describe("previewLinesFor", () => {
    it("lists the rows with a good amount for the size, in row order", () => {
        const recipe: RecipeDraft = {
            rows: [row({ amounts: { S: "90", M: "120" } }), row({ componentId: 8, name: "Pepperoni", amounts: { M: "55" } }), row({ componentId: 9, name: "Basil", amounts: { S: "5" } })],
        };

        expect(previewLinesFor(recipe, "S")).toEqual([{ componentId: 7, amount: 90 }, { componentId: 9, amount: 5 }]);
        expect(previewLinesFor(recipe, "M")).toEqual([{ componentId: 7, amount: 120 }, { componentId: 8, amount: 55 }]);
        expect(previewLinesFor(recipe, "L")).toEqual([]);
    });

    it("leaves out blank and bad amounts instead of refusing them", () => {
        const recipe: RecipeDraft = {
            rows: [
                row({ amounts: { S: "90" } }),
                row({ componentId: 8, name: "A", amounts: { S: "" } }),
                row({ componentId: 9, name: "B", amounts: { S: "lots" } }),
                row({ componentId: 10, name: "C", amounts: { S: "0" } }),
                row({ componentId: 11, name: "D", amounts: { S: "-1" } }),
                row({ componentId: 12, name: "E", amounts: { S: "1.23456" } }),
            ],
        };

        expect(previewLinesFor(recipe, "S")).toEqual([{ componentId: 7, amount: 90 }]);
    });

    it("reads a comma as the decimal point and carries no flags, which the cost does not depend on", () => {
        const recipe: RecipeDraft = { rows: [row({ deletable: true, amounts: { single: "120,5" } })] };

        expect(previewLinesFor(recipe, "single")).toEqual([{ componentId: 7, amount: 120.5 }]);
    });
});
