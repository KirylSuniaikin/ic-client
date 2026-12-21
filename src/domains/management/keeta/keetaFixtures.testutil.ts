import type { IBranch } from "../inventory/types";
import type {
    KeetaHoursResultTO,
    KeetaMenuIssueTO,
    KeetaPhotoResultTO,
    KeetaShopTO,
    KeetaStatusTO,
    KeetaStoreStatusTO,
    KeetaSyncLogTO,
    KeetaSyncReportTO,
} from "./types";

/**
 * Builders for the Keeta screens' tests. Named `.testutil.ts` so CRA's testMatch does not collect it
 * as an (empty) suite. Each builder returns a complete, valid object; a test overrides only the field
 * it is about.
 */

export const BRANCH_SEEF_ID = "11111111-1111-1111-1111-111111111111";
export const BRANCH_ADLIYA_ID = "22222222-2222-2222-2222-222222222222";

export function makeBranch(id: string, branchName: string): IBranch {
    return {
        id,
        externalId: `ext-${branchName}`,
        branchNo: 1,
        branchName,
        locale: "en",
        latitude: null,
        longitude: null,
    };
}

export const BRANCHES: IBranch[] = [makeBranch(BRANCH_SEEF_ID, "Seef"), makeBranch(BRANCH_ADLIYA_ID, "Adliya")];

export function makeShop(overrides: Partial<KeetaShopTO> = {}): KeetaShopTO {
    return {
        shopId: 101,
        name: "IC Pizza Seef",
        brandId: 9,
        authorizedAt: "2026-10-01T10:00:00",
        removedAt: null,
        branchId: BRANCH_SEEF_ID,
        ...overrides,
    };
}

export function makeStore(overrides: Partial<KeetaStoreStatusTO["state"]> = {}, hours: KeetaStoreStatusTO["hours"] = null): KeetaStoreStatusTO {
    return {
        state: {
            shopId: 101,
            shopName: "IC Pizza Seef",
            branchId: BRANCH_SEEF_ID,
            keetaOpen: true,
            pausedByUs: false,
            pausedBy: null,
            pausedAt: null,
            resumedBy: null,
            resumedAt: null,
            platformOverride: false,
            keetaStatus: 3,
            deliveryRestStatus: 1,
            pickupRestStatus: 1,
            keetaStateSource: "WEBHOOK",
            keetaStateAt: "2026-10-22T18:30:00",
            at: "2026-10-22T18:30:00",
            ...overrides,
        },
        hours,
    };
}

export function makeStatus(overrides: Partial<KeetaStatusTO> = {}): KeetaStatusTO {
    return {
        enabled: true,
        signatureMode: "ENFORCE",
        ipCheckMode: "LOG",
        token: {
            exists: true,
            status: "ACTIVE",
            expiresAt: "2026-11-05T09:15:00",
            lastRefreshAt: "2026-10-22T09:15:00",
            lastRefreshError: null,
        },
        shops: [makeShop()],
        lastReceivedByEvent: [
            { eventId: 1202, receivedAt: "2026-10-22T20:01:00" },
            { eventId: 1101, receivedAt: "2026-10-22T19:00:00" },
            { eventId: 9999, receivedAt: "2026-10-21T08:00:00" },
        ],
        inboxCounts: { RECEIVED: 1, PROCESSED: 12, IGNORED: 3, FAILED: 2 },
        stores: [makeStore()],
        ...overrides,
    };
}

export function makeIssue(overrides: Partial<KeetaMenuIssueTO> = {}): KeetaMenuIssueTO {
    return {
        code: "MISSING_PRICE",
        openItemCode: "spu-12",
        message: "Product has no Keeta price",
        itemName: "Margherita",
        menuItemGroupId: 12,
        ...overrides,
    };
}

export function makeSyncReport(overrides: Partial<KeetaSyncReportTO> = {}): KeetaSyncReportTO {
    return {
        outcome: "DRY_RUN",
        shopId: 101,
        branchId: BRANCH_SEEF_ID,
        valid: true,
        counts: {
            categories: 4,
            spus: 31,
            groups: 12,
            options: 80,
            specialty: 5,
            spusSoldOut: 2,
            optionsSoldOut: 1,
            excluded: 3,
        },
        errors: [],
        warnings: [],
        payloadHash: "abc123",
        taskId: null,
        syncId: null,
        payload: { categories: [] },
        photoWarnings: [],
        photoResults: [],
        ...overrides,
    };
}

export function makePhotoResult(overrides: Partial<KeetaPhotoResultTO> = {}): KeetaPhotoResultTO {
    return {
        productId: 12,
        openItemCode: "spu-12",
        itemName: "Margherita",
        menuItemGroupId: 12,
        outcome: "UPLOADED",
        reasonCode: null,
        reason: null,
        ...overrides,
    };
}

export function makeSyncLog(overrides: Partial<KeetaSyncLogTO> = {}): KeetaSyncLogTO {
    return {
        id: 1,
        shopId: 101,
        taskId: 555,
        pictureTaskId: null,
        state: "COMPLETED",
        requestedBy: "owner",
        requestedAt: "2026-10-22T20:00:00",
        payloadHash: "abc123",
        categoryCount: 4,
        spuCount: 31,
        groupCount: 12,
        optionCount: 80,
        resultAt: "2026-10-22T20:01:00",
        errorCount: 0,
        errors: [],
        pictureResultAt: null,
        pictureErrorCount: null,
        pictureErrors: [],
        ...overrides,
    };
}

/** A schedule day is `[start, end]` seconds; the week keys are Keeta's `mon`..`sun`. */
export function makeWeek(open: [number, number], closedDays: string[] = []): Record<string, { startTime: number; endTime: number }[]> {
    const week: Record<string, { startTime: number; endTime: number }[]> = {};
    for (const day of ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]) {
        week[day] = closedDays.includes(day)
            ? [{ startTime: 0, endTime: 0 }]
            : [{ startTime: open[0], endTime: open[1] }];
    }
    return week;
}

export function makeHoursResult(overrides: Partial<KeetaHoursResultTO> = {}): KeetaHoursResultTO {
    return { outcome: "COMPARED", shopId: 101, ...overrides };
}
