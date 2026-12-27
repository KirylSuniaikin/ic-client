// The recipe of an item as the editor holds it: one row per ingredient with an amount per size. The save sends
// every size its own lines, so the model keeps the committed text of each cell; an empty cell means that size
// does not use the ingredient.
import type {
    CostPreviewLineRequest,
    IngredientTO,
    IngredientUnit,
    RecipeLineRequest,
    RecipeLineTO,
    SizeDetailTO,
} from "../types";
import { RECIPE_AMOUNT_DECIMALS, parseDecimalText, sizeKey, sortBySize } from "./menuRules";
import type { DecimalProblem, SizeKey } from "./menuRules";
import { orderByIds } from "../../_shared/utils/listOrder";

export interface RecipeRow {
    componentId: number;
    name: string;
    /** The customer-facing label; null shows the name. */
    label: string | null;
    unit: IngredientUnit;
    deletable: boolean;
    showToCustomer: boolean;
    /** The committed text per size; a size missing here (or "") does not use the ingredient. */
    amounts: Partial<Record<SizeKey, string>>;
}

export interface RecipeDraft {
    rows: RecipeRow[];
}

export const EMPTY_RECIPE: RecipeDraft = { rows: [] };

const SIZE_KEYS: readonly SizeKey[] = ["S", "M", "L", "single"];

/** Thrown when lines are built from a recipe whose amounts have not passed their check: a bug in the caller, never the owner's mistake. */
export class RecipeDraftInvalidError extends Error {
    constructor(text: string) {
        super(`The recipe amount "${text}" is not a valid figure: check the recipe for errors before building the request`);
        this.name = "RecipeDraftInvalidError";
    }
}

function hasText(text: string | undefined): text is string {
    return text !== undefined && text.trim() !== "";
}

interface CollectedRow {
    row: RecipeRow;
    /** The smallest position the ingredient has in any size, which is where the grid puts its row. */
    minPosition: number;
    /** The rank of the size holding that position, which settles a tie between two ingredients. */
    rank: number;
}

function rowFromLine(line: RecipeLineTO, key: SizeKey): RecipeRow {
    const amounts: Partial<Record<SizeKey, string>> = {};
    amounts[key] = String(line.amount);
    return {
        componentId: line.componentId,
        name: line.componentName,
        label: line.label,
        unit: line.unit,
        deletable: line.deletable,
        showToCustomer: line.showToCustomer,
        amounts,
    };
}

/**
 * One row per ingredient found in any size. Rows go by the smallest position the ingredient has in any size, a
 * tie by the size that holds it (S, M, L, then the single size) and then by id. The name, label, unit and flags
 * come from the first line met going through the sizes in that order, which is the same line for every
 * ingredient the sizes agree on.
 */
export function recipeFromSizes(sizes: readonly Pick<SizeDetailTO, "size" | "recipe">[]): RecipeDraft {
    const collected = new Map<number, CollectedRow>();
    sortBySize(sizes).forEach((size, rank) => {
        const key = sizeKey(size.size);
        // Position order, so the first line met for an ingredient is the one that comes first in its size.
        const lines = [...size.recipe].sort((first, second) => first.position - second.position);
        for (const line of lines) {
            const known = collected.get(line.componentId);
            if (known === undefined) {
                collected.set(line.componentId, { row: rowFromLine(line, key), minPosition: line.position, rank });
                continue;
            }
            known.row.amounts[key] = String(line.amount);
            if (line.position < known.minPosition) {
                known.minPosition = line.position;
                known.rank = rank;
            }
        }
    });
    const ordered = [...collected.values()].sort(
        (first, second) =>
            first.minPosition - second.minPosition || first.rank - second.rank || first.row.componentId - second.row.componentId
    );
    return { rows: ordered.map(entry => entry.row) };
}

/** Why a typed amount cannot be saved. The contract wants an amount above 0 with at most four decimals. */
export type AmountProblem = DecimalProblem | "notPositive";

type AmountReading = { kind: "none" } | { kind: "value"; value: number } | { kind: "invalid"; problem: AmountProblem };

function readAmount(text: string): AmountReading {
    const parsed = parseDecimalText(text, RECIPE_AMOUNT_DECIMALS);
    if (parsed.kind === "empty") return { kind: "none" };
    if (parsed.kind === "invalid") return parsed;
    return parsed.value > 0 ? parsed : { kind: "invalid", problem: "notPositive" };
}

/** What is wrong with the text typed as an amount; null for a good figure and for blank text, which is no amount at all. */
export function amountProblem(text: string): AmountProblem | null {
    const reading = readAmount(text);
    return reading.kind === "invalid" ? reading.problem : null;
}

function parsedAmount(text: string): number {
    const reading = readAmount(text);
    if (reading.kind !== "value") throw new RecipeDraftInvalidError(text);
    return reading.value;
}

/**
 * The lines of one size: the rows with an amount for it, in row order (the array order is the position the
 * server stores). Every row carries the same flags in every size, since the flags belong to the item.
 * Precondition: the amounts are valid figures.
 */
export function recipeLinesFor(recipe: RecipeDraft, key: SizeKey): RecipeLineRequest[] {
    const lines: RecipeLineRequest[] = [];
    for (const row of recipe.rows) {
        const text = row.amounts[key];
        if (!hasText(text)) continue;
        lines.push({
            componentId: row.componentId,
            amount: parsedAmount(text),
            deletable: row.deletable,
            showToCustomer: row.showToCustomer,
        });
    }
    return lines;
}

function amountText(text: string | undefined): string {
    return text === undefined ? "" : text.trim();
}

function sameRow(first: RecipeRow, second: RecipeRow): boolean {
    return (
        first.componentId === second.componentId &&
        first.deletable === second.deletable &&
        first.showToCustomer === second.showToCustomer &&
        SIZE_KEYS.every(key => amountText(first.amounts[key]) === amountText(second.amounts[key]))
    );
}

/** Whether two recipes would save the same lines: same ingredients in the same order, flags and amounts (as trimmed text). */
export function sameRecipe(first: RecipeDraft, second: RecipeDraft): boolean {
    if (first === second) return true;
    return first.rows.length === second.rows.length && first.rows.every((row, index) => sameRow(row, second.rows[index]));
}

// ---- Editing ----
// Each function returns a new draft in which the rows it did not touch are the very same objects, so the memoized
// rows of the grid skip them. A change that changes nothing returns the draft it was given.

function replaceRow(recipe: RecipeDraft, componentId: number, change: (row: RecipeRow) => RecipeRow): RecipeDraft {
    const index = recipe.rows.findIndex(row => row.componentId === componentId);
    if (index === -1) return recipe;
    const current = recipe.rows[index];
    const changed = change(current);
    if (changed === current) return recipe;
    const rows = [...recipe.rows];
    rows[index] = changed;
    return { rows };
}

/**
 * Appends the ingredient with no amounts yet, flagged as its defaults say. An ingredient already in the recipe is
 * left alone: a recipe lists each ingredient once.
 */
export function addRecipeRow(recipe: RecipeDraft, ingredient: IngredientTO): RecipeDraft {
    if (recipe.rows.some(row => row.componentId === ingredient.id)) return recipe;
    const row: RecipeRow = {
        componentId: ingredient.id,
        name: ingredient.name,
        label: ingredient.label,
        unit: ingredient.unit,
        showToCustomer: ingredient.defaultShowToCustomer,
        // The server refuses a removable line that customers cannot see.
        deletable: ingredient.defaultDeletable && ingredient.defaultShowToCustomer,
        amounts: {},
    };
    return { rows: [...recipe.rows, row] };
}

export function removeRecipeRow(recipe: RecipeDraft, componentId: number): RecipeDraft {
    return recipe.rows.some(row => row.componentId === componentId)
        ? { rows: recipe.rows.filter(row => row.componentId !== componentId) }
        : recipe;
}

/** Puts the rows in the order of these ids; ids that do not name exactly the rows change nothing. */
export function moveRecipeRows(recipe: RecipeDraft, componentIds: readonly number[]): RecipeDraft {
    const rows = orderByIds(recipe.rows, componentIds, row => row.componentId);
    return rows === null || rows.every((row, index) => row === recipe.rows[index]) ? recipe : { rows };
}

/** Stores the trimmed text; an empty text takes the size out of the ingredient's use. */
export function setRecipeAmount(recipe: RecipeDraft, componentId: number, key: SizeKey, text: string): RecipeDraft {
    const trimmed = text.trim();
    return replaceRow(recipe, componentId, row => {
        if ((row.amounts[key] ?? "") === trimmed) return row;
        const amounts = { ...row.amounts };
        if (trimmed === "") delete amounts[key];
        else amounts[key] = trimmed;
        return { ...row, amounts };
    });
}

/** Hiding an ingredient from customers also takes away their say in removing it. */
export function setRecipeShown(recipe: RecipeDraft, componentId: number, shown: boolean): RecipeDraft {
    return replaceRow(recipe, componentId, row => {
        if (row.showToCustomer === shown && (shown || !row.deletable)) return row;
        return { ...row, showToCustomer: shown, deletable: shown ? row.deletable : false };
    });
}

/** Ignored while the ingredient is not shown: customers cannot remove what they cannot see. */
export function setRecipeRemovable(recipe: RecipeDraft, componentId: number, removable: boolean): RecipeDraft {
    return replaceRow(recipe, componentId, row => {
        if (removable && !row.showToCustomer) return row;
        return row.deletable === removable ? row : { ...row, deletable: removable };
    });
}

/** Drops the amounts of sizes the item no longer has; the rows stay, to be filled in or removed. */
export function keepSizeKeys(recipe: RecipeDraft, keys: readonly SizeKey[]): RecipeDraft {
    let changed = false;
    const rows = recipe.rows.map(row => {
        const vanished = SIZE_KEYS.filter(key => row.amounts[key] !== undefined && !keys.includes(key));
        if (vanished.length === 0) return row;
        changed = true;
        const amounts = { ...row.amounts };
        for (const key of vanished) delete amounts[key];
        return { ...row, amounts };
    });
    return changed ? { rows } : recipe;
}

// ---- Checking ----

export interface RecipeRowError {
    /** No size uses the ingredient: the row is either a mistake or unfinished. */
    empty: boolean;
    /** The sizes whose text is not an amount the server accepts, in the order of the keys asked for. */
    invalid: SizeKey[];
}

/** Only the rows with a problem, by ingredient id. A blank cell is no problem: it means the size does not use the ingredient. */
export function recipeErrors(recipe: RecipeDraft, keys: readonly SizeKey[]): ReadonlyMap<number, RecipeRowError> {
    const errors = new Map<number, RecipeRowError>();
    for (const row of recipe.rows) {
        const used = keys.filter(key => hasText(row.amounts[key]));
        const invalid = used.filter(key => amountProblem(row.amounts[key] ?? "") !== null);
        const empty = used.length === 0;
        if (empty || invalid.length > 0) errors.set(row.componentId, { empty, invalid });
    }
    return errors;
}

/** The lines the cost preview is asked about: the rows with a good amount for the size. A bad or blank one is left out, not refused. */
export function previewLinesFor(recipe: RecipeDraft, key: SizeKey): CostPreviewLineRequest[] {
    const lines: CostPreviewLineRequest[] = [];
    for (const row of recipe.rows) {
        const text = row.amounts[key];
        if (!hasText(text)) continue;
        const reading = readAmount(text);
        if (reading.kind === "value") lines.push({ componentId: row.componentId, amount: reading.value });
    }
    return lines;
}
