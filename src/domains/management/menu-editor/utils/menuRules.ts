// The rules the rest of the system depends on, mirrored from the contract's category table
// (MENU_EDITOR_CONTRACT.md). They live here, not behind GET /categories: they must hold before any
// request (a new item validates offline), and a new category needs app updates anyway. The server
// re-validates everything; this table only makes the common refusal instant.
import { normalizeDecimal } from "../../../../shared/utils/decimalUtils";
import { cleanProductName } from "../../_shared/utils/productName";
import type { ItemSize, MenuSize } from "../types";

/** The eight categories, in the contract's order. */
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
}

// The category is chosen when an item is created and fixed afterwards: the apps pick the item's popup by
// category, and the statistics and the Keeta category follow it. Each rule below names why the rest of the
// system depends on it.
export const CATEGORY_RULES: Readonly<Record<MenuCategory, CategoryRule>> = {
    // S/M/L: the pizza popups price three rows, and dough stock and the Keeta SKUs read the size letter.
    Pizzas: { labelKey: "categories.pizzas", sizes: "SML", creatable: true, hasRecipe: true, removableShown: true, keetaDecimals: 3 },
    // One null size: every popup other than the pizza ones takes a single row.
    "Brick Pizzas": { labelKey: "categories.brickPizzas", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: true, keetaDecimals: 3 },
    "Baguette Pizzas": { labelKey: "categories.baguettePizzas", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: true, keetaDecimals: 3 },
    // Not creatable: PizzaComboPopup and DetroitComboPopup are wired to the combos by name in React, so a new
    // combo would have no popup. No recipe: a combo's cost comes from the items the customer picks.
    "Combo Deals": { labelKey: "categories.comboDeals", sizes: "EXISTING", creatable: false, hasRecipe: false, removableShown: false, keetaDecimals: 3 },
    // Flags hidden (removableShown false): Sides, Sauces and Beverages are added in one tap and customers never
    // see removal options, so the per-item removal switches would only mislead.
    Sides: { labelKey: "categories.sides", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: false, keetaDecimals: 3 },
    // Two Keeta decimals: Keeta sells sauces as BETTER_TOGETHER options too, and options carry two.
    Sauces: { labelKey: "categories.sauces", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: false, keetaDecimals: 2 },
    Beverages: { labelKey: "categories.beverages", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: false, keetaDecimals: 3 },
    Ramadan: { labelKey: "categories.ramadan", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: true, keetaDecimals: 3 },
};

// An item of a category this table does not know (one the apps gained after this web build) is shown and edited
// with the cautious rule: its sizes as stored, its recipe and flags shown. It is never created from here.
const UNKNOWN_CATEGORY_RULE: CategoryRule = {
    labelKey: null,
    sizes: "EXISTING",
    creatable: false,
    hasRecipe: true,
    removableShown: true,
    keetaDecimals: 2,
};

/** MENU_CATEGORIES without Combo Deals, same order. */
export const CREATABLE_CATEGORIES: readonly MenuCategory[] = MENU_CATEGORIES.filter(
    category => CATEGORY_RULES[category].creatable
);

export function ruleFor(category: string): CategoryRule {
    return isMenuCategory(category) ? CATEGORY_RULES[category] : UNKNOWN_CATEGORY_RULE;
}

export const PIZZA_SIZES: readonly MenuSize[] = ["S", "M", "L"];

/** The size rows a new item of this category starts with. */
export function sizesForNewItem(category: MenuCategory): ItemSize[] {
    const { sizes } = CATEGORY_RULES[category];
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
