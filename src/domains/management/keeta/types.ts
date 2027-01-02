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
    /** Display name of what the finding is about (menu item, choice group or option); null for a whole-menu finding. */
    itemName: string | null;
    /** MenuItemGroupTO.groupId of the menu item it is about; null when it is not about a menu item. */
    menuItemGroupId: number | null;
}

export type KeetaPhotoOutcome = "UPLOADED" | "UNCHANGED" | "FAILED";

export interface KeetaPhotoResultTO {
    productId: number;
    openItemCode: string;
    itemName: string | null;
    menuItemGroupId: number | null;
    outcome: KeetaPhotoOutcome;
    reasonCode: string | null;
    reason: string | null;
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
    /** What went wrong preparing product photos before a push, one entry per product. Always present; [] for dry runs and refusals. Separate from `warnings` (the menu build's findings). */
    photoWarnings: KeetaMenuIssueTO[];
    /** One entry per product the push's photo prep considered; always present, [] for dry runs and refusals. */
    photoResults: KeetaPhotoResultTO[];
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

// ---- Catalog modifiers (/api/keeta/admin/menu/catalog) ----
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
    /** Keeta's allergen names, as the backend's List<String>. */
    allergens: string[];
    /** The menu item the product stands for; null for a Keeta-only product. */
    source: KeetaProductSourceTO | null;
    pictureOverrideUrl: string | null;
    pictureRemoved: boolean;
    groups: KeetaLinkedGroupTO[];
    /** The stored size-name override; null inherits the size word. */
    spec: string | null;
    specAr: string | null;
    /** What Keeta is sent as the size name; null = none is sent. */
    displaySpec: string | null;
    /** Sent only alongside an English size name. */
    displaySpecAr: string | null;
}

/** PUT /products/{id}: a full replace, so a member left null clears it. `categoryId` and `enabled` are required. */
export interface ProductUpdateRequest {
    categoryId: number;
    name: string | null;
    nameAr: string | null;
    description: string | null;
    descriptionAr: string | null;
    keetaPrice: number | null;
    isSpecialty: boolean | null;
    availableTime: KeetaAvailableTimeTO | null;
    allergens: string[];
    enabled: boolean;
    spec: string | null;
    specAr: string | null;
}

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

/** The seed's synthetic options, which have no row in our own menu to come from. */
export type KeetaOptionFlag = "THIN" | "TRADITIONAL" | "GARLIC_YES" | "GARLIC_NO" | "GARLIC_CRUST" | "CHERRY";

/** Which Keeta field a related product goes in: a whole product (SPU) or one size of it (SKU). */
export type KeetaRelatedKind = "SPU" | "SKU";

export interface OptionSourceRequest {
    /** A FLAG option is made by the seed alone. */
    kind: Exclude<KeetaOptionSourceKind, "FLAG">;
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
    flag: KeetaOptionFlag | null;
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

/**
 * PUT /groups/{id}/products body: the COMPLETE set of products that must offer the group afterwards (order
 * irrelevant, no duplicates). Products left out are unlinked; a newly listed one gets the group last in its order.
 */
export interface GroupProductsRequest {
    productIds: number[];
}

/** PUT /menu-items/{groupId}/available-time body. null or {code:0} = all day. */
export interface ItemAvailableTimeRequest {
    availableTime: KeetaAvailableTimeTO | null;
}

/** GET and PUT answer. productIds [] = no Keeta product yet. availableTime = the first product's; null = all day. */
export interface KeetaItemAvailableTimeTO {
    groupId: number;
    productIds: number[];
    availableTime: KeetaAvailableTimeTO | null;
    mixed: boolean;
}

// ---- Sell on Keeta switches (GET /statuses, PUT /products/{id}/status, PUT /options/{id}/status) ----

export type KeetaSellStatus = "ON_SALE" | "SOLD_OUT" | "NOT_ON_KEETA";
export type KeetaSoldOutReason = "NOT_AVAILABLE_AT_BRANCH" | "SWITCHED_OFF" | "REQUIRED_GROUP";

export interface KeetaBranchRefTO {
    branchId: string;
    branchName: string | null;
}

export interface KeetaProductStatusTO {
    productId: number;
    code: string;
    /** The owner's "sell on Keeta" setting; the pill shows keetaStatus, the effective result. */
    enabled: boolean;
    keetaStatus: KeetaSellStatus;
    soldOutReason: KeetaSoldOutReason | null;
    unavailableAt: KeetaBranchRefTO[];
}

export interface KeetaOptionStatusTO {
    optionId: number;
    code: string;
    groupId: number;
    enabled: boolean;
    keetaStatus: KeetaSellStatus;
    soldOutReason: KeetaSoldOutReason | null;
    unavailableAt: KeetaBranchRefTO[];
}

export interface KeetaCatalogStatusesTO {
    products: KeetaProductStatusTO[];
    options: KeetaOptionStatusTO[];
}

export interface KeetaStatusRequest {
    enabled: boolean;
}

export type KeetaToggleOutcome = "PUSHED" | "PARTIAL" | "SAVED_NOT_PUSHED" | "BUSY" | "NOT_CONNECTED" | "FAILED";
export type KeetaShopPushOutcome =
    | "PUSHED"
    | "ALREADY_ON_KEETA"
    | "NOT_SENT_YET"
    | "SKIPPED"
    | "BUSY"
    | "NOT_CONNECTED"
    | "REFUSED"
    | "UNREACHABLE";

export interface KeetaShopPushTO {
    shopId: number;
    shopName: string | null;
    branchId: string | null;
    outcome: KeetaShopPushOutcome;
    keetaCode: number | null;
    keetaMessage: string | null;
}

/** The last option on sale of a required group went off, so these products are sold out on Keeta. */
export interface KeetaRequiredGroupEffectTO {
    groupId: number;
    groupCode: string;
    groupName: string;
    products: KeetaUsageRefTO[];
}

export interface KeetaStatusChangeTO {
    outcome: KeetaToggleOutcome;
    enabled: boolean;
    message: string;
    product: KeetaProductStatusTO | null;
    option: KeetaOptionStatusTO | null;
    shops: KeetaShopPushTO[];
    requiredGroup: KeetaRequiredGroupEffectTO | null;
}

/** Mirrors KeetaAdminTOs.RefreshTO: the server omits the fields that do not belong to the outcome. */
export type KeetaRefreshOutcome = "REFRESHED" | "RATE_LIMITED" | "LOCKED_BY_OTHER" | "NO_ACTIVE_TOKEN" | "DISABLED" | "FAILED";

export interface KeetaRefreshTO {
    outcome: KeetaRefreshOutcome;
    expiresAt?: string;
    retryAfterSeconds?: number;
    lastRefreshError?: string | null;
}
