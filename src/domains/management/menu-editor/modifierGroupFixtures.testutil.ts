import type { ItemSize, WarningTO } from "./types";
import type {
    AttachmentTO,
    DryRunTO,
    ItemModifiersTO,
    ItemOverrideTO,
    ModifierGroupLocksTO,
    ModifierGroupSummaryTO,
    ModifierGroupTO,
    ModifierOptionTO,
    ModifierTargetsTO,
    PriceTO,
    ResolvedGroupTO,
    ResolvedOptionTO,
} from "./modifierGroupTypes";

/**
 * Builders for the modifier-group tests; `.testutil.ts` keeps CRA's testMatch from collecting it.
 * Each returns a complete, valid object and a test overrides only the field it is about. The defaults are a
 * manager's CHOICE group "Sauces" (optional, unlimited, one price) attached to the Pizzas category.
 */

const MANAGER_LOCKS: ModifierGroupLocksTO = { options: false, rule: false, pricing: true, archive: false };

export function onePrice(price: number, keetaPrice: number | null = null): PriceTO[] {
    return [{ size: null, price, keetaPrice, offered: true }];
}

export function perSizePrices(prices: { S: number; M: number; L: number }, keetaPrices?: { S: number; M: number; L: number }): PriceTO[] {
    return (["S", "M", "L"] as const).map(size => ({
        size,
        price: prices[size],
        keetaPrice: keetaPrices === undefined ? null : keetaPrices[size],
        offered: true,
    }));
}

export function makeAttachment(overrides: Partial<AttachmentTO> = {}): AttachmentTO {
    return { target: "CATEGORY", categoryId: 1, itemGroupId: null, name: "Pizzas", sizes: null, ...overrides };
}

export function makeModifierGroupSummary(overrides: Partial<ModifierGroupSummaryTO> = {}): ModifierGroupSummaryTO {
    return {
        id: 60,
        name: "Sauces",
        nameAr: "صلصات",
        kind: "CHOICE",
        systemKey: null,
        legacy: null,
        min: 0,
        max: null,
        maxPerOption: 1,
        pricing: "ONE_PRICE",
        priority: 60,
        soldOnOurs: true,
        soldOnKeeta: true,
        enabled: true,
        archived: false,
        freeCount: 0,
        optionCount: 0,
        attachments: [makeAttachment()],
        locked: { ...MANAGER_LOCKS },
        ...overrides,
    };
}

export function makeModifierOption(overrides: Partial<ModifierOptionTO> = {}): ModifierOptionTO {
    return {
        id: 600,
        groupId: 60,
        name: "Ranch",
        nameAr: "رانش",
        photo: null,
        photoId: null,
        isNew: false,
        prices: onePrice(0.5, 0.5),
        isDefault: false,
        position: 10,
        archived: false,
        recipe: [],
        branches: [
            { branchId: "branch-a", branchName: "Al Hidd", available: true },
            { branchId: "branch-b", branchName: "Riffa", available: true },
        ],
        systemFlag: null,
        legacyExtraGroupId: null,
        legacyToppingId: null,
        ...overrides,
    };
}

export function makeModifierGroup(overrides: Partial<ModifierGroupTO> = {}): ModifierGroupTO {
    const options = overrides.options ?? [];
    return {
        ...makeModifierGroupSummary({ optionCount: options.filter(option => !option.archived).length }),
        options,
        warnings: [],
        ...overrides,
    };
}

export function makeDryRun(warnings: WarningTO[] = []): DryRunTO {
    return { warnings };
}

/** The contract's sentence: "These items can no longer be ordered: A, B". */
export function makeItemsUnorderableWarning(names: string[]): WarningTO {
    return { code: "ITEMS_UNORDERABLE", message: `These items can no longer be ordered: ${names.join(", ")}` };
}

export function makeModifierTargets(overrides: Partial<ModifierTargetsTO> = {}): ModifierTargetsTO {
    return {
        categories: [
            { id: 1, name: "Pizzas", nameAr: "بيتزا", sizes: "SML", itemCount: 2 },
            { id: 2, name: "Drinks", nameAr: "مشروبات", sizes: "ONE", itemCount: 1 },
        ],
        items: [
            { itemGroupId: 10, name: "Pepperoni", nameAr: "ببروني", category: "Pizzas", sizes: ["S", "M", "L"], groupCount: 5, overridden: false },
            { itemGroupId: 11, name: "Margherita", nameAr: "مارغريتا", category: "Pizzas", sizes: ["S", "M", "L"], groupCount: 5, overridden: true },
            { itemGroupId: 20, name: "Cola", nameAr: "كولا", category: "Drinks", sizes: [null], groupCount: 0, overridden: false },
        ],
        ingredients: [
            { id: 1, name: "Mozzarella", unit: "GRAMS" },
            { id: 2, name: "Pepperoni", unit: "GRAMS" },
        ],
        branches: [
            { branchId: "branch-a", branchName: "Al Hidd" },
            { branchId: "branch-b", branchName: "Riffa" },
        ],
        ...overrides,
    };
}

export function makeResolvedOption(overrides: Partial<ResolvedOptionTO> = {}): ResolvedOptionTO {
    return {
        optionId: 600,
        componentId: null,
        name: "Ranch",
        nameAr: "رانش",
        photo: null,
        isNew: false,
        price: 0.5,
        keetaPrice: 0.5,
        isDefault: false,
        hidden: false,
        available: null,
        ...overrides,
    };
}

export function makeResolvedGroup(overrides: Partial<ResolvedGroupTO> = {}): ResolvedGroupTO {
    return {
        groupId: 60,
        name: "Sauces",
        nameAr: "صلصات",
        kind: "CHOICE",
        systemKey: null,
        pricing: "ONE_PRICE",
        min: 0,
        max: null,
        maxPerOption: 1,
        priority: 60,
        soldOnOurs: true,
        soldOnKeeta: true,
        source: "CATEGORY",
        overridden: false,
        hidden: false,
        options: [makeResolvedOption()],
        ...overrides,
    };
}

export function makeItemOverride(overrides: Partial<ItemOverrideTO> = {}): ItemOverrideTO {
    return { groupId: 60, hidden: false, priority: null, min: null, max: null, options: [], ...overrides };
}

export function makeItemModifiers(overrides: Partial<ItemModifiersTO> = {}): ItemModifiersTO {
    const sizes: ItemSize[] = ["S", "M", "L"];
    return {
        itemGroupId: 10,
        name: "Pepperoni",
        nameAr: "ببروني",
        category: "Pizzas",
        sizes: sizes.map((size, index) => ({ menuItemId: 100 + index, size, groups: [makeResolvedGroup()] })),
        overrides: [],
        itemGroupIds: [],
        ...overrides,
    };
}

const SYSTEM_LOCKS: ModifierGroupLocksTO = { options: true, rule: true, pricing: true, archive: true };
const LEGACY_LOCKS: ModifierGroupLocksTO = { options: false, rule: false, pricing: true, archive: true };
const REMOVE_LOCKS: ModifierGroupLocksTO = { options: true, rule: false, pricing: true, archive: true };

/** The five groups of the contract's one-time conversion, priorities 10 to 50, with the Locks table's flags. */
export const CONVERTED_GROUPS: ModifierGroupSummaryTO[] = [
    makeModifierGroupSummary({
        id: 1,
        name: "Dough",
        nameAr: "العجين",
        kind: "SYSTEM",
        systemKey: "DOUGH",
        min: 1,
        max: 1,
        priority: 10,
        optionCount: 2,
        attachments: [makeAttachment({ name: "Pizzas", sizes: ["M", "L"] })],
        locked: { ...SYSTEM_LOCKS },
    }),
    makeModifierGroupSummary({
        id: 2,
        name: "Garlic crust",
        nameAr: "حافة الثوم",
        kind: "SYSTEM",
        systemKey: "GARLIC_CRUST",
        min: 1,
        max: 1,
        priority: 20,
        optionCount: 2,
        attachments: [makeAttachment()],
        locked: { ...SYSTEM_LOCKS },
    }),
    makeModifierGroupSummary({
        id: 3,
        name: "Extras",
        nameAr: "إضافات",
        legacy: "EXTRAS",
        pricing: "PER_SIZE",
        priority: 30,
        attachments: [makeAttachment()],
        locked: { ...LEGACY_LOCKS },
    }),
    makeModifierGroupSummary({
        id: 4,
        name: "Drizzles",
        nameAr: "صوصات",
        legacy: "DRIZZLES",
        priority: 40,
        attachments: [makeAttachment()],
        locked: { ...LEGACY_LOCKS },
    }),
    makeModifierGroupSummary({
        id: 5,
        name: "Remove ingredients",
        nameAr: "إزالة المكونات",
        kind: "REMOVE",
        priority: 50,
        optionCount: 0,
        attachments: [makeAttachment({ categoryId: 1, name: "Pizzas" }), makeAttachment({ categoryId: 3, name: "Wraps" })],
        locked: { ...REMOVE_LOCKS },
    }),
];
