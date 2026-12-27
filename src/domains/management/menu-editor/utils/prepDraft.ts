// The prep sheet's draft: name, unit, batch yield and lines, as the figures are typed. Pure, so the rules are tested
// without a screen.
import type { IngredientTO, IngredientUnit, PrepLineTO, PrepSaveRequest, PrepTO } from "../types";
import { cleanName, nameError, parseDecimalText, RECIPE_AMOUNT_DECIMALS } from "./menuRules";
import type { NameError } from "./menuRules";
import { amountProblem } from "./recipeDraft";
import type { AmountProblem } from "./recipeDraft";

export interface PrepLineDraft {
    /** "p41" for product 41, "c17" for component 17: stable across edits and unique within the draft. */
    key: string;
    productId: number | null;
    componentId: number | null;
    name: string;
    unit: IngredientUnit | null;
    /** As typed. */
    amount: string;
    /** From the last save; null for a line added since. */
    lineCost: number | null;
}

export interface PrepDraft {
    name: string;
    unit: IngredientUnit;
    /** As typed, in the prep's unit. */
    batchYield: string;
    lines: PrepLineDraft[];
}

export class PrepDraftInvalidError extends Error {
    constructor(what: string) {
        super(`The prep draft cannot be sent: ${what}`);
        this.name = "PrepDraftInvalidError";
    }
}

export function lineKey(productId: number | null, componentId: number | null): string {
    return productId !== null ? `p${productId}` : `c${componentId}`;
}

export function emptyPrepDraft(): PrepDraft {
    return { name: "", unit: "GRAMS", batchYield: "", lines: [] };
}

function lineFromTO(line: PrepLineTO): PrepLineDraft {
    return {
        key: lineKey(line.productId, line.componentId),
        productId: line.productId,
        componentId: line.componentId,
        name: line.name,
        unit: line.unit,
        amount: String(line.amount),
        lineCost: line.lineCost,
    };
}

export function draftFromPrep(prep: PrepTO): PrepDraft {
    return {
        name: prep.name,
        unit: prep.unit,
        batchYield: prep.batchYield === null ? "" : String(prep.batchYield),
        lines: prep.lines.map(lineFromTO),
    };
}

export function addProductLine(draft: PrepDraft, product: { id: number; name: string; unit: IngredientUnit }): PrepDraft {
    const key = lineKey(product.id, null);
    if (draft.lines.some(line => line.key === key)) return draft;
    const line: PrepLineDraft = { key, productId: product.id, componentId: null, name: product.name, unit: product.unit, amount: "", lineCost: null };
    return { ...draft, lines: [...draft.lines, line] };
}

export function addComponentLine(draft: PrepDraft, ingredient: Pick<IngredientTO, "id" | "name" | "unit">): PrepDraft {
    const key = lineKey(null, ingredient.id);
    if (draft.lines.some(line => line.key === key)) return draft;
    const line: PrepLineDraft = { key, productId: null, componentId: ingredient.id, name: ingredient.name, unit: ingredient.unit, amount: "", lineCost: null };
    return { ...draft, lines: [...draft.lines, line] };
}

export function removeLine(draft: PrepDraft, key: string): PrepDraft {
    return { ...draft, lines: draft.lines.filter(line => line.key !== key) };
}

/** Identity-preserving for every other line, which is what lets the memoised rows skip. */
export function setLineAmount(draft: PrepDraft, key: string, raw: string): PrepDraft {
    const text = raw.trim();
    return { ...draft, lines: draft.lines.map(line => (line.key !== key || line.amount === text ? line : { ...line, amount: text })) };
}

export type YieldError = "required" | AmountProblem;
export type LineError = "required" | AmountProblem;

export interface PrepDraftErrors {
    name: NameError | null;
    batchYield: YieldError | null;
    /** No line at all. */
    noLines: boolean;
    lines: ReadonlyMap<string, LineError>;
}

function figureError(text: string): YieldError | null {
    if (text.trim() === "") return "required";
    return amountProblem(text);
}

export function prepErrors(draft: PrepDraft): PrepDraftErrors {
    const lines = new Map<string, LineError>();
    for (const line of draft.lines) {
        const problem = figureError(line.amount);
        if (problem !== null) lines.set(line.key, problem);
    }
    return { name: nameError(draft.name), batchYield: figureError(draft.batchYield), noLines: draft.lines.length === 0, lines };
}

export function hasPrepErrors(errors: PrepDraftErrors): boolean {
    return errors.name !== null || errors.batchYield !== null || errors.noLines || errors.lines.size > 0;
}

/** Precondition: `prepErrors(draft)` has none. */
export function toPrepRequest(draft: PrepDraft): PrepSaveRequest {
    const yieldReading = parseDecimalText(draft.batchYield, RECIPE_AMOUNT_DECIMALS);
    if (yieldReading.kind !== "value") throw new PrepDraftInvalidError("batch yield");
    return {
        name: cleanName(draft.name),
        unit: draft.unit,
        batchYield: yieldReading.value,
        lines: draft.lines.map(line => {
            const reading = parseDecimalText(line.amount, RECIPE_AMOUNT_DECIMALS);
            if (reading.kind !== "value") throw new PrepDraftInvalidError(`amount of ${line.name}`);
            return { productId: line.productId, componentId: line.componentId, amount: reading.value };
        }),
    };
}

/** Same name, unit, yield and lines in the same order with the same figures; costs are not part of an edit. */
export function samePrepDraft(first: PrepDraft, second: PrepDraft): boolean {
    return (
        cleanName(first.name) === cleanName(second.name) &&
        first.unit === second.unit &&
        first.batchYield.trim() === second.batchYield.trim() &&
        first.lines.length === second.lines.length &&
        first.lines.every((line, index) => line.key === second.lines[index].key && line.amount.trim() === second.lines[index].amount.trim())
    );
}
