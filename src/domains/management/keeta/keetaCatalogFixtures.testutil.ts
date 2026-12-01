import type {
    KeetaCatalogStatusesTO,
    KeetaCategoryTO,
    KeetaGroupSummaryTO,
    KeetaItemAvailableTimeTO,
    KeetaProductStatusTO,
    KeetaProductSummaryTO,
    KeetaProductTO,
    KeetaShopPushTO,
    KeetaStatusChangeTO,
} from "./types";

/**
 * Builders for the Modifiers tab's tests; `.testutil.ts` keeps CRA's testMatch from collecting it.
 * Each returns a complete, valid object and a test overrides only the field it is about.
 */

export function makeKeetaCategory(overrides: Partial<KeetaCategoryTO> = {}): KeetaCategoryTO {
    return {
        id: 1,
        code: "cat-1",
        sourceCategory: null,
        name: "Pizza",
        nameAr: "بيتزا",
        displayName: "Pizza",
        displayNameAr: "بيتزا",
        sequence: 10,
        availableTime: null,
        productCount: 2,
        ...overrides,
    };
}

export function makeProductSummary(overrides: Partial<KeetaProductSummaryTO> = {}): KeetaProductSummaryTO {
    return {
        id: 11,
        code: "spu-11",
        skuCode: "sku-11",
        menuItemId: 5,
        categoryId: 1,
        displayName: "Pepperoni Medium",
        displayNameAr: "بيبروني وسط",
        keetaPrice: 4.5,
        specialty: false,
        enabled: true,
        pictureUrl: null,
        sequence: 10,
        ...overrides,
    };
}

export function makeProduct(overrides: Partial<KeetaProductTO> = {}): KeetaProductTO {
    return {
        ...makeProductSummary(),
        name: null,
        nameAr: null,
        description: null,
        descriptionAr: null,
        isSpecialty: null,
        availableTime: null,
        allergens: [],
        source: {
            name: "Pepperoni",
            nameAr: "بيبروني",
            size: "Medium",
            category: "Pizza",
            description: "Beef pepperoni and mozzarella",
            descriptionAr: null,
            photo: null,
            bestSeller: true,
        },
        pictureOverrideUrl: null,
        pictureRemoved: false,
        groups: [],
        spec: null,
        specAr: null,
        displaySpec: null,
        displaySpecAr: null,
        ...overrides,
    };
}

/** The selling time of menu item group 10 (Pepperoni), whose three sizes have Keeta products 41-43: all day. */
export function makeItemAvailableTime(overrides: Partial<KeetaItemAvailableTimeTO> = {}): KeetaItemAvailableTimeTO {
    return {
        groupId: 10,
        productIds: [41, 42, 43],
        availableTime: null,
        mixed: false,
        ...overrides,
    };
}

export function makeGroup(overrides: Partial<KeetaGroupSummaryTO> = {}): KeetaGroupSummaryTO {
    return {
        id: 21,
        code: "grp-21",
        role: "CUSTOM",
        name: null,
        nameAr: null,
        displayName: "Extra toppings",
        displayNameAr: null,
        minNumber: 0,
        maxNumber: null,
        repeatable: 0,
        optionCount: 3,
        productCount: 1,
        nestingOptionCount: 0,
        ...overrides,
    };
}

export function makeProductStatus(overrides: Partial<KeetaProductStatusTO> = {}): KeetaProductStatusTO {
    return {
        productId: 12,
        code: "spu-12",
        enabled: true,
        keetaStatus: "ON_SALE",
        soldOutReason: null,
        unavailableAt: [],
        ...overrides,
    };
}

export function makeStatuses(overrides: Partial<KeetaCatalogStatusesTO> = {}): KeetaCatalogStatusesTO {
    return { products: [], options: [], ...overrides };
}

export function makeShopPush(overrides: Partial<KeetaShopPushTO> = {}): KeetaShopPushTO {
    return {
        shopId: 7,
        shopName: "Seef shop",
        branchId: "branch-b",
        outcome: "PUSHED",
        keetaCode: null,
        keetaMessage: null,
        ...overrides,
    };
}

export function makeStatusChange(overrides: Partial<KeetaStatusChangeTO> = {}): KeetaStatusChangeTO {
    return {
        outcome: "PUSHED",
        enabled: false,
        message: "Done",
        product: null,
        option: null,
        shops: [makeShopPush()],
        requiredGroup: null,
        ...overrides,
    };
}
