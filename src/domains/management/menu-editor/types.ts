// The owner's menu editor, field for field as /api/admin/menu answers it (MENU_EDITOR_CONTRACT.md).
// Money is a JSON number; sizes are "S" | "M" | "L", and null is the single size of every non-Pizzas item.
import type { ItemModifiersRequest } from "./modifierGroupTypes";
import type { MeasureUnit } from "../../../shared/utils/unitFormat";
import type { KeetaMenuIssueTO, KeetaSyncLogTO } from "../keeta/types";
import type { CostSource } from "../statistics/types";

export type MenuSize = "S" | "M" | "L";
/** null is the single size of every non-Pizzas item. */
export type ItemSize = MenuSize | null;
/** The contract's "GRAMS" | "PIECES" | "ML": the union inventory and prep-plan already share. */
export type IngredientUnit = MeasureUnit;
export type { CostSource };

export type CategorySizes = "SML" | "ONE";
export interface CategoryTO {
    id: number;
    /** The English name: the exact menu_items.category string, and the value ItemGroupSaveRequest.category takes. */
    category: string;
    nameAr: string | null;
    /** One of the 8 built-ins: reorderable, never renamed or deleted. */
    builtIn: boolean;
    /** The owner's order, ascending; lists come sorted by it. */
    position: number;
    sizes: CategorySizes;
    creatable: boolean;
    hasRecipe: boolean;
    removableShown: boolean;
    /** Live (non-archived) item groups in the category. */
    itemCount: number;
}
export interface CategoryCreateRequest {
    name: string;
    nameAr: string | null;
    sizes: CategorySizes;
    removableShown: boolean;
}
/** A full replace of both names; a null nameAr clears it. */
export interface CategoryRenameRequest {
    name: string;
    nameAr: string | null;
}
/** Every live category, built-in and custom, in the new order. */
export interface CategoryOrderRequest {
    ids: number[];
}

export interface CostWarningTO {
    code: string;
    componentId: number | null;
    message: string;
}
export interface CostSummaryTO {
    totalCost: number;
    price: number | null;
    margin: number | null;
    foodCostPercent: number | null;
    keetaPrice: number | null;
    keetaMargin: number | null;
    keetaFoodCostPercent: number | null;
    complete: boolean;
    warnings: CostWarningTO[];
}
export interface CostLineTO {
    componentId: number;
    componentName: string;
    unit: string | null;
    amount: number;
    unitCost: number;
    costSource: CostSource;
    lineCost: number;
    /** The purchased product the ingredient is held to a target by; null for a batch or an ingredient with no product. */
    targetProductId: number | null;
    /** That product's target on the basis of unitCost; null when it has none. */
    targetUnitCost: number | null;
}

export interface SizeTO {
    menuItemId: number;
    size: ItemSize;
    price: number;
    keetaPrice: number | null;
    cost: CostSummaryTO | null;
}
export interface RecipeLineTO {
    componentId: number;
    componentName: string;
    label: string | null;
    labelAr: string | null;
    unit: IngredientUnit;
    amount: number;
    deletable: boolean;
    showToCustomer: boolean;
    position: number;
}
export interface SizeDetailTO extends SizeTO {
    recipe: RecipeLineTO[];
}
export interface BranchVisibilityTO {
    branchId: string;
    branchName: string;
    active: boolean;
    visible: boolean;
    unavailableSizes: string[];
    hasKeetaShop: boolean;
}
export interface WarningTO {
    code: string;
    message: string;
}

export interface MenuItemGroupSummaryTO {
    groupId: number;
    category: string;
    name: string;
    nameAr: string | null;
    photo: string | null;
    bestSeller: boolean;
    /** Shows the NEW badge on the customer menu. */
    isNew: boolean;
    position: number;
    archived: boolean;
    nameLocked: boolean;
    archivable: boolean;
    /** False: the owner left the item out of the Keeta menu; our own channels still sell it. */
    onKeeta: boolean;
    sizes: SizeTO[];
    visibleBranchIds: string[];
}
export interface MenuItemGroupTO extends MenuItemGroupSummaryTO {
    description: string | null;
    descriptionAr: string | null;
    photoId: number | null;
    sizes: SizeDetailTO[];
    branches: BranchVisibilityTO[];
    warnings: WarningTO[];
}
export interface MenuItemsQuery {
    category?: string;
    includeArchived?: boolean;
}

export interface RecipeLineRequest {
    componentId: number;
    amount: number;
    deletable: boolean;
    showToCustomer: boolean;
}
export interface SizeSaveRequest {
    menuItemId: number | null;
    size: ItemSize;
    price: number;
    keetaPrice: number | null;
    recipe: RecipeLineRequest[];
}
/** Array order of `sizes[].recipe` is the position; the flags are per item. */
export interface ItemGroupSaveRequest {
    category: string;
    name: string;
    nameAr: string | null;
    description: string | null;
    descriptionAr: string | null;
    bestSeller: boolean;
    /** Shows the NEW badge on the customer menu. */
    isNew: boolean;
    photoId: number | null;
    clearPhoto: boolean;
    sizes: SizeSaveRequest[];
    visibleBranchIds: string[];
    /** The web always sends a boolean; the server also accepts null ("unchanged") from older clients. */
    onKeeta: boolean;
    /** Create only: the item's own modifier groups, saved with it. Left out: just what its category gives. */
    modifiers?: ItemModifiersRequest;
}
export interface ItemOrderRequest {
    category: string;
    groupIds: number[];
}

export interface CostPreviewLineRequest {
    componentId: number;
    amount: number;
}
export interface CostPreviewSizeRequest {
    key: string;
    price: number | null;
    keetaPrice: number | null;
    lines: CostPreviewLineRequest[];
}
export interface CostPreviewRequest {
    sizes: CostPreviewSizeRequest[];
}
export interface CostPreviewSizeTO {
    key: string;
    lines: CostLineTO[];
    summary: CostSummaryTO;
}
export interface CostPreviewResponse {
    sizes: CostPreviewSizeTO[];
}

export interface IngredientTO {
    id: number;
    name: string;
    unit: IngredientUnit;
    label: string | null;
    labelAr: string | null;
    defaultDeletable: boolean;
    defaultShowToCustomer: boolean;
    productId: number | null;
    productName: string | null;
    productPrice: number | null;
    productUnit: string | null;
    manualCost: number | null;
    batch: boolean;
    unitCost: number;
    /** A plain string in the contract, not the CostSource union: labels fall back to the raw value. */
    costSource: string;
    usedByLines: number;
    warnings: WarningTO[];
}
export interface IngredientRequest {
    name: string;
    unit: IngredientUnit;
    label: string | null;
    labelAr: string | null;
    defaultDeletable: boolean;
    defaultShowToCustomer: boolean;
    productId: number | null;
    manualCost: number | null;
}

export interface ExtraSizeTO {
    extraId: number;
    size: MenuSize;
    price: number;
    keetaPrice: number | null;
    available: boolean;
}
export interface ExtraGroupTO {
    groupId: number;
    name: string;
    nameAr: string | null;
    photo: string | null;
    photoId: number | null;
    position: number;
    archived: boolean;
    sizes: ExtraSizeTO[];
}
export interface ExtraSizeRequest {
    extraId: number | null;
    size: MenuSize;
    price: number;
    keetaPrice: number | null;
    available: boolean;
}
export interface ExtraGroupRequest {
    name: string;
    nameAr: string | null;
    photoId: number | null;
    clearPhoto: boolean;
    sizes: ExtraSizeRequest[];
}
export interface ToppingTO {
    id: number;
    name: string;
    nameAr: string | null;
    photo: string | null;
    photoId: number | null;
    price: number;
    keetaPrice: number | null;
    available: boolean;
    position: number;
    archived: boolean;
}
export interface ToppingRequest {
    name: string;
    nameAr: string | null;
    price: number;
    keetaPrice: number | null;
    available: boolean;
    photoId: number | null;
    clearPhoto: boolean;
}

export interface MenuPhotoTO {
    id: number;
    url: string;
    contentType: string;
    sizeBytes: number;
    width: number | null;
    height: number | null;
    warnings: string[];
    /** This upload's background was cut away. Absent from a backend that does not do that yet. */
    backgroundRemoved?: boolean;
}

/** One Keeta store as GET /api/admin/menu/aggregators lists it. */
export interface AggregatorShopTO {
    shopId: number;
    shopName: string | null;
    branchId: string | null;
    branchName: string | null;
    /** The newest sync of this store, with Keeta's result; null when none was ever sent. */
    lastSync: KeetaSyncLogTO | null;
    /** null: the backend cannot tell (it may not work it out at all). */
    upToDate: boolean | null;
}

export interface AggregatorsTO {
    /** false: Keeta is switched off. A dry run still works; a push answers DISABLED. */
    keetaEnabled: boolean;
    shops: AggregatorShopTO[];
}

export interface KeetaLiveMenuCountsTO {
    keetaCategories: number;
    keetaProducts: number;
    keetaProductsSoldOut: number;
    ourCategories: number;
    ourProducts: number;
    ourProductsSoldOut: number;
}
export interface KeetaLiveCategoryTO {
    openItemCode: string | null;
    name: string | null;
}
export interface KeetaLiveSkuTO {
    openItemCode: string | null;
    spec: string | null;
    price: number | null;
}
export interface KeetaLiveProductTO {
    openItemCode: string | null;
    name: string | null;
    categoryCodes: string[];
    onSale: boolean;
    skus: KeetaLiveSkuTO[];
}
export interface KeetaLiveDiffEntryTO {
    openItemCode: string | null;
    name: string | null;
}
export interface KeetaLivePriceDiffTO {
    spuOpenItemCode: string;
    skuOpenItemCode: string | null;
    name: string | null;
    spec: string | null;
    keetaPrice: number | null;
    ourPrice: number | null;
}
export interface KeetaLiveNameDiffTO {
    openItemCode: string;
    keetaName: string | null;
    ourName: string | null;
}
export interface KeetaLiveStatusDiffTO {
    openItemCode: string;
    name: string | null;
    keetaOnSale: boolean;
    ourOnSale: boolean;
}
export interface KeetaLiveMenuDiffTO {
    onlyOnKeeta: KeetaLiveDiffEntryTO[];
    onlyOurs: KeetaLiveDiffEntryTO[];
    priceDifferences: KeetaLivePriceDiffTO[];
    nameDifferences: KeetaLiveNameDiffTO[];
    statusDifferences: KeetaLiveStatusDiffTO[];
    categoriesOnlyOnKeeta: KeetaLiveDiffEntryTO[];
    categoriesOnlyOurs: KeetaLiveDiffEntryTO[];
}
/** GET /api/admin/menu/aggregators/keeta/live-menu. outcome: "FETCHED" or one of the sync refusals' names. */
export interface KeetaLiveMenuTO {
    outcome: string;
    shopId: number;
    branchId: string | null;
    errors: KeetaMenuIssueTO[];
    fetchedAt: string | null;
    counts: KeetaLiveMenuCountsTO | null;
    categories: KeetaLiveCategoryTO[];
    products: KeetaLiveProductTO[];
    diff: KeetaLiveMenuDiffTO | null;
}

export const MENU_ADMIN_ERROR_CODES = [
    "NAME_TAKEN",
    "NAME_LOCKED",
    "NOT_ARCHIVABLE",
    "ARCHIVED",
    "IN_USE",
    "STALE_LIST",
    "PHOTO_HOSTING_OFF",
    "INVALID",
    "BUILT_IN",
    "TRANSLATE_FAILED",
] as const;
export type MenuAdminErrorCode = (typeof MENU_ADMIN_ERROR_CODES)[number];

/** A refused /api/admin/menu request: the status, the contract's `code` (null when the body had none) and the server's words. */
export class MenuAdminApiError extends Error {
    readonly status: number;
    readonly code: string | null;

    constructor(status: number, code: string | null, message: string) {
        super(message);
        this.name = "MenuAdminApiError";
        this.status = status;
        this.code = code;
    }
}

/** True only for a refusal of the editor's API that carries this code. */
export function hasErrorCode(error: unknown, code: MenuAdminErrorCode): boolean {
    return error instanceof MenuAdminApiError && error.code === code;
}

// ---- Recipe editor (/api/recipes/**): MANAGER and up ----
export interface RecipeItemSummaryTO {
    groupId: number;
    category: string;
    name: string;
    nameAr: string | null;
    hasRecipe: boolean;
    sizes: ItemSize[];
    lineCount: number;
}
export interface RecipeItemSizeTO {
    menuItemId: number;
    size: ItemSize;
    price: number;
    keetaPrice: number | null;
    recipe: RecipeLineTO[];
}
export interface RecipeItemTO {
    groupId: number;
    category: string;
    name: string;
    nameAr: string | null;
    photo: string | null;
    hasRecipe: boolean;
    removableShown: boolean;
    sizes: RecipeItemSizeTO[];
}
/**
 * Names every live size once; `recipe: []` removes all of a size's lines. An item without a recipe sends no sizes.
 * `photoId: null` with `clearPhoto: false` keeps the photo.
 */
export interface RecipeItemSaveRequest {
    sizes: { menuItemId: number; recipe: RecipeLineRequest[] }[];
    photoId: number | null;
    clearPhoto: boolean;
}

export interface PrepSummaryTO {
    id: number;
    name: string;
    unit: IngredientUnit;
    batchYield: number | null;
    lineCount: number;
    unitCost: number;
    /** A plain string, like IngredientTO.costSource. */
    costSource: string;
}
/** Exactly one of `productId` and `componentId` is set. `amount` is in the ingredient's own unit. */
export interface PrepLineTO {
    productId: number | null;
    componentId: number | null;
    name: string;
    unit: IngredientUnit | null;
    amount: number;
    lineCost: number;
}
export interface PrepTO extends PrepSummaryTO {
    lines: PrepLineTO[];
    batchCost: number;
    warnings: WarningTO[];
}
export interface PrepLineRequest {
    productId: number | null;
    componentId: number | null;
    amount: number;
}
/** `batchYield` is in the prep's unit, which cannot change after creation. */
export interface PrepSaveRequest {
    name: string;
    unit: IngredientUnit;
    batchYield: number;
    lines: PrepLineRequest[];
}

// ---- Editor UI state, not part of the contract ----
export type LoadStatus = "idle" | "loading" | "ready" | "error";
