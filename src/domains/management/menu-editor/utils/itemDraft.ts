// The item editor's form: every field as the owner typed it, so nothing is lost while it is invalid, and the
// conversions between that form and the contract's group and save request.
import type { CostPreviewRequest, CostPreviewSizeRequest, ItemGroupSaveRequest, ItemSize, MenuItemGroupTO } from "../types";
import {
    OUR_PRICE_DECIMALS,
    PIZZA_SIZES,
    blankToNull,
    cleanName,
    moneyError,
    nameError,
    parseMoney,
    sizeKey,
    sizesForNewItem,
    sortBySize,
} from "./menuRules";
import type { CategoryRule, MoneyError, NameError, SizeKey } from "./menuRules";
import type { ItemModifiersRequest } from "../modifierGroupTypes";
import { NO_NEW_ITEM_MODIFIERS, sameNewItemModifiers } from "./newItemModifiers";
import type { NewItemModifiers } from "./newItemModifiers";
import { UNCHANGED_PHOTO, photoRequestFields } from "./photoDraft";
import type { PhotoDraft } from "./photoDraft";
import {
    EMPTY_RECIPE,
    keepSizeKeys,
    previewLinesFor,
    recipeErrors,
    recipeFromSizes,
    recipeLinesFor,
    sameRecipe,
} from "./recipeDraft";
import type { RecipeDraft, RecipeRowError } from "./recipeDraft";

export interface SizeDraft {
    key: SizeKey;
    size: ItemSize;
    /** null for a row that does not exist yet: every row of a new item, and a missing S, M or L that a stored pizza gets (D6). */
    menuItemId: number | null;
    price: string;
    keetaPrice: string;
    /** The Keeta price stored now: once there is one it cannot be emptied (the server reads null as "leave it"). */
    storedKeetaPrice: number | null;
}

export interface ItemDraft {
    /** The category's exact string: a built-in, a custom one, or a legacy one missing from the API's list. */
    category: string;
    name: string;
    nameAr: string;
    description: string;
    descriptionAr: string;
    bestSeller: boolean;
    isNew: boolean;
    /** False leaves the item out of the Keeta menu at the next push. */
    onKeeta: boolean;
    photo: PhotoDraft;
    sizes: SizeDraft[];
    recipe: RecipeDraft;
    visibleBranchIds: string[];
    /** A new item only; a saved one edits its groups on their own sheet. */
    modifiers: NewItemModifiers;
}

/** Thrown when a request is built from a draft that has not passed its error check: a bug in the caller, never the owner's mistake. */
export class ItemDraftInvalidError extends Error {
    constructor(field: string) {
        super(`The ${field} is not a valid figure: check the draft for errors before building the request`);
        this.name = "ItemDraftInvalidError";
    }
}

function figureText(value: number | null): string {
    return value === null ? "" : String(value);
}

function emptySizeDraft(size: ItemSize): SizeDraft {
    return { key: sizeKey(size), size, menuItemId: null, price: "", keetaPrice: "", storedKeetaPrice: null };
}

/** `rule` is the rule of `category`. */
export function emptyItemDraft(category: string, rule: CategoryRule): ItemDraft {
    return {
        category,
        name: "",
        nameAr: "",
        description: "",
        descriptionAr: "",
        bestSeller: false,
        isNew: false,
        onKeeta: true,
        photo: UNCHANGED_PHOTO,
        sizes: sizesForNewItem(rule).map(emptySizeDraft),
        recipe: EMPTY_RECIPE,
        visibleBranchIds: [],
        modifiers: NO_NEW_ITEM_MODIFIERS,
    };
}

/** D6: a stored group of an S/M/L category must have S, M and L, so a missing one becomes a new row the save adds. */
function withMissingPizzaSizes(rule: CategoryRule, rows: SizeDraft[]): SizeDraft[] {
    if (rule.sizes !== "SML") return rows;
    const missing = PIZZA_SIZES.filter(size => !rows.some(row => row.size === size)).map(emptySizeDraft);
    return [...rows, ...missing];
}

/** `rule` is the rule of the group's category. */
export function draftFromGroup(group: MenuItemGroupTO, rule: CategoryRule): ItemDraft {
    const stored = group.sizes.map(
        (row): SizeDraft => ({
            key: sizeKey(row.size),
            size: row.size,
            menuItemId: row.menuItemId,
            price: figureText(row.price),
            keetaPrice: figureText(row.keetaPrice),
            storedKeetaPrice: row.keetaPrice,
        })
    );
    return {
        category: group.category,
        name: group.name,
        nameAr: group.nameAr ?? "",
        description: group.description ?? "",
        descriptionAr: group.descriptionAr ?? "",
        bestSeller: group.bestSeller,
        isNew: group.isNew,
        onKeeta: group.onKeeta,
        photo: UNCHANGED_PHOTO,
        sizes: sortBySize(withMissingPizzaSizes(rule, stored)),
        recipe: recipeFromSizes(group.sizes),
        visibleBranchIds: [...group.visibleBranchIds],
        modifiers: NO_NEW_ITEM_MODIFIERS,
    };
}

/**
 * Create only: the size rows are rebuilt for the new category, keeping what was typed into a size the category
 * shares with the old one. The recipe keeps its ingredients but loses the amounts of sizes that are gone.
 */
export function withCategory(draft: ItemDraft, category: string, rule: CategoryRule): ItemDraft {
    const typed = new Map(draft.sizes.map(row => [row.key, row]));
    const sizes = sizesForNewItem(rule).map(size => typed.get(sizeKey(size)) ?? emptySizeDraft(size));
    return { ...draft, category, sizes, recipe: keepSizeKeys(draft.recipe, sizes.map(row => row.key)) };
}

export interface SizeErrors {
    price: MoneyError | null;
    keetaPrice: MoneyError | null;
}

export interface ItemDraftErrors {
    name: NameError | null;
    sizes: Partial<Record<SizeKey, SizeErrors>>;
    /** Only the ingredients with a problem, by id. Always empty for a category without a recipe. */
    recipe: ReadonlyMap<number, RecipeRowError>;
}

const NO_RECIPE_ERRORS: ReadonlyMap<number, RecipeRowError> = new Map();

// An update reads a null Keeta price as "leave it as it is", so a stored price cannot be emptied (it would look
// removed and stay), and a new item or a new size row needs one from the start.
function keetaRequired(row: SizeDraft, creating: boolean): boolean {
    return creating || row.menuItemId === null || row.storedKeetaPrice !== null;
}

/** `rule` is the rule of the draft's category. */
export function itemErrors(draft: ItemDraft, creating: boolean, rule: CategoryRule): ItemDraftErrors {
    const { hasRecipe, keetaDecimals } = rule;
    const sizes: Partial<Record<SizeKey, SizeErrors>> = {};
    for (const row of draft.sizes) {
        sizes[row.key] = {
            price: moneyError(row.price, OUR_PRICE_DECIMALS, true),
            keetaPrice: moneyError(row.keetaPrice, keetaDecimals, keetaRequired(row, creating)),
        };
    }
    // A combo sends no recipe whatever the draft holds, so there is nothing in it to be wrong.
    const recipe = hasRecipe ? recipeErrors(draft.recipe, draft.sizes.map(row => row.key)) : NO_RECIPE_ERRORS;
    return { name: nameError(draft.name), sizes, recipe };
}

export function hasItemErrors(errors: ItemDraftErrors): boolean {
    return (
        errors.name !== null ||
        Object.values(errors.sizes).some(size => size !== undefined && (size.price !== null || size.keetaPrice !== null)) ||
        errors.recipe.size > 0
    );
}

/** A figure the check has passed; an empty or malformed text would have been refused before the request is built. */
function requiredMoney(text: string, field: string): number {
    const value = parseMoney(text);
    if (value === null) throw new ItemDraftInvalidError(field);
    return value;
}

/**
 * Precondition: `itemErrors(draft, creating)` has no error. The recipe is sent per size, and a category without
 * a recipe (the combos) sends none. A new item carries the branches the owner switched on (none by default: it stays hidden),
 * and `modifiers` when it has groups of its own.
 */
export function toSaveRequest(draft: ItemDraft, rule: CategoryRule, modifiers: ItemModifiersRequest | null = null): ItemGroupSaveRequest {
    const { hasRecipe } = rule;
    return {
        category: draft.category,
        name: cleanName(draft.name),
        nameAr: blankToNull(draft.nameAr),
        description: blankToNull(draft.description),
        descriptionAr: blankToNull(draft.descriptionAr),
        bestSeller: draft.bestSeller,
        isNew: draft.isNew,
        ...photoRequestFields(draft.photo),
        sizes: draft.sizes.map(row => ({
            menuItemId: row.menuItemId,
            size: row.size,
            price: requiredMoney(row.price, `${row.key} price`),
            keetaPrice: parseMoney(row.keetaPrice),
            recipe: hasRecipe ? recipeLinesFor(draft.recipe, row.key) : [],
        })),
        // Sorted as strings, so the body never depends on the order the switches were clicked in.
        visibleBranchIds: [...draft.visibleBranchIds].sort(),
        onKeeta: draft.onKeeta,
        ...(modifiers === null ? {} : { modifiers }),
    };
}

/** A price the cost preview can use: a good figure, or none. An unfinished or malformed one is not an error here, only a missing price. */
function previewPrice(text: string, decimals: number): number | null {
    return moneyError(text, decimals, false) === null ? parseMoney(text) : null;
}

/**
 * What the live cost panel asks about: the sizes that have at least one good recipe line, each with the prices
 * typed so far. Null when there is nothing to cost: a category without a recipe, or no good line in any size.
 */
export function toCostPreviewRequest(draft: ItemDraft, rule: CategoryRule): CostPreviewRequest | null {
    const { hasRecipe, keetaDecimals } = rule;
    if (!hasRecipe) return null;
    const sizes: CostPreviewSizeRequest[] = [];
    for (const row of draft.sizes) {
        const lines = previewLinesFor(draft.recipe, row.key);
        if (lines.length === 0) continue;
        sizes.push({
            key: row.key,
            price: previewPrice(row.price, OUR_PRICE_DECIMALS),
            keetaPrice: previewPrice(row.keetaPrice, keetaDecimals),
            lines,
        });
    }
    return sizes.length === 0 ? null : { sizes };
}

/** Past orders, receipts and reports show the item's name, so a changed stored name is worth a warning. Nothing stored (a new item): never. */
export function isRenamed(draft: ItemDraft, group: MenuItemGroupTO | null): boolean {
    return group !== null && cleanName(draft.name) !== group.name;
}

function sameText(first: string, second: string): boolean {
    return first.trim() === second.trim();
}

function samePhoto(first: PhotoDraft, second: PhotoDraft): boolean {
    return first.photoId === second.photoId && first.url === second.url && first.clear === second.clear;
}

function sameSizes(first: readonly SizeDraft[], second: readonly SizeDraft[]): boolean {
    return (
        first.length === second.length &&
        first.every((row, index) => {
            const other = second[index];
            return (
                row.key === other.key &&
                row.menuItemId === other.menuItemId &&
                sameText(row.price, other.price) &&
                sameText(row.keetaPrice, other.keetaPrice)
            );
        })
    );
}

function sameSet(first: readonly string[], second: readonly string[]): boolean {
    const other = new Set(second);
    return new Set(first).size === other.size && first.every(id => other.has(id));
}

/** Whether the form differs from the baseline it was opened (or last saved) on: texts compared trimmed, branches as a set. */
export function isItemDirty(draft: ItemDraft, baseline: ItemDraft): boolean {
    return !(
        draft.category === baseline.category &&
        sameText(draft.name, baseline.name) &&
        sameText(draft.nameAr, baseline.nameAr) &&
        sameText(draft.description, baseline.description) &&
        sameText(draft.descriptionAr, baseline.descriptionAr) &&
        draft.bestSeller === baseline.bestSeller &&
        draft.isNew === baseline.isNew &&
        draft.onKeeta === baseline.onKeeta &&
        samePhoto(draft.photo, baseline.photo) &&
        sameSizes(draft.sizes, baseline.sizes) &&
        sameRecipe(draft.recipe, baseline.recipe) &&
        sameSet(draft.visibleBranchIds, baseline.visibleBranchIds) &&
        sameNewItemModifiers(draft.modifiers, baseline.modifiers)
    );
}
