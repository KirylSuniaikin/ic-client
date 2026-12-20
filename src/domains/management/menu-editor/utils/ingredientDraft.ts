import { MEASURE_UNITS } from "../../../../shared/utils/unitFormat";
import type { IngredientRequest, IngredientTO, IngredientUnit } from "../types";
import { formatUnitCost } from "./costFormat";
import { MANUAL_COST_DECIMALS, blankToNull, cleanName, nameError, parseDecimalText, parseMoney } from "./menuRules";
import type { DecimalProblem, NameError } from "./menuRules";

/** The ingredient sheet's form: every field as the owner typed it, so nothing is lost while it is invalid. */
export interface IngredientDraft {
    name: string;
    unit: IngredientUnit;
    label: string;
    labelAr: string;
    defaultDeletable: boolean;
    defaultShowToCustomer: boolean;
    productId: number | null;
    manualCost: string;
}

/** D9: a new ingredient is measured in grams, shown to customers, and not removable by them. */
export function emptyIngredientDraft(prefillName = ""): IngredientDraft {
    return {
        name: prefillName,
        unit: "GRAMS",
        label: "",
        labelAr: "",
        defaultDeletable: false,
        defaultShowToCustomer: true,
        productId: null,
        manualCost: "",
    };
}

export function draftFromIngredient(ingredient: IngredientTO): IngredientDraft {
    return {
        name: ingredient.name,
        unit: ingredient.unit,
        label: ingredient.label ?? "",
        labelAr: ingredient.labelAr ?? "",
        defaultDeletable: ingredient.defaultDeletable,
        defaultShowToCustomer: ingredient.defaultShowToCustomer,
        productId: ingredient.productId,
        manualCost: ingredient.manualCost === null ? "" : String(ingredient.manualCost),
    };
}

/** A line the customer cannot see cannot be removed by them, so turning Shown off turns Customer may remove off. */
export function withDefaultShown(draft: IngredientDraft, shown: boolean): IngredientDraft {
    return { ...draft, defaultShowToCustomer: shown, defaultDeletable: shown && draft.defaultDeletable };
}

export interface IngredientDraftErrors {
    name: NameError | null;
    manualCost: DecimalProblem | null;
}

export function ingredientErrors(draft: IngredientDraft): IngredientDraftErrors {
    const manualCost = parseDecimalText(draft.manualCost, MANUAL_COST_DECIMALS);
    return {
        name: nameError(draft.name),
        // An empty manual cost is allowed: it means "no manual cost".
        manualCost: manualCost.kind === "invalid" ? manualCost.problem : null,
    };
}

/** Precondition: `ingredientErrors(draft)` has no error. */
export function toIngredientRequest(draft: IngredientDraft): IngredientRequest {
    return {
        name: cleanName(draft.name),
        unit: draft.unit,
        label: blankToNull(draft.label),
        labelAr: blankToNull(draft.labelAr),
        // The contract refuses a removable line that customers cannot see.
        defaultDeletable: draft.defaultShowToCustomer && draft.defaultDeletable,
        defaultShowToCustomer: draft.defaultShowToCustomer,
        productId: draft.productId,
        manualCost: parseMoney(draft.manualCost),
    };
}

/** A manual cost is per kilogram or litre; the unit cost the recipes use is per gram or millilitre. */
const SMALL_UNITS_PER_BULK_UNIT = 1000;

/** The same cost per gram or millilitre, for GRAMS and ML with a valid manual cost; null otherwise. */
export function perUnitHint(draft: IngredientDraft): string | null {
    if (draft.unit === "PIECES") return null;
    const parsed = parseDecimalText(draft.manualCost, MANUAL_COST_DECIMALS);
    return parsed.kind === "value" ? formatUnitCost(parsed.value / SMALL_UNITS_PER_BULK_UNIT) : null;
}

function isKnownUnit(unit: string | null | undefined): unit is IngredientUnit {
    return MEASURE_UNITS.some(known => known === unit);
}

/** The product is counted in one unit and the ingredient in another, so their costs would not compare. Unknown units never mismatch. */
export function productUnitMismatch(productUnit: string | null | undefined, unit: IngredientUnit): boolean {
    return isKnownUnit(productUnit) && productUnit !== unit;
}

/** Kitchen tickets and past orders show the ingredient's name, so a changed name is worth a warning. */
export function isIngredientRenamed(draft: IngredientDraft, ingredient: IngredientTO | null): boolean {
    return ingredient !== null && cleanName(draft.name) !== ingredient.name;
}
