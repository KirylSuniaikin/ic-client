// Contract types of /api/modifier-groups (MENU_EDITOR_CONTRACT.md, "Modifier groups, steps 1 and 2").
// Refusals reuse MenuAdminApiError and its codes from ./types.
import type { IngredientUnit, ItemSize, MenuSize, WarningTO } from "./types";

export type ModifierKind = "CHOICE" | "PRODUCT_PICK" | "REMOVE" | "SYSTEM";
export type ModifierPricing = "ONE_PRICE" | "PER_SIZE";
export type SystemKey = "DOUGH" | "GARLIC_CRUST";
export type LegacyGroup = "EXTRAS" | "DRIZZLES";
export type SystemFlag = "TRADITIONAL" | "THIN" | "GARLIC_NO" | "GARLIC_YES";

export interface ModifierGroupLocksTO { options: boolean; rule: boolean; pricing: boolean; archive: boolean }

/** ONE_PRICE: exactly one entry, size null. PER_SIZE: exactly S, M and L. */
export interface PriceTO { size: ItemSize; price: number; keetaPrice: number | null; offered: boolean }

export interface OptionRecipeLineTO {
    componentId: number;
    componentName: string;
    unit: IngredientUnit;
    amounts: { size: ItemSize; amount: number }[];
}

export interface OptionBranchTO { branchId: string; branchName: string; available: boolean }

export interface ModifierOptionTO {
    id: number;
    groupId: number;
    name: string;
    nameAr: string | null;
    photo: string | null;
    photoId: number | null;
    isNew: boolean;
    prices: PriceTO[];
    isDefault: boolean;
    position: number;
    archived: boolean;
    recipe: OptionRecipeLineTO[];
    branches: OptionBranchTO[];
    systemFlag: SystemFlag | null;
    legacyExtraGroupId: number | null;
    legacyToppingId: number | null;
}

export interface AttachmentTO {
    target: "CATEGORY" | "ITEM";
    categoryId: number | null;
    itemGroupId: number | null;
    /** The category or item name, for display. */
    name: string;
    /** null = every size; only for a category whose sizes are SML. */
    sizes: MenuSize[] | null;
}

export interface ModifierGroupSummaryTO {
    id: number;
    name: string;
    nameAr: string | null;
    kind: ModifierKind;
    systemKey: SystemKey | null;
    legacy: LegacyGroup | null;
    min: number;
    max: number | null;
    maxPerOption: number;
    pricing: ModifierPricing;
    priority: number;
    soldOnOurs: boolean;
    soldOnKeeta: boolean;
    enabled: boolean;
    archived: boolean;
    freeCount: 0;
    /** Live options; 0 for REMOVE. */
    optionCount: number;
    attachments: AttachmentTO[];
    locked: ModifierGroupLocksTO;
}

export interface ModifierGroupTO extends ModifierGroupSummaryTO {
    options: ModifierOptionTO[];
    warnings: WarningTO[];
}

export interface ModifierPriceRequest { size: ItemSize; price: number; keetaPrice: number | null; offered: boolean }

export interface AttachmentRequest {
    target: "CATEGORY" | "ITEM";
    categoryId: number | null;
    itemGroupId: number | null;
    sizes: MenuSize[] | null;
}

export interface ModifierGroupRequest {
    name: string;
    nameAr: string | null;
    /** Create: "CHOICE" only; update: must equal the stored one. */
    kind: ModifierKind;
    min: number;
    max: number | null;
    maxPerOption: number;
    pricing: ModifierPricing;
    soldOnOurs: boolean;
    soldOnKeeta: boolean;
    enabled: boolean;
    /** A full replace. */
    attachments: AttachmentRequest[];
}

export interface ModifierOptionRequest {
    name: string;
    nameAr: string | null;
    photoId: number | null;
    clearPhoto: boolean;
    isNew: boolean;
    prices: ModifierPriceRequest[];
    isDefault: boolean;
    /** A full replace; [] = no recipe. */
    recipe: { componentId: number; amounts: { size: ItemSize; amount: number }[] }[];
}

/** The answer of any `?dryRun=true` call: nothing was written. */
export interface DryRunTO { warnings: WarningTO[] }

export interface ModifierTargetCategoryTO {
    id: number;
    name: string;
    nameAr: string | null;
    sizes: "SML" | "ONE";
    itemCount: number;
}
export interface ModifierTargetItemTO {
    itemGroupId: number;
    name: string;
    nameAr: string | null;
    category: string;
    sizes: ItemSize[];
    groupCount: number;
    overridden: boolean;
}
export interface ModifierTargetIngredientTO { id: number; name: string; unit: IngredientUnit }
export interface ModifierTargetBranchTO { branchId: string; branchName: string }

/** What a manager may attach to and pick from. */
export interface ModifierTargetsTO {
    categories: ModifierTargetCategoryTO[];
    items: ModifierTargetItemTO[];
    ingredients: ModifierTargetIngredientTO[];
    branches: ModifierTargetBranchTO[];
}

/** `ids` must be exactly the live rows, else 409 STALE_LIST. */
export interface IdOrderRequest { ids: number[] }
export interface TranslateRequest { texts: string[] }
export interface TranslateResponse { translations: string[] }

// ---- Per item ----

export interface ResolvedOptionTO {
    /** Exactly one of optionId / componentId (componentId for REMOVE options). */
    optionId: number | null;
    componentId: number | null;
    name: string;
    nameAr: string | null;
    photo: string | null;
    isNew: boolean;
    /** For this size, after the item override. */
    price: number;
    keetaPrice: number | null;
    isDefault: boolean;
    /** Switched off for this item. */
    hidden: boolean;
    /** At ?branchId; null when no branchId was given. */
    available: boolean | null;
}

export interface ResolvedGroupTO {
    groupId: number;
    name: string;
    nameAr: string | null;
    kind: ModifierKind;
    systemKey: SystemKey | null;
    pricing: ModifierPricing;
    min: number;
    max: number | null;
    maxPerOption: number;
    priority: number;
    soldOnOurs: boolean;
    soldOnKeeta: boolean;
    /** Where the attachment comes from. */
    source: "CATEGORY" | "ITEM";
    overridden: boolean;
    /** The item switched the whole group off. */
    hidden: boolean;
    options: ResolvedOptionTO[];
}

export interface ItemOptionOverrideTO {
    optionId: number;
    hidden: boolean;
    /** null = inherit. */
    isDefault: boolean | null;
    prices: PriceTO[] | null;
}

export interface ItemOverrideTO {
    groupId: number;
    hidden: boolean;
    /** null = inherit. */
    priority: number | null;
    min: number | null;
    max: number | null;
    options: ItemOptionOverrideTO[];
}

export interface ItemModifiersSizeTO {
    menuItemId: number;
    size: ItemSize;
    groups: ResolvedGroupTO[];
}

export interface ItemModifiersTO {
    itemGroupId: number;
    name: string;
    nameAr: string | null;
    category: string;
    sizes: ItemModifiersSizeTO[];
    overrides: ItemOverrideTO[];
    /** Groups attached to this item directly. */
    itemGroupIds: number[];
}

/** A full replace of both. */
export interface ItemModifiersRequest { overrides: ItemOverrideTO[]; itemGroupIds: number[] }
