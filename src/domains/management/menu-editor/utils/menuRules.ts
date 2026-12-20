// The rules the rest of the system depends on. A category's sizes, creatable, hasRecipe and removableShown come
// from its row in GET /categories (MENU_EDITOR_CONTRACT.md, "Categories"); the few traits the API does not carry
// for the 8 built-ins sit in BUILT_IN_TRAITS below. The server re-validates everything; these rules only make the
// common refusal instant.
import { normalizeDecimal } from "../../../../shared/utils/decimalUtils";
import { cleanProductName } from "../../_shared/utils/productName";
import type { CategoryTO, ItemSize, MenuSize } from "../types";

/** The 8 built-in categories, by their exact string. Not the owner's order: that comes from GET /categories. */
export const MENU_CATEGORIES = [
    "Pizzas",
    "Brick Pizzas",
    "Baguette Pizzas",
    "Combo Deals",
    "Sides",
    "Sauces",
    "Beverages",
    "Ramadan",
] as const;
export type MenuCategory = (typeof MENU_CATEGORIES)[number];

export function isMenuCategory(value: string): value is MenuCategory {
    return MENU_CATEGORIES.some(category => category === value);
}

/** The key of one size row: its letter, or "single" for the null size. */
export type SizeKey = "S" | "M" | "L" | "single";

export interface CategoryRule {
    /** menuAdmin label key; null for a category the web does not know. */
    labelKey: string | null;
    /** SML: exactly S, M, L. ONE: exactly one null size. EXISTING: whatever the stored item has (combos). */
    sizes: "SML" | "ONE" | "EXISTING";
    creatable: boolean;
    hasRecipe: boolean;
    removableShown: boolean;
    keetaDecimals: 2 | 3;
    /** One of the 8 built-in categories, as the API says. */
    builtIn: boolean;
}

export interface BuiltInTraits {
    labelKey: string;
    keetaDecimals: 2 | 3;
    /** The category's items keep the sizes they are stored with, whatever the API row says (Combo Deals). */
    keepsStoredSizes: boolean;
}

// What a built-in category's API row does not carry, keyed by its exact name. Everything else (sizes, creatable,
// hasRecipe, removableShown) is the API's. Each trait names why the rest of the system depends on it.
export const BUILT_IN_TRAITS: Readonly<Record<MenuCategory, BuiltInTraits>> = {
    Pizzas: { labelKey: "categories.pizzas", keetaDecimals: 3, keepsStoredSizes: false },
    "Brick Pizzas": { labelKey: "categories.brickPizzas", keetaDecimals: 3, keepsStoredSizes: false },
    "Baguette Pizzas": { labelKey: "categories.baguettePizzas", keetaDecimals: 3, keepsStoredSizes: false },
    // PizzaComboPopup and DetroitComboPopup are wired to the stored combos by name, so a combo keeps its rows as stored.
    "Combo Deals": { labelKey: "categories.comboDeals", keetaDecimals: 3, keepsStoredSizes: true },
    Sides: { labelKey: "categories.sides", keetaDecimals: 3, keepsStoredSizes: false },
    // Two Keeta decimals: Keeta sells sauces as BETTER_TOGETHER options too, and options carry two.
    Sauces: { labelKey: "categories.sauces", keetaDecimals: 2, keepsStoredSizes: false },
    Beverages: { labelKey: "categories.beverages", keetaDecimals: 3, keepsStoredSizes: false },
    Ramadan: { labelKey: "categories.ramadan", keetaDecimals: 3, keepsStoredSizes: false },
};

/** The menuAdmin label key of a built-in category by its exact name; null for any other, which shows as spelled. */
export function builtInLabelKey(category: string): string | null {
    return isMenuCategory(category) ? BUILT_IN_TRAITS[category].labelKey : null;
}

/** The rule of one category row of GET /categories: the API's values plus, for a built-in, its traits. */
export function ruleFromCategory(category: CategoryTO): CategoryRule {
    const traits = isMenuCategory(category.category) ? BUILT_IN_TRAITS[category.category] : null;
    return {
        labelKey: traits?.labelKey ?? null,
        sizes: traits?.keepsStoredSizes ? "EXISTING" : category.sizes,
        creatable: category.creatable,
        hasRecipe: category.hasRecipe,
        removableShown: category.removableShown,
        keetaDecimals: traits?.keetaDecimals ?? 3,
        builtIn: category.builtIn,
    };
}

// An item of a category missing from the API's list (legacy data) is shown and edited with the cautious rule:
// its sizes as stored, its recipe and flags shown. It is never created from here.
const UNKNOWN_CATEGORY_RULE: CategoryRule = {
    labelKey: null,
    sizes: "EXISTING",
    creatable: false,
    hasRecipe: true,
    removableShown: true,
    keetaDecimals: 2,
    builtIn: false,
};

function sameCategoryName(first: string, second: string): boolean {
    return first.trim().toLowerCase() === second.trim().toLowerCase();
}

/** The rule of the category of that name (ignoring case and surrounding spaces), or the cautious one when the list has none. */
export function ruleFor(category: string, categories: readonly CategoryTO[]): CategoryRule {
    const match = categories.find(known => sameCategoryName(known.category, category));
    return match === undefined ? UNKNOWN_CATEGORY_RULE : ruleFromCategory(match);
}

export const PIZZA_SIZES: readonly MenuSize[] = ["S", "M", "L"];

/** The size rows a new item of a category with this rule starts with. */
export function sizesForNewItem(rule: CategoryRule): ItemSize[] {
    const { sizes } = rule;
    if (sizes === "SML") return [...PIZZA_SIZES];
    if (sizes === "ONE") return [null];
    return [];
}

export function sizeKey(size: ItemSize): SizeKey {
    return size === null ? "single" : size;
}

const SIZE_RANK: Readonly<Record<SizeKey, number>> = { S: 0, M: 1, L: 2, single: 3 };

/** S, M, L, then the null size; rows of equal rank keep their order. */
export function sortBySize<T extends { size: ItemSize }>(rows: readonly T[]): T[] {
    return [...rows].sort((first, second) => SIZE_RANK[sizeKey(first.size)] - SIZE_RANK[sizeKey(second.size)]);
}

export const NAME_MAX_LENGTH = 255;
/** menu_items.price is numeric(…,2). */
export const OUR_PRICE_DECIMALS = 2;
/** Keeta options (extras, drizzles), KeetaCatalogRules.price. */
export const OPTION_KEETA_DECIMALS = 2;
/** Contract: a recipe amount is above 0, with at most 4 decimals. */
export const RECIPE_AMOUNT_DECIMALS = 4;
/** BHD fils; Business Stats' cost drawer accepts the same. */
export const MANUAL_COST_DECIMALS = 3;

export function cleanName(text: string): string {
    return cleanProductName(text);
}

// Own copy: Keeta's productDraft is deleted in web P5, and nothing under menu-editor may import it.
export function blankToNull(text: string): string | null {
    const trimmed = text.trim();
    return trimmed === "" ? null : trimmed;
}

export type NameError = "required" | "tooLong";

/** The name as it will be sent (cleaned) must be there and fit the column. */
export function nameError(text: string): NameError | null {
    const cleaned = cleanName(text);
    if (cleaned === "") return "required";
    return cleaned.length > NAME_MAX_LENGTH ? "tooLong" : null;
}

export type DecimalProblem = "notNumber" | "negative" | "tooManyDecimals";
export type DecimalParse =
    | { kind: "empty" }
    | { kind: "value"; value: number }
    | { kind: "invalid"; problem: DecimalProblem };

/**
 * Reads what was typed into a figure. A comma is the decimal point, as on every other admin screen, so "3,5" is
 * 3.5. Anything normalizeDecimal would have to strip, such as "1,800.5", "12a" or "1e3", is refused rather than
 * guessed at: for money the two readings of a comma differ by a factor of a thousand. Trailing zeros are not
 * precision: "3.50" holds two decimals.
 */
export function parseDecimalText(text: string, maxDecimals: number): DecimalParse {
    const trimmed = text.trim();
    if (trimmed === "") return { kind: "empty" };
    const candidate = trimmed.replace(",", ".");
    const value = Number(candidate);
    if (normalizeDecimal(trimmed) !== candidate || !Number.isFinite(value)) {
        return { kind: "invalid", problem: "notNumber" };
    }
    if (value < 0) return { kind: "invalid", problem: "negative" };
    const dot = candidate.indexOf(".");
    const decimals = dot === -1 ? "" : candidate.slice(dot + 1).replace(/0+$/, "");
    if (decimals.length > maxDecimals) return { kind: "invalid", problem: "tooManyDecimals" };
    // "-0" parses to negative zero, which would serialise differently from 0.
    return { kind: "value", value: value === 0 ? 0 : value };
}

export type MoneyError = "required" | DecimalProblem;

export function moneyError(text: string, maxDecimals: number, required: boolean): MoneyError | null {
    const parsed = parseDecimalText(text, maxDecimals);
    if (parsed.kind === "empty") return required ? "required" : null;
    return parsed.kind === "invalid" ? parsed.problem : null;
}

/** Precondition: `moneyError(text, …)` is null. An empty text is no figure (null). */
export function parseMoney(text: string): number | null {
    const parsed = parseDecimalText(text, Number.POSITIVE_INFINITY);
    return parsed.kind === "value" ? parsed.value : null;
}
