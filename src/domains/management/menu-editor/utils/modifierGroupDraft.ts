// The Group sheet's form: every field as the owner typed it, so nothing is lost while it is invalid.
// Mapping and rules follow MENU_EDITOR_CONTRACT.md, "Modifier groups, steps 1 and 2" ("Shape", "Web (step 2)").
import type {
    AttachmentRequest,
    AttachmentTO,
    ModifierGroupRequest,
    ModifierGroupSummaryTO,
    ModifierKind,
    ModifierPricing,
    ModifierTargetCategoryTO,
    ModifierTargetItemTO,
    ModifierTargetsTO,
} from "../modifierGroupTypes";
import type { MenuSize } from "../types";
import { PIZZA_SIZES, blankToNull, cleanName, nameError } from "./menuRules";
import type { MenuCategory, NameError } from "./menuRules";

/** The server refuses a group on a combo for now (422), so the picker never offers the category or its items. */
const COMBO_CATEGORY = "Combo Deals" satisfies MenuCategory;

/** Whether a category name is the built-in Combo Deals, which takes no modifier group. */
export function isComboCategory(name: string): boolean {
    return name === COMBO_CATEGORY;
}

/** What a confirm sheet on a group asks about. */
export type GroupAction = "archive" | "restore";

/** Thrown when a request is built from a draft that has not passed its error check: a bug in the caller, never the owner's mistake. */
export class GroupDraftInvalidError extends Error {
    constructor(field: string) {
        super(`The ${field} is not a valid figure: check the draft for errors before building the request`);
        this.name = "GroupDraftInvalidError";
    }
}

export interface AttachmentDraft {
    target: "CATEGORY" | "ITEM";
    categoryId: number | null;
    itemGroupId: number | null;
    /** Display only: from the targets or the stored attachment. */
    name: string;
    /** From the targets; null for an item. */
    categorySizes: "SML" | "ONE" | null;
    /** A category with SML: the picked sizes (all three = every size). Anything else: []. */
    sizes: MenuSize[];
}

export interface GroupDraft {
    name: string;
    nameAr: string;
    /** false: min 0. */
    required: boolean;
    /** Typed text; read only when `required`. */
    min: string;
    /** Typed text; ignored when `unlimited`. */
    max: string;
    unlimited: boolean;
    /** false: maxPerOption 1. */
    repeatable: boolean;
    /** Typed text; read only when `repeatable`. */
    maxPerOption: string;
    /** Editable on create only: the contract fixes pricing after create. */
    pricing: ModifierPricing;
    soldOnOurs: boolean;
    soldOnKeeta: boolean;
    enabled: boolean;
    attachments: AttachmentDraft[];
}

/** A new group: optional, unlimited, not repeatable, one price, on every channel, on, attached to nothing. */
export function emptyGroupDraft(): GroupDraft {
    return {
        name: "",
        nameAr: "",
        required: false,
        min: "1",
        max: "",
        unlimited: true,
        repeatable: false,
        maxPerOption: "2",
        pricing: "ONE_PRICE",
        soldOnOurs: true,
        soldOnKeeta: true,
        enabled: true,
        attachments: [],
    };
}

function sizedCategory(categories: readonly ModifierTargetCategoryTO[], attachment: AttachmentTO): "SML" | "ONE" | null {
    if (attachment.target !== "CATEGORY") return null;
    const known = categories.find(category => category.id === attachment.categoryId);
    if (known !== undefined) return known.sizes;
    // Without the targets, a size list is only ever stored on a category with sizes; null alone says nothing.
    return attachment.sizes !== null ? "SML" : null;
}

function draftFromAttachment(attachment: AttachmentTO, categories: readonly ModifierTargetCategoryTO[]): AttachmentDraft {
    const categorySizes = sizedCategory(categories, attachment);
    return {
        target: attachment.target,
        categoryId: attachment.categoryId,
        itemGroupId: attachment.itemGroupId,
        name: attachment.name,
        categorySizes,
        sizes: categorySizes === "SML" ? [...(attachment.sizes ?? PIZZA_SIZES)] : [],
    };
}

/** `categories` (from GET /targets) tells a category with sizes from one without; leave it out while they are not read. */
export function draftFromGroup(group: ModifierGroupSummaryTO, categories: readonly ModifierTargetCategoryTO[] = []): GroupDraft {
    const empty = emptyGroupDraft();
    return {
        name: group.name,
        nameAr: group.nameAr ?? "",
        required: group.min >= 1,
        min: group.min >= 1 ? String(group.min) : empty.min,
        max: group.max === null ? "" : String(group.max),
        unlimited: group.max === null,
        repeatable: group.maxPerOption > 1,
        maxPerOption: group.maxPerOption > 1 ? String(group.maxPerOption) : empty.maxPerOption,
        pricing: group.pricing,
        soldOnOurs: group.soldOnOurs,
        soldOnKeeta: group.soldOnKeeta,
        enabled: group.enabled,
        attachments: group.attachments.map(attachment => draftFromAttachment(attachment, categories)),
    };
}

export function attachmentFromCategory(category: ModifierTargetCategoryTO): AttachmentDraft {
    return {
        target: "CATEGORY",
        categoryId: category.id,
        itemGroupId: null,
        name: category.name,
        categorySizes: category.sizes,
        // All three sizes on by default.
        sizes: category.sizes === "SML" ? [...PIZZA_SIZES] : [],
    };
}

export function attachmentFromItem(item: ModifierTargetItemTO): AttachmentDraft {
    return { target: "ITEM", categoryId: null, itemGroupId: item.itemGroupId, name: item.name, categorySizes: null, sizes: [] };
}

/** The categories the picker offers: not Combo Deals, and none already attached. */
export function offerableCategories(targets: ModifierTargetsTO, attachments: readonly AttachmentDraft[]): ModifierTargetCategoryTO[] {
    const attached = new Set(attachments.filter(row => row.target === "CATEGORY").map(row => row.categoryId));
    return targets.categories.filter(category => category.name !== COMBO_CATEGORY && !attached.has(category.id));
}

/** The items the picker offers: not those of Combo Deals, and none already attached. */
export function offerableItems(targets: ModifierTargetsTO, attachments: readonly AttachmentDraft[]): ModifierTargetItemTO[] {
    const attached = new Set(attachments.filter(row => row.target === "ITEM").map(row => row.itemGroupId));
    return targets.items.filter(item => item.category !== COMBO_CATEGORY && !attached.has(item.itemGroupId));
}

export type GroupFigureError = "minNeeded" | "maxBelowMin" | "maxBelowOne" | "perOptionBelowOne" | "perOptionAboveMax";

/** Each is the suffix of a `modifierGroups.validation.*` key. */
export interface GroupDraftErrors {
    name: NameError | null;
    min: Extract<GroupFigureError, "minNeeded"> | null;
    max: Extract<GroupFigureError, "maxBelowOne" | "maxBelowMin"> | null;
    maxPerOption: Extract<GroupFigureError, "perOptionBelowOne" | "perOptionAboveMax"> | null;
    /** A category with sizes has none of S, M, L picked. */
    sizeNeeded: boolean;
}

/** A whole number from typed text, or null for anything else (empty, a decimal, a sign, letters). */
function wholeNumber(text: string): number | null {
    const trimmed = text.trim();
    return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

function minError(draft: GroupDraft): GroupDraftErrors["min"] {
    if (!draft.required) return null;
    const min = wholeNumber(draft.min);
    return min === null || min < 1 ? "minNeeded" : null;
}

function maxError(draft: GroupDraft): GroupDraftErrors["max"] {
    if (draft.unlimited) return null;
    const max = wholeNumber(draft.max);
    if (max === null || max < 1) return "maxBelowOne";
    const min = draft.required ? wholeNumber(draft.min) : 0;
    return min !== null && max < min ? "maxBelowMin" : null;
}

function perOptionError(draft: GroupDraft): GroupDraftErrors["maxPerOption"] {
    if (!draft.repeatable) return null;
    const perOption = wholeNumber(draft.maxPerOption);
    if (perOption === null || perOption < 1) return "perOptionBelowOne";
    const max = draft.unlimited ? null : wholeNumber(draft.max);
    return max !== null && perOption > max ? "perOptionAboveMax" : null;
}

export function groupErrors(draft: GroupDraft): GroupDraftErrors {
    return {
        name: nameError(draft.name),
        min: minError(draft),
        max: maxError(draft),
        maxPerOption: perOptionError(draft),
        sizeNeeded: draft.attachments.some(row => row.categorySizes === "SML" && row.sizes.length === 0),
    };
}

export function hasGroupErrors(errors: GroupDraftErrors): boolean {
    return errors.name !== null || errors.min !== null || errors.max !== null || errors.maxPerOption !== null || errors.sizeNeeded;
}

function requiredWhole(text: string, field: string): number {
    const value = wholeNumber(text);
    if (value === null) throw new GroupDraftInvalidError(field);
    return value;
}

export function toAttachmentRequest(row: AttachmentDraft): AttachmentRequest {
    const everySize = PIZZA_SIZES.every(size => row.sizes.includes(size));
    return {
        target: row.target,
        categoryId: row.categoryId,
        itemGroupId: row.itemGroupId,
        // null = every size; only a category with sizes can be narrowed. The order is always S, M, L.
        sizes: row.categorySizes === "SML" && !everySize ? PIZZA_SIZES.filter(size => row.sizes.includes(size)) : null,
    };
}

/**
 * Precondition: `groupErrors(draft)` has no error. `kind` is "CHOICE" for a new group and the stored kind on an update,
 * so a locked group (rule, options) is sent back as it is.
 */
export function toGroupRequest(draft: GroupDraft, kind: ModifierKind): ModifierGroupRequest {
    return {
        name: cleanName(draft.name),
        nameAr: blankToNull(draft.nameAr),
        kind,
        min: draft.required ? requiredWhole(draft.min, "minimum") : 0,
        max: draft.unlimited ? null : requiredWhole(draft.max, "maximum"),
        maxPerOption: draft.repeatable ? requiredWhole(draft.maxPerOption, "limit per option") : 1,
        pricing: draft.pricing,
        soldOnOurs: draft.soldOnOurs,
        soldOnKeeta: draft.soldOnKeeta,
        enabled: draft.enabled,
        attachments: draft.attachments.map(toAttachmentRequest),
    };
}

/**
 * What the draft would store, as one comparable text: two drafts with the same key save the same thing. Works on an
 * invalid draft too, and ignores figures that are switched off (a maximum under "No limit").
 */
export function groupDraftKey(draft: GroupDraft): string {
    return JSON.stringify([
        cleanName(draft.name),
        blankToNull(draft.nameAr),
        draft.required ? draft.min.trim() : null,
        draft.unlimited ? null : draft.max.trim(),
        draft.repeatable ? draft.maxPerOption.trim() : null,
        draft.pricing,
        draft.soldOnOurs,
        draft.soldOnKeeta,
        draft.enabled,
        draft.attachments.map(toAttachmentRequest),
    ]);
}
