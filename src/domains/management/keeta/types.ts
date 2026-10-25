// Mirrors the owner-only /api/keeta/admin records field for field (KeetaAdminTOs, KeetaStoreTOs,
// KeetaHoursTOs, KeetaMenuTOs). Timestamps are LocalDateTime strings in Bahrain time, no zone.

/** Typed error for a refused Keeta admin request, matching DeliveryApiError's shape. */
export class KeetaApiError extends Error {
    readonly status: number;
    /** The backend's outcome value when the refusal came as an outcome body, else null. */
    readonly outcome: string | null;
    /** Keeta's own error code when Keeta was the one that refused. */
    readonly keetaCode: number | null;

    constructor(message: string, status: number, outcome: string | null = null, keetaCode: number | null = null) {
        super(message);
        this.name = "KeetaApiError";
        this.status = status;
        this.outcome = outcome;
        this.keetaCode = keetaCode;
    }
}

export type KeetaVerificationMode = "OFF" | "LOG" | "ENFORCE";
export type KeetaTokenStatus = "ACTIVE" | "REVOKED" | "SUPERSEDED";
export type KeetaInboxStatus = "RECEIVED" | "PROCESSED" | "IGNORED" | "FAILED";

export interface KeetaTokenTO {
    exists: boolean;
    status: KeetaTokenStatus | null;
    expiresAt: string | null;
    lastRefreshAt: string | null;
    lastRefreshError: string | null;
}

export interface KeetaShopTO {
    shopId: number;
    name: string | null;
    brandId: number | null;
    authorizedAt: string | null;
    removedAt: string | null;
    branchId: string | null;
}

export interface KeetaEventReceiptTO {
    eventId: number;
    receivedAt: string;
}

export type KeetaStateSource = "OUR_CALL" | "STORE_DETAILS" | "WEBHOOK";

export interface KeetaStoreStateTO {
    shopId: number;
    shopName: string | null;
    branchId: string | null;
    /** Null until Keeta's status is first learned: not the same as closed. */
    keetaOpen: boolean | null;
    pausedByUs: boolean;
    pausedBy: string | null;
    pausedAt: string | null;
    resumedBy: string | null;
    resumedAt: string | null;
    platformOverride: boolean;
    /** 3 open, 4 rest. */
    keetaStatus: number | null;
    /** 0 not enabled, 1 available, 2 unavailable. */
    deliveryRestStatus: number | null;
    pickupRestStatus: number | null;
    keetaStateSource: KeetaStateSource | null;
    keetaStateAt: string | null;
    at: string | null;
}

/**
 * The POS pause and resume of a shop (POST /api/keeta/shops/{shopId}/pause|resume), mirrored from
 * KeetaStoreTOs. Beside KeetaStoreStateTO because the badge shows the state an action answers with.
 */
export type KeetaStoreActionOutcome =
    | "PAUSED"
    | "RESUMED"
    | "SHOP_NOT_FOUND"
    | "SHOP_REMOVED"
    | "SHOP_NOT_MAPPED"
    | "DISABLED"
    | "NO_ACTIVE_TOKEN"
    | "BUSY"
    | "KEETA_REJECTED"
    | "KEETA_UNREACHABLE";

/** `@JsonInclude(NON_NULL)` on the backend: absent fields are left out, not null. */
export interface KeetaStoreActionResultTO {
    outcome: KeetaStoreActionOutcome;
    shopId: number;
    keetaCode?: number;
    keetaMessage?: string;
    state?: KeetaStoreStateTO;
}

/** The /topic/{branchId}/keeta-store-state frame. It carries no `pausedAt`, so a reader refetches the state. */
export interface KeetaStoreStatePushTO {
    shopId: number;
    keetaOpen: boolean | null;
    pausedByUs: boolean;
    pausedBy: string | null;
    platformOverride: boolean;
    at: string | null;
}

export interface KeetaHoursSummaryTO {
    /** Null when the hours have not been compared, or our own schedule was unusable. */
    matches: boolean | null;
    keetaHoursAt: string | null;
    checkedAt: string | null;
    lastPushAt: string | null;
}

export interface KeetaStoreStatusTO {
    state: KeetaStoreStateTO;
    hours: KeetaHoursSummaryTO | null;
}

export interface KeetaStatusTO {
    enabled: boolean;
    signatureMode: KeetaVerificationMode;
    ipCheckMode: KeetaVerificationMode;
    token: KeetaTokenTO;
    shops: KeetaShopTO[];
    lastReceivedByEvent: KeetaEventReceiptTO[];
    inboxCounts: Record<KeetaInboxStatus, number>;
    stores: KeetaStoreStatusTO[];
}

export type KeetaConnectionFailure = "DISABLED" | "NO_ACTIVE_TOKEN";

export interface KeetaResourcesCheckTO {
    ok: boolean;
    brandId: number | null;
    shopCount: number | null;
    /** Null when Keeta never answered (a transport error). */
    keetaCode: number | null;
    keetaMessage: string | null;
}

export interface KeetaShopCheckTO {
    shopId: number;
    name: string | null;
    availableForOrder: boolean | null;
    /** Keeta's store status, 3 on and 4 off; null when the call failed. */
    status: number | null;
    ok: boolean;
    keetaCode: number | null;
    keetaMessage: string | null;
}

/** Either a refusal (`ok` false plus `failure`) or a report; unused fields are omitted by the server. */
export interface KeetaConnectionTestTO {
    ok: boolean;
    failure?: KeetaConnectionFailure;
    checkedAt?: string;
    resources?: KeetaResourcesCheckTO;
    shops?: KeetaShopCheckTO[];
}

export type KeetaHoursOutcome =
    | "DRY_RUN"
    | "PUSHED"
    | "COMPARED"
    | "INVALID"
    | "CLOSED_WEEK"
    | "NO_SCHEDULE"
    | "SHOP_NOT_FOUND"
    | "SHOP_REMOVED"
    | "SHOP_NOT_MAPPED"
    | "DISABLED"
    | "NO_ACTIVE_TOKEN"
    | "BUSY"
    | "KEETA_REJECTED"
    | "KEETA_UNREACHABLE";

/** Seconds of the day, 0 to 86400. A closed day is the single period 0/0. */
export interface KeetaBusinessHour {
    startTime: number;
    endTime: number;
}

/** Keyed `mon`..`sun`. */
export type KeetaWeekHours = Record<string, KeetaBusinessHour[]>;

export interface KeetaHoursIssueTO {
    code: string;
    day: string | null;
    message: string;
}

/** Unused fields are omitted by the server, so every one beyond the outcome and the shop is optional. */
export interface KeetaHoursResultTO {
    outcome: KeetaHoursOutcome;
    shopId: number;
    branchId?: string;
    strategy?: string;
    payload?: KeetaWeekHours;
    errors?: KeetaHoursIssueTO[];
    warnings?: KeetaHoursIssueTO[];
    keetaHours?: KeetaWeekHours;
    matches?: boolean;
    differingDays?: string[];
    keetaCode?: number;
    keetaMessage?: string;
}

export type KeetaSyncOutcome =
    | "DRY_RUN"
    | "SUBMITTED"
    | "SHOP_NOT_FOUND"
    | "SHOP_REMOVED"
    | "SHOP_NOT_MAPPED"
    | "BRANCH_NOT_FOUND"
    | "INVALID"
    | "DISABLED"
    | "NO_ACTIVE_TOKEN"
    | "BUSY"
    | "KEETA_REJECTED"
    | "KEETA_UNREACHABLE";

export interface KeetaSyncCountsTO {
    categories: number;
    spus: number;
    groups: number;
    options: number;
    specialty: number;
    spusSoldOut: number;
    optionsSoldOut: number;
    excluded: number;
}

export interface KeetaMenuIssueTO {
    code: string;
    /** The Keeta code of what the finding is about; null when it is about the whole menu. */
    openItemCode: string | null;
    message: string;
}

export interface KeetaSyncReportTO {
    outcome: KeetaSyncOutcome;
    shopId: number | null;
    branchId: string | null;
    valid: boolean;
    counts: KeetaSyncCountsTO | null;
    errors: KeetaMenuIssueTO[];
    warnings: KeetaMenuIssueTO[];
    payloadHash: string | null;
    taskId: number | null;
    syncId: number | null;
    /** The body a dry run would send. Never rendered. */
    payload: unknown;
}

export type KeetaSyncState = "PENDING" | "COMPLETED" | "COMPLETED_WITH_ERRORS" | "UNSOLICITED";

export interface KeetaSyncErrorTO {
    openItemCode: string | null;
    name: string | null;
    code: number | null;
    message: string | null;
}

export interface KeetaPictureErrorTO {
    openItemCode: string | null;
    name: string | null;
    url: string | null;
    code: number | null;
    message: string | null;
}

export interface KeetaSyncLogTO {
    id: number;
    shopId: number;
    taskId: number | null;
    pictureTaskId: number | null;
    state: KeetaSyncState;
    requestedBy: string | null;
    requestedAt: string | null;
    payloadHash: string | null;
    categoryCount: number | null;
    spuCount: number | null;
    groupCount: number | null;
    optionCount: number | null;
    resultAt: string | null;
    errorCount: number | null;
    errors: KeetaSyncErrorTO[];
    pictureResultAt: string | null;
    pictureErrorCount: number | null;
    pictureErrors: KeetaPictureErrorTO[];
}

/** What a sync is aimed at: a live sync needs the shop, a dry run may name just a branch. */
export type KeetaSyncTarget = { shopId: number } | { branchId: string };

// ---- Catalog editor (/api/keeta/admin/menu/catalog) ----
// Mirrors KeetaCatalogTOs field for field.

/**
 * Keeta's `availableTime`. Code 0 (all day) is stored as null by the server, so a value read from it is
 * never code 0; the member is kept because Keeta's schema has it.
 */
export type KeetaAvailableTimeTO =
    | { code: 0 }
    /** Seven strings Monday to Sunday: `""` is a day not sold, else `HH:mm-HH:mm` periods joined by `", "`. */
    | { code: 1; values: string[] }
    | { code: 2; available: KeetaTimeRangeTO[] };

/** A date range in epoch milliseconds; a missing end means "from the start, with no end". */
export interface KeetaTimeRangeTO {
    startTimestamp: number;
    endTimestamp?: number | null;
}

/** Keeta's allergen names, exactly as they go on the wire. */
export const KEETA_ALLERGENS = [
    "Celery",
    "Sulfite",
    "Milk",
    "Nuts",
    "Peanuts",
    "Fish",
    "Grains",
    "Soybeans",
    "Lupins",
    "Molluscs",
    "Sesame seeds",
    "Mustard",
    "Eggs",
    "Crustaceans",
] as const;

export type KeetaAllergen = (typeof KEETA_ALLERGENS)[number];

export interface CategoryRequest {
    name: string | null;
    nameAr: string | null;
    availableTime: KeetaAvailableTimeTO | null;
}

export interface KeetaCategoryTO {
    id: number;
    code: string;
    sourceCategory: string | null;
    /** The overrides as stored. */
    name: string | null;
    nameAr: string | null;
    /** What the next sync sends. */
    displayName: string | null;
    displayNameAr: string | null;
    sequence: number | null;
    availableTime: KeetaAvailableTimeTO | null;
    productCount: number;
}

export interface ProductUpdateRequest {
    categoryId: number;
    name: string | null;
    nameAr: string | null;
    description: string | null;
    descriptionAr: string | null;
    keetaPrice: number | null;
    /** Null means "follow the web menu's best-seller flag". */
    isSpecialty: boolean | null;
    availableTime: KeetaAvailableTimeTO | null;
    allergens: KeetaAllergen[];
    enabled: boolean;
}

export interface ProductCreateRequest extends ProductUpdateRequest {
    /** Null makes a Keeta-only product. */
    menuItemId: number | null;
}

export interface KeetaProductSummaryTO {
    id: number;
    code: string;
    skuCode: string;
    menuItemId: number | null;
    categoryId: number | null;
    displayName: string | null;
    displayNameAr: string | null;
    keetaPrice: number | null;
    specialty: boolean;
    enabled: boolean;
    pictureUrl: string | null;
    sequence: number | null;
}

export interface KeetaLinkedGroupTO {
    groupId: number;
    code: string;
    displayName: string | null;
    sequence: number | null;
}

export interface KeetaProductSourceTO {
    name: string | null;
    nameAr: string | null;
    size: string | null;
    category: string | null;
    description: string | null;
    descriptionAr: string | null;
    photo: string | null;
    bestSeller: boolean;
}

export interface KeetaProductTO extends KeetaProductSummaryTO {
    name: string | null;
    nameAr: string | null;
    description: string | null;
    descriptionAr: string | null;
    isSpecialty: boolean | null;
    availableTime: KeetaAvailableTimeTO | null;
    allergens: KeetaAllergen[];
    /** The menu item the product stands for; null for a Keeta-only product. */
    source: KeetaProductSourceTO | null;
    pictureOverrideUrl: string | null;
    pictureRemoved: boolean;
    groups: KeetaLinkedGroupTO[];
}

/** The three fields that say which photo a product shows; `pictureUrl` is the effective one. */
export type KeetaProductPhoto = Pick<KeetaProductTO, "pictureUrl" | "pictureOverrideUrl" | "pictureRemoved">;

export type KeetaGroupRole =
    | "EXTRAS_S"
    | "EXTRAS_M"
    | "EXTRAS_L"
    | "DRIZZLE"
    | "DOUGH"
    | "GARLIC"
    | "CHERRY"
    | "REMOVE"
    | "BETTER_TOGETHER"
    | "COMBO_PIZZA_S"
    | "COMBO_PIZZA_M"
    | "COMBO_PIZZA_L"
    | "COMBO_BRICK"
    | "COMBO_DRINK"
    | "COMBO_SAUCE"
    | "CUSTOM";

export interface KeetaGroupSummaryTO {
    id: number;
    code: string;
    role: KeetaGroupRole;
    name: string | null;
    nameAr: string | null;
    displayName: string | null;
    displayNameAr: string | null;
    minNumber: number;
    maxNumber: number | null;
    repeatable: number;
    optionCount: number;
    productCount: number;
    nestingOptionCount: number;
}

export interface KeetaSourceMenuItemTO {
    id: number;
    name: string;
    nameAr: string | null;
    size: string | null;
    category: string | null;
    /** The product this item already has, withdrawn ones included; such an item cannot be linked again. */
    productId: number | null;
}

export interface KeetaSourcesTO {
    menuItems: KeetaSourceMenuItemTO[];
    extras: { id: number; name: string; size: string | null }[];
    toppings: { id: number; name: string }[];
    components: { id: number; name: string; label: string | null; removable: boolean }[];
}

export type KeetaPhotoOutcome =
    | "UPLOADED"
    | "UNCHANGED"
    | "DISABLED"
    | "NO_SHOP"
    | "SHOP_NOT_FOUND"
    | "SHOP_REMOVED"
    | "NO_ACTIVE_TOKEN"
    | "KEETA_REJECTED"
    | "KEETA_UNREACHABLE";

export interface KeetaPhotoResultTO {
    outcome: KeetaPhotoOutcome;
    productId: number;
    shopId: number | null;
    pictureUrl: string | null;
    warnings: string[];
    keetaCode: number | null;
    keetaMessage: string | null;
}

/** POST /api/keeta/admin/menu/seed: the catalog rows this run added. All zero: the catalog already covered our menu. */
export interface KeetaSeedResultTO {
    categoriesCreated: number;
    productsCreated: number;
    groupsCreated: number;
    optionsCreated: number;
    productLinksCreated: number;
    optionLinksCreated: number;
    /** Menu rows the seed could not use (no category, no name, an unsupported size). */
    warnings: string[];
}

/** POST /api/keeta/admin/menu/prices/copy-web: the empty Keeta prices filled from web prices, and those left empty. */
export interface KeetaPriceCopyResultTO {
    productsFilled: number;
    optionsFilled: number;
    productsWithoutWebPrice: number;
    optionsWithoutWebPrice: number;
}

// ---- Choice groups and options ----

export interface GroupRequest {
    name: string | null;
    nameAr: string | null;
    minNumber: number;
    /** Null means "as many as there are options". */
    maxNumber: number | null;
    /** 1 lets a customer pick the same option more than once. */
    repeatable: 0 | 1;
}

export type KeetaOptionSourceKind = "FLAG" | "EXTRA" | "TOPPING" | "COMPONENT" | "MENU_ITEM";

/** What an owner can build an option from: a FLAG option is made by the seed alone. */
export type KeetaChosenSourceKind = Exclude<KeetaOptionSourceKind, "FLAG">;

export const KEETA_CHOSEN_SOURCE_KINDS: readonly KeetaChosenSourceKind[] = ["EXTRA", "TOPPING", "COMPONENT", "MENU_ITEM"];

/** Which Keeta field a related product goes in: a whole product (SPU) or one size of it (SKU). */
export type KeetaRelatedKind = "SPU" | "SKU";

export interface OptionSourceRequest {
    kind: KeetaChosenSourceKind;
    id: number;
}

export interface OptionCreateRequest {
    name: string | null;
    nameAr: string | null;
    keetaPrice: number | null;
    /** Null makes a free option, which needs a name. */
    source: OptionSourceRequest | null;
}

export interface OptionUpdateRequest {
    name: string | null;
    nameAr: string | null;
    keetaPrice: number | null;
}

/** Both members null clears the relation. */
export interface RelatedProductRequest {
    productId: number | null;
    kind: KeetaRelatedKind | null;
}

export interface KeetaOptionTO {
    id: number;
    code: string;
    groupId: number;
    /** Null for a free option. */
    sourceKind: KeetaOptionSourceKind | null;
    sourceId: number | null;
    /** Set only for the seed's synthetic options. */
    flag: string | null;
    /** The overrides as stored. */
    name: string | null;
    nameAr: string | null;
    /** What the next sync sends. */
    displayName: string | null;
    displayNameAr: string | null;
    keetaPrice: number | null;
    sequence: number | null;
    relatedProductId: number | null;
    relatedKind: KeetaRelatedKind | null;
    relatedProductName: string | null;
    nestedGroups: KeetaLinkedGroupTO[];
}

export interface KeetaGroupDetailTO {
    group: KeetaGroupSummaryTO;
    options: KeetaOptionTO[];
}

export interface KeetaUsageRefTO {
    id: number;
    code: string;
    displayName: string | null;
}

/** What would lose a group if it were deleted. */
export interface KeetaGroupUsageTO {
    groupId: number;
    products: KeetaUsageRefTO[];
    options: KeetaUsageRefTO[];
}
