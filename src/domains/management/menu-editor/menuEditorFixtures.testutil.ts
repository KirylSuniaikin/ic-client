import { makeSyncLog } from "../keeta/keetaFixtures.testutil";
import type {
    AggregatorShopTO,
    AggregatorsTO,
    KeetaLiveMenuTO,
    BranchVisibilityTO,
    CategoryTO,
    CostLineTO,
    CostPreviewResponse,
    CostSummaryTO,
    ExtraGroupTO,
    IngredientTO,
    MenuItemGroupSummaryTO,
    MenuItemGroupTO,
    MenuPhotoTO,
    RecipeLineTO,
    SizeDetailTO,
    SizeTO,
    ToppingTO,
} from "./types";

/**
 * Builders for the menu editor's tests; `.testutil.ts` keeps CRA's testMatch from collecting it.
 * Each returns a complete, valid object and a test overrides only the field it is about. The defaults are a
 * Pepperoni pizza (S, M and L) made of mozzarella and pepperoni, on the menu at branch-a (Al Hidd) of the two
 * branches branch-a and branch-b (Riffa). The aggregator defaults are Keeta store 101, "IC Pizza Al Hidd",
 * linked to branch-a (Al Hidd), whose newest sync is the Keeta fixtures' `makeSyncLog()` (completed) and whose
 * menu is up to date, on a Keeta that is switched on. A Keeta report, issue or sync log comes from
 * `../keeta/keetaFixtures.testutil` (`makeSyncReport`, `makeIssue`, `makeSyncLog`), not from here.
 * The default category is the custom "Wraps" (id 9, S/M/L, removable, no items); `BUILT_IN_CATEGORIES` are the
 * contract's 8 built-ins, ids 1–8 at positions 10–80, with the Arabic names the backend seeds.
 */

export function makeCategory(overrides: Partial<CategoryTO> = {}): CategoryTO {
    return {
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
        ...overrides,
    };
}

function builtIn(
    id: number,
    category: string,
    nameAr: string,
    sizes: CategoryTO["sizes"],
    creatable: boolean,
    removableShown: boolean
): CategoryTO {
    return { id, category, nameAr, builtIn: true, position: id * 10, sizes, creatable, hasRecipe: creatable, removableShown, itemCount: 0 };
}

/** The contract's table of the 8 built-ins, in their order at deploy. Combo Deals is the only one without a recipe or a create. */
export const BUILT_IN_CATEGORIES: CategoryTO[] = [
    builtIn(1, "Ramadan", "عروض رمضان", "ONE", true, true),
    builtIn(2, "Baguette Pizzas", "بيتزا الباغيت", "ONE", true, true),
    builtIn(3, "Brick Pizzas", "بيتزا ديترويت بريك", "ONE", true, true),
    builtIn(4, "Combo Deals", "عروض الكومبو", "ONE", false, false),
    builtIn(5, "Pizzas", "البيتزا", "SML", true, true),
    builtIn(6, "Sides", "الأطباق الجانبية", "ONE", true, false),
    builtIn(7, "Sauces", "الصوصات", "ONE", true, false),
    builtIn(8, "Beverages", "المشروبات", "ONE", true, false),
];

export function makeCostSummary(overrides: Partial<CostSummaryTO> = {}): CostSummaryTO {
    return {
        totalCost: 0.9,
        price: 3.5,
        margin: 2.6,
        foodCostPercent: 25.7,
        keetaPrice: 3.9,
        keetaMargin: 3,
        keetaFoodCostPercent: 23.1,
        complete: true,
        warnings: [],
        ...overrides,
    };
}

export function makeCostLine(overrides: Partial<CostLineTO> = {}): CostLineTO {
    return {
        componentId: 7,
        componentName: "Mozzarella",
        unit: "GRAMS",
        amount: 120,
        unitCost: 0.0045,
        costSource: "PRODUCT",
        lineCost: 0.54,
        targetProductId: null,
        targetUnitCost: null,
        ...overrides,
    };
}

export function makeSize(overrides: Partial<SizeTO> = {}): SizeTO {
    return {
        menuItemId: 101,
        size: "S",
        price: 3.5,
        keetaPrice: 3.9,
        cost: makeCostSummary(),
        ...overrides,
    };
}

export function makeRecipeLine(overrides: Partial<RecipeLineTO> = {}): RecipeLineTO {
    return {
        componentId: 7,
        componentName: "Mozzarella",
        label: null,
        labelAr: null,
        unit: "GRAMS",
        amount: 120,
        deletable: false,
        showToCustomer: true,
        position: 1,
        ...overrides,
    };
}

function pepperoniLine(amount: number): RecipeLineTO {
    return makeRecipeLine({ componentId: 8, componentName: "Pepperoni", amount, deletable: true, position: 2 });
}

export function makeSizeDetail(overrides: Partial<SizeDetailTO> = {}): SizeDetailTO {
    return {
        ...makeSize(),
        recipe: [makeRecipeLine({ amount: 90 }), pepperoniLine(40)],
        ...overrides,
    };
}

export function makeBranchVisibility(overrides: Partial<BranchVisibilityTO> = {}): BranchVisibilityTO {
    return {
        branchId: "branch-a",
        branchName: "Al Hidd",
        active: true,
        visible: true,
        unavailableSizes: [],
        hasKeetaShop: true,
        ...overrides,
    };
}

export function makeGroupSummary(overrides: Partial<MenuItemGroupSummaryTO> = {}): MenuItemGroupSummaryTO {
    return {
        groupId: 10,
        category: "Pizzas",
        name: "Pepperoni",
        nameAr: "بيبروني",
        photo: null,
        bestSeller: true,
        isNew: false,
        position: 1,
        archived: false,
        nameLocked: false,
        archivable: true,
        onKeeta: true,
        sizes: [
            makeSize(),
            makeSize({
                menuItemId: 102,
                size: "M",
                price: 4.5,
                keetaPrice: 4.95,
                cost: makeCostSummary({ totalCost: 1.2, price: 4.5, margin: 3.3, foodCostPercent: 26.7, keetaPrice: 4.95, keetaMargin: 3.75, keetaFoodCostPercent: 24.2 }),
            }),
            makeSize({
                menuItemId: 103,
                size: "L",
                price: 5.5,
                keetaPrice: 5.99,
                cost: makeCostSummary({ totalCost: 1.6, price: 5.5, margin: 3.9, foodCostPercent: 29.1, keetaPrice: 5.99, keetaMargin: 4.39, keetaFoodCostPercent: 26.7 }),
            }),
        ],
        visibleBranchIds: ["branch-a"],
        ...overrides,
    };
}

export function makeGroup(overrides: Partial<MenuItemGroupTO> = {}): MenuItemGroupTO {
    const summary = makeGroupSummary();
    return {
        ...summary,
        description: "Beef pepperoni and mozzarella",
        descriptionAr: null,
        photoId: null,
        sizes: [
            { ...summary.sizes[0], recipe: [makeRecipeLine({ amount: 90 }), pepperoniLine(40)] },
            { ...summary.sizes[1], recipe: [makeRecipeLine({ amount: 120 }), pepperoniLine(55)] },
            { ...summary.sizes[2], recipe: [makeRecipeLine({ amount: 160 }), pepperoniLine(75)] },
        ],
        branches: [
            makeBranchVisibility(),
            makeBranchVisibility({ branchId: "branch-b", branchName: "Riffa", visible: false }),
        ],
        warnings: [],
        ...overrides,
    };
}

export function makeIngredient(overrides: Partial<IngredientTO> = {}): IngredientTO {
    return {
        id: 7,
        name: "Mozzarella",
        unit: "GRAMS",
        label: null,
        labelAr: null,
        defaultDeletable: false,
        defaultShowToCustomer: true,
        productId: 70,
        productName: "Mozzarella block",
        productPrice: 4.5,
        productUnit: "GRAMS",
        manualCost: null,
        batch: false,
        unitCost: 0.0045,
        costSource: "PRODUCT",
        usedByLines: 4,
        warnings: [],
        ...overrides,
    };
}

export function makeExtraGroup(overrides: Partial<ExtraGroupTO> = {}): ExtraGroupTO {
    return {
        groupId: 20,
        name: "Extra Cheese",
        nameAr: "جبنة إضافية",
        photo: null,
        photoId: null,
        position: 1,
        archived: false,
        sizes: [
            { extraId: 201, size: "S", price: 0.3, keetaPrice: 0.35, available: true },
            { extraId: 202, size: "M", price: 0.4, keetaPrice: 0.45, available: true },
            { extraId: 203, size: "L", price: 0.5, keetaPrice: 0.55, available: true },
        ],
        ...overrides,
    };
}

export function makeTopping(overrides: Partial<ToppingTO> = {}): ToppingTO {
    return {
        id: 30,
        name: "Ranch Drizzle",
        nameAr: "صوص رانش",
        photo: null,
        photoId: null,
        price: 0.3,
        keetaPrice: 0.35,
        available: true,
        position: 1,
        archived: false,
        ...overrides,
    };
}

export function makeMenuPhoto(overrides: Partial<MenuPhotoTO> = {}): MenuPhotoTO {
    return {
        id: 41,
        url: "https://api.example.com/api/public/menu-photos/41.jpg",
        contentType: "image/jpeg",
        sizeBytes: 123456,
        width: 1200,
        height: 900,
        warnings: [],
        ...overrides,
    };
}

export function makeCostPreview(overrides: Partial<CostPreviewResponse> = {}): CostPreviewResponse {
    return {
        sizes: [{ key: "S", lines: [makeCostLine(), makeCostLine({ componentId: 8, componentName: "Pepperoni", amount: 40, unitCost: 0.0135, lineCost: 0.54 })], summary: makeCostSummary() }],
        ...overrides,
    };
}

export function makeAggregatorShop(overrides: Partial<AggregatorShopTO> = {}): AggregatorShopTO {
    return {
        shopId: 101,
        shopName: "IC Pizza Al Hidd",
        branchId: "branch-a",
        branchName: "Al Hidd",
        lastSync: makeSyncLog(),
        upToDate: true,
        ...overrides,
    };
}

export function makeAggregators(overrides: Partial<AggregatorsTO> = {}): AggregatorsTO {
    return {
        keetaEnabled: true,
        shops: [makeAggregatorShop()],
        ...overrides,
    };
}

export function makeLiveMenu(overrides: Partial<KeetaLiveMenuTO> = {}): KeetaLiveMenuTO {
    return {
        outcome: "FETCHED",
        shopId: 101,
        branchId: "branch-a",
        errors: [],
        fetchedAt: "2026-10-27T10:00:00Z",
        counts: {
            keetaCategories: 1,
            keetaProducts: 1,
            keetaProductsSoldOut: 0,
            ourCategories: 1,
            ourProducts: 1,
            ourProductsSoldOut: 0,
        },
        categories: [{ openItemCode: "cat-pizzas", name: "Pizzas" }],
        products: [
            {
                openItemCode: "spu-1",
                name: "Pepperoni",
                categoryCodes: ["cat-pizzas"],
                onSale: true,
                skus: [{ openItemCode: "sku-1-M", spec: "Medium", price: 4.5 }],
            },
        ],
        diff: {
            onlyOnKeeta: [],
            onlyOurs: [],
            priceDifferences: [],
            nameDifferences: [],
            statusDifferences: [],
            categoriesOnlyOnKeeta: [],
            categoriesOnlyOurs: [],
        },
        ...overrides,
    };
}
