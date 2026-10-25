import type {
    KeetaCategoryTO,
    KeetaGroupSummaryTO,
    KeetaPhotoResultTO,
    KeetaPriceCopyResultTO,
    KeetaProductSummaryTO,
    KeetaProductTO,
    KeetaSeedResultTO,
    KeetaSourcesTO,
} from "./types";

/**
 * Builders for the catalog editor's tests; `.testutil.ts` keeps CRA's testMatch from collecting it.
 * Each returns a complete, valid object and a test overrides only the field it is about.
 */

export function makeCategory(overrides: Partial<KeetaCategoryTO> = {}): KeetaCategoryTO {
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

export function makeSources(overrides: Partial<KeetaSourcesTO> = {}): KeetaSourcesTO {
    return {
        menuItems: [
            { id: 5, name: "Pepperoni", nameAr: "بيبروني", size: "Medium", category: "Pizza", productId: 11 },
            { id: 6, name: "Tiramisu", nameAr: "تيراميسو", size: null, category: "Desserts", productId: null },
        ],
        extras: [],
        toppings: [],
        components: [],
        ...overrides,
    };
}

export function makePhotoResult(overrides: Partial<KeetaPhotoResultTO> = {}): KeetaPhotoResultTO {
    return {
        outcome: "UPLOADED",
        productId: 11,
        shopId: 101,
        pictureUrl: "https://img.example/uploaded.jpg",
        warnings: [],
        keetaCode: null,
        keetaMessage: null,
        ...overrides,
    };
}

/** A first import: rows were added and nothing was left out. */
export function makeSeedResult(overrides: Partial<KeetaSeedResultTO> = {}): KeetaSeedResultTO {
    return {
        categoriesCreated: 6,
        productsCreated: 42,
        groupsCreated: 9,
        optionsCreated: 57,
        productLinksCreated: 80,
        optionLinksCreated: 12,
        warnings: [],
        ...overrides,
    };
}

/** Every empty price was filled from the web and none is left without one. */
export function makePriceCopyResult(overrides: Partial<KeetaPriceCopyResultTO> = {}): KeetaPriceCopyResultTO {
    return {
        productsFilled: 42,
        optionsFilled: 57,
        productsWithoutWebPrice: 0,
        optionsWithoutWebPrice: 0,
        ...overrides,
    };
}
