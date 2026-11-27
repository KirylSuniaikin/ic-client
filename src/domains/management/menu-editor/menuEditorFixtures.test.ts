import { describe, it, expect } from "@jest/globals";
import {
    BUILT_IN_CATEGORIES,
    makeAggregatorShop,
    makeCategory,
    makeAggregators,
    makeBranchVisibility,
    makeCostLine,
    makeCostPreview,
    makeCostSummary,
    makeExtraGroup,
    makeGroup,
    makeGroupSummary,
    makeIngredient,
    makeLiveMenu,
    makeMenuPhoto,
    makeRecipeLine,
    makeSize,
    makeSizeDetail,
    makeTopping,
} from "./menuEditorFixtures.testutil";

/**
 * The builders every menu-editor test leans on. Their defaults are documented (a Pepperoni pizza at branch-a
 * of two branches), so a test that reads "Al Hidd" or "mozzarella" from a default can trust it.
 */

describe("menuEditorFixtures: the default group", () => {
    it("is the Pepperoni pizza in S, M and L, with a Keeta price on every size", () => {
        const group = makeGroup();

        expect(group).toMatchObject({ groupId: 10, category: "Pizzas", name: "Pepperoni", archived: false, nameLocked: false, archivable: true });
        expect(group.sizes.map(size => size.size)).toEqual(["S", "M", "L"]);
        expect(group.sizes.map(size => size.keetaPrice)).toEqual([3.9, 4.95, 5.99]);
        expect(group.sizes.map(size => size.price)).toEqual([3.5, 4.5, 5.5]);
    });

    it("makes every size from mozzarella and then pepperoni", () => {
        for (const size of makeGroup().sizes) {
            expect(size.recipe.map(line => line.componentName)).toEqual(["Mozzarella", "Pepperoni"]);
            expect(size.recipe.map(line => line.componentId)).toEqual([7, 8]);
        }
    });

    it("is on the menu at branch-a, Al Hidd, and not at branch-b, Riffa", () => {
        const group = makeGroup();

        expect(group.visibleBranchIds).toEqual(["branch-a"]);
        expect(group.branches.map(branch => [branch.branchId, branch.branchName, branch.visible])).toEqual([
            ["branch-a", "Al Hidd", true],
            ["branch-b", "Riffa", false],
        ]);
    });

    it("lists in its summary the same sizes the group has, without their recipes", () => {
        const summary = makeGroupSummary();
        const group = makeGroup();

        expect(summary.sizes.map(size => size.menuItemId)).toEqual(group.sizes.map(size => size.menuItemId));
        for (const size of summary.sizes) {
            expect("recipe" in size).toBe(false);
        }
    });
});

describe("menuEditorFixtures: overrides and independence", () => {
    it("replaces only the field an override names", () => {
        expect(makeGroup({ name: "Margherita", nameLocked: true })).toEqual({ ...makeGroup(), name: "Margherita", nameLocked: true });
        expect(makeIngredient({ unit: "ML" })).toEqual({ ...makeIngredient(), unit: "ML" });
        expect(makeCostSummary({ complete: false }).totalCost).toBe(makeCostSummary().totalCost);
    });

    it("hands out new nested objects on every call, so a test can change one without touching the next", () => {
        const first = makeGroup();
        first.sizes[0].recipe.pop();
        first.branches[0].unavailableSizes.push("S");
        first.visibleBranchIds.push("branch-b");

        const second = makeGroup();

        expect(second.sizes[0].recipe).toHaveLength(2);
        expect(second.branches[0].unavailableSizes).toEqual([]);
        expect(second.visibleBranchIds).toEqual(["branch-a"]);
    });

    it("builds a complete object for every contract type", () => {
        expect(makeCostSummary()).toMatchObject({ complete: true, warnings: [] });
        expect(makeCostLine()).toMatchObject({ componentId: 7, costSource: "PRODUCT" });
        expect(makeSize()).toMatchObject({ menuItemId: 101, size: "S" });
        expect(makeRecipeLine()).toMatchObject({ componentId: 7, unit: "GRAMS" });
        expect(makeSizeDetail().recipe).toHaveLength(2);
        expect(makeBranchVisibility()).toMatchObject({ branchId: "branch-a", active: true });
        expect(makeIngredient()).toMatchObject({ id: 7, name: "Mozzarella", unit: "GRAMS", warnings: [] });
        expect(makeExtraGroup().sizes.map(size => size.size)).toEqual(["S", "M", "L"]);
        expect(makeTopping()).toMatchObject({ id: 30, archived: false });
        expect(makeMenuPhoto()).toMatchObject({ id: 41, contentType: "image/jpeg", warnings: [] });
        expect(makeCostPreview().sizes.map(size => size.key)).toEqual(["S"]);
        expect(makeAggregatorShop()).toMatchObject({ shopId: 101, upToDate: true });
        expect(makeAggregators()).toMatchObject({ keetaEnabled: true });
    });
});

describe("menuEditorFixtures: the aggregators", () => {
    it("builds the default store 101, IC Pizza Al Hidd, linked to branch-a, up to date", () => {
        expect(makeAggregatorShop()).toMatchObject({
            shopId: 101,
            shopName: "IC Pizza Al Hidd",
            branchId: "branch-a",
            branchName: "Al Hidd",
            upToDate: true,
        });
    });

    it("gives the default store a completed sync of its own, from the Keeta fixtures", () => {
        const { lastSync } = makeAggregatorShop();

        expect(lastSync).toMatchObject({ shopId: 101, state: "COMPLETED", requestedAt: "2026-10-22T20:00:00" });
    });

    it("carries every field of the contract's store, so no test reads a field that is missing", () => {
        expect(Object.keys(makeAggregatorShop()).sort()).toEqual(
            ["branchId", "branchName", "lastSync", "shopId", "shopName", "upToDate"]
        );
        expect(Object.keys(makeAggregators()).sort()).toEqual(["keetaEnabled", "shops"]);
    });

    it("builds a Keeta that is switched on, with the default store as its only one", () => {
        const overview = makeAggregators();

        expect(overview.keetaEnabled).toBe(true);
        expect(overview.shops).toEqual([makeAggregatorShop()]);
    });

    it("replaces only the field an override names, and lets a field be set to null", () => {
        expect(makeAggregatorShop({ shopName: null })).toEqual({ ...makeAggregatorShop(), shopName: null });
        expect(makeAggregatorShop({ lastSync: null }).lastSync).toBeNull();
        expect(makeAggregatorShop({ upToDate: null }).upToDate).toBeNull();
        expect(makeAggregators({ keetaEnabled: false })).toEqual({ ...makeAggregators(), keetaEnabled: false });
        expect(makeAggregators({ shops: [] }).shops).toEqual([]);
    });

    it("hands out new nested objects on every call, so a test can change one without touching the next", () => {
        const first = makeAggregators();
        first.shops.push(makeAggregatorShop({ shopId: 202 }));
        first.shops[0].lastSync?.errors.push({ openItemCode: null, name: null, code: 1, message: "Broken" });

        const second = makeAggregators();

        expect(second.shops).toHaveLength(1);
        expect(second.shops[0].lastSync?.errors).toEqual([]);
    });
});

describe("menuEditorFixtures: the categories", () => {
    it("builds the custom Wraps category by default: S/M/L, removable, creatable, with no items", () => {
        expect(makeCategory()).toEqual({
            id: 9,
            category: "Wraps",
            nameAr: "لفائف",
            builtIn: false,
            position: 90,
            sizes: "SML",
            creatable: true,
            hasRecipe: true,
            removableShown: true,
            itemCount: 0,
        });
    });

    it("replaces only the field an override names", () => {
        expect(makeCategory({ itemCount: 2, nameAr: null })).toEqual({ ...makeCategory(), itemCount: 2, nameAr: null });
    });

    it("lists the contract's 8 built-ins in their order at deploy, ids 1 to 8 at positions 10 to 80", () => {
        expect(BUILT_IN_CATEGORIES.map(category => category.category)).toEqual([
            "Ramadan",
            "Baguette Pizzas",
            "Brick Pizzas",
            "Combo Deals",
            "Pizzas",
            "Sides",
            "Sauces",
            "Beverages",
        ]);
        expect(BUILT_IN_CATEGORIES.map(category => category.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
        expect(BUILT_IN_CATEGORIES.map(category => category.position)).toEqual([10, 20, 30, 40, 50, 60, 70, 80]);
        expect(BUILT_IN_CATEGORIES.every(category => category.builtIn)).toBe(true);
    });

    it("carries the contract's rules for every built-in", () => {
        expect(BUILT_IN_CATEGORIES.map(({ category, sizes, creatable, hasRecipe, removableShown }) => [category, sizes, creatable, hasRecipe, removableShown])).toEqual([
            ["Ramadan", "ONE", true, true, true],
            ["Baguette Pizzas", "ONE", true, true, true],
            ["Brick Pizzas", "ONE", true, true, true],
            ["Combo Deals", "ONE", false, false, false],
            ["Pizzas", "SML", true, true, true],
            ["Sides", "ONE", true, true, false],
            ["Sauces", "ONE", true, true, false],
            ["Beverages", "ONE", true, true, false],
        ]);
    });

    it("gives every built-in the Arabic name the backend seeds", () => {
        expect(BUILT_IN_CATEGORIES.map(category => category.nameAr)).toEqual([
            "عروض رمضان",
            "بيتزا الباغيت",
            "بيتزا ديترويت بريك",
            "عروض الكومبو",
            "البيتزا",
            "الأطباق الجانبية",
            "الصوصات",
            "المشروبات",
        ]);
    });
});

describe("menuEditorFixtures: the default live Keeta menu", () => {
    it("is a fetched Pepperoni at Medium 4.5 with nothing different from ours", () => {
        const report = makeLiveMenu();

        expect(report).toMatchObject({ outcome: "FETCHED", shopId: 101 });
        expect(report.products[0]).toMatchObject({ name: "Pepperoni", onSale: true });
        expect(Object.values(report.diff ?? {}).every(list => list.length === 0)).toBe(true);
    });

    it("replaces only the field an override names and hands out new nested objects", () => {
        expect(makeLiveMenu({ outcome: "KEETA_REJECTED", diff: null }).diff).toBeNull();
        makeLiveMenu().products.push({ openItemCode: null, name: null, categoryCodes: [], onSale: false, skus: [] });

        expect(makeLiveMenu().products).toHaveLength(1);
    });
});
