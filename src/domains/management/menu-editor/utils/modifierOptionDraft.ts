// The Option sheet's form: every field as the owner typed it, so nothing is lost while it is invalid.
// Mapping and rules follow MENU_EDITOR_CONTRACT.md, "Modifier groups, steps 1 and 2" ("Prices", "Defaults", "Locks").
import type {
    ModifierGroupLocksTO,
    ModifierKind,
    ModifierOptionRequest,
    ModifierOptionTO,
    ModifierPricing,
} from "../modifierGroupTypes";
import type { IngredientUnit, ItemSize } from "../types";
import {
    OPTION_KEETA_DECIMALS,
    OUR_PRICE_DECIMALS,
    PIZZA_SIZES,
    RECIPE_AMOUNT_DECIMALS,
    blankToNull,
    cleanName,
    moneyError,
    nameError,
    parseDecimalText,
    parseMoney,
    sortBySize,
} from "./menuRules";
import type { DecimalProblem, MoneyError, NameError } from "./menuRules";
import { UNCHANGED_PHOTO, photoRequestFields } from "./photoDraft";
import type { PhotoDraft } from "./photoDraft";

/** What a confirm sheet on an option asks about. */
export type OptionAction = "archive" | "restore";

/** Thrown when a request is built from a draft that has not passed its error check: a bug in the caller, never the owner's mistake. */
export class OptionDraftInvalidError extends Error {
    constructor(field: string) {
        super(`The ${field} is not a valid figure: check the draft for errors before building the request`);
        this.name = "OptionDraftInvalidError";
    }
}

export interface OptionPriceDraft {
    /** null for ONE_PRICE. */
    size: ItemSize;
    /** As typed. */
    price: string;
    keetaPrice: string;
    /** The Keeta price stored now: once there is one it cannot be emptied (the server reads null as "leave it"). */
    storedKeetaPrice: number | null;
    offered: boolean;
}

/** The request is a full replace, so a line the owner did not touch goes back as stored. */
export interface OptionRecipeLineDraft {
    componentId: number;
    componentName: string;
    unit: IngredientUnit;
    amounts: { size: ItemSize; amount: string }[];
}

export interface OptionDraft {
    name: string;
    nameAr: string;
    photo: PhotoDraft;
    isNew: boolean;
    isDefault: boolean;
    prices: OptionPriceDraft[];
    recipe: OptionRecipeLineDraft[];
}

/** What the validators need from the open group. */
export interface OptionGroupContext {
    pricing: ModifierPricing;
    max: number | null;
    /** The other live options that are already a default. */
    otherDefaults: number;
    locked: ModifierGroupLocksTO;
    kind: ModifierKind;
}

/** Every field but the names is read-only on an option of a locked group (SYSTEM). */
export function isOptionLocked(context: OptionGroupContext): boolean {
    return context.locked.options || context.kind === "SYSTEM";
}

function emptyPrice(size: ItemSize): OptionPriceDraft {
    // A new option starts on at every branch, so every size starts offered.
    return { size, price: "", keetaPrice: "", storedKeetaPrice: null, offered: true };
}

export function emptyOptionDraft(pricing: ModifierPricing): OptionDraft {
    return {
        name: "",
        nameAr: "",
        photo: UNCHANGED_PHOTO,
        isNew: false,
        isDefault: false,
        prices: pricing === "ONE_PRICE" ? [emptyPrice(null)] : PIZZA_SIZES.map(emptyPrice),
        recipe: [],
    };
}

function figureText(value: number | null): string {
    return value === null ? "" : String(value);
}

export function draftFromOption(option: ModifierOptionTO): OptionDraft {
    return {
        name: option.name,
        nameAr: option.nameAr ?? "",
        photo: UNCHANGED_PHOTO,
        isNew: option.isNew,
        isDefault: option.isDefault,
        prices: sortBySize(option.prices).map(price => ({
            size: price.size,
            price: figureText(price.price),
            keetaPrice: figureText(price.keetaPrice),
            storedKeetaPrice: price.keetaPrice,
            offered: price.offered,
        })),
        recipe: option.recipe.map(line => ({
            componentId: line.componentId,
            componentName: line.componentName,
            unit: line.unit,
            amounts: line.amounts.map(amount => ({ size: amount.size, amount: String(amount.amount) })),
        })),
    };
}

export interface OptionPriceErrors {
    price: MoneyError | null;
    keetaPrice: MoneyError | null;
}

/** "required": a size has no amount yet (waits for the first Save). */
export type RecipeAmountError = "required" | "notPositive" | DecimalProblem;

export interface RecipeLineErrors {
    /** The ingredient is already on an earlier line. */
    duplicate: boolean;
    /** One per size of the group's pricing mode, in `recipeSizes` order. */
    amounts: (RecipeAmountError | null)[];
}

export interface OptionDraftErrors {
    name: NameError | null;
    /** In the order of `draft.prices`. */
    prices: OptionPriceErrors[];
    /** No size is offered. */
    sizeNeeded: boolean;
    /** The group's `max` would be passed by the defaults. */
    defaultsAboveMax: boolean;
    /** In the order of `draft.recipe`. */
    recipe: RecipeLineErrors[];
}

/** The sizes a recipe line has an amount for: one for ONE_PRICE, S, M and L otherwise. */
export function recipeSizes(pricing: ModifierPricing): ItemSize[] {
    return pricing === "ONE_PRICE" ? [null] : [...PIZZA_SIZES];
}

/** A new line for an ingredient, with an empty amount for every size. */
export function newRecipeLine(ingredient: { id: number; name: string; unit: IngredientUnit }, pricing: ModifierPricing): OptionRecipeLineDraft {
    return {
        componentId: ingredient.id,
        componentName: ingredient.name,
        unit: ingredient.unit,
        amounts: recipeSizes(pricing).map(size => ({ size, amount: "" })),
    };
}

function amountError(text: string): RecipeAmountError | null {
    const parsed = parseDecimalText(text, RECIPE_AMOUNT_DECIMALS);
    if (parsed.kind === "empty") return "required";
    if (parsed.kind === "invalid") return parsed.problem;
    return parsed.value > 0 ? null : "notPositive";
}

function recipeErrors(recipe: readonly OptionRecipeLineDraft[], pricing: ModifierPricing): RecipeLineErrors[] {
    const sizes = recipeSizes(pricing);
    return recipe.map((line, index) => ({
        duplicate: recipe.findIndex(other => other.componentId === line.componentId) !== index,
        amounts: sizes.map(size => amountError(line.amounts.find(amount => amount.size === size)?.amount ?? "")),
    }));
}

export function optionErrors(draft: OptionDraft, context: OptionGroupContext): OptionDraftErrors {
    return {
        name: nameError(draft.name),
        prices: draft.prices.map(row => ({
            price: moneyError(row.price, OUR_PRICE_DECIMALS, true),
            // A new option may go without; once stored it cannot be emptied.
            keetaPrice: moneyError(row.keetaPrice, OPTION_KEETA_DECIMALS, row.storedKeetaPrice !== null),
        })),
        sizeNeeded: !draft.prices.some(row => row.offered),
        defaultsAboveMax: !isOptionLocked(context) && draft.isDefault && context.max !== null && context.otherDefaults + 1 > context.max,
        recipe: recipeErrors(draft.recipe, context.pricing),
    };
}

export function hasOptionErrors(errors: OptionDraftErrors): boolean {
    return (
        errors.name !== null ||
        errors.sizeNeeded ||
        errors.defaultsAboveMax ||
        errors.prices.some(row => row.price !== null || row.keetaPrice !== null) ||
        errors.recipe.some(line => line.duplicate || line.amounts.some(error => error !== null))
    );
}

function requiredFigure(text: string, field: string): number {
    const value = parseMoney(text);
    if (value === null) throw new OptionDraftInvalidError(field);
    return value;
}

/** Precondition: `optionErrors(draft, context)` has no error. An untouched recipe goes back as stored. */
export function toOptionRequest(draft: OptionDraft): ModifierOptionRequest {
    return {
        name: cleanName(draft.name),
        nameAr: blankToNull(draft.nameAr),
        ...photoRequestFields(draft.photo),
        isNew: draft.isNew,
        isDefault: draft.isDefault,
        prices: draft.prices.map(row => ({
            size: row.size,
            price: requiredFigure(row.price, "price"),
            keetaPrice: parseMoney(row.keetaPrice),
            offered: row.offered,
        })),
        recipe: draft.recipe.map(line => ({
            componentId: line.componentId,
            amounts: line.amounts.map(amount => ({ size: amount.size, amount: requiredFigure(amount.amount, "recipe amount") })),
        })),
    };
}
