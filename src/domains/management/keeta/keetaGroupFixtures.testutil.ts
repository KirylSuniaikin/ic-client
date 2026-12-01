import type { KeetaGroupDetailTO, KeetaGroupUsageTO, KeetaOptionStatusTO, KeetaOptionTO } from "./types";
import { makeGroup } from "./keetaCatalogFixtures.testutil";

/**
 * Builders for the choice-group tests; `.testutil.ts` keeps CRA's testMatch from collecting it.
 * Each returns a complete, valid object and a test overrides only the field it is about.
 */

export function makeOption(overrides: Partial<KeetaOptionTO> = {}): KeetaOptionTO {
    return {
        id: 90,
        code: "opt-90",
        groupId: 21,
        sourceKind: "EXTRA",
        sourceId: 8,
        flag: null,
        name: null,
        nameAr: null,
        displayName: "Mushrooms",
        displayNameAr: null,
        keetaPrice: 0.5,
        sequence: 10,
        relatedProductId: null,
        relatedKind: null,
        relatedProductName: null,
        nestedGroups: [],
        ...overrides,
    };
}

export function makeOptionStatus(overrides: Partial<KeetaOptionStatusTO> = {}): KeetaOptionStatusTO {
    return {
        optionId: 90,
        code: "opt-90",
        groupId: 21,
        enabled: true,
        keetaStatus: "ON_SALE",
        soldOutReason: null,
        unavailableAt: [],
        ...overrides,
    };
}

export function makeGroupDetail(overrides: Partial<KeetaGroupDetailTO> = {}): KeetaGroupDetailTO {
    return {
        group: makeGroup(),
        options: [
            makeOption(),
            makeOption({ id: 91, code: "opt-91", sourceId: 9, displayName: "Olives", keetaPrice: 0.25, sequence: 20 }),
            makeOption({ id: 92, code: "opt-92", sourceKind: null, sourceId: null, name: "Chili flakes", displayName: "Chili flakes", keetaPrice: null, sequence: 30 }),
        ],
        ...overrides,
    };
}

export function makeUsage(overrides: Partial<KeetaGroupUsageTO> = {}): KeetaGroupUsageTO {
    return {
        groupId: 21,
        products: [
            { id: 11, code: "spu-11", displayName: "Pepperoni Medium" },
            { id: 12, code: "spu-12", displayName: "Margherita Medium" },
        ],
        options: [{ id: 95, code: "opt-95", displayName: "Choose your pizza" }],
        ...overrides,
    };
}
