// Label keys for the enum values the contract answers with. Every key built from a value that came off the
// wire goes through here, so an unknown value is `null` and the caller shows the raw text instead of a
// missing-key string.
import { MEASURE_UNITS } from "../../../../shared/utils/unitFormat";
import type { CostSource, IngredientUnit, ItemSize } from "../types";

/** The sources a unit cost resolves from, in the order the resolver tries them. */
export const COST_SOURCES = ["BATCH", "PRODUCT", "MANUAL", "MISSING"] as const satisfies readonly CostSource[];

/** The warning codes UnitCostResolver can raise. */
export const COST_WARNING_CODES: readonly string[] = [
    "COMPONENT_COST_MISSING",
    "PRODUCT_LINKED_WITHOUT_PRICE",
    "BATCH_YIELD_MISSING",
    "COST_CYCLE",
    "UNIT_MISMATCH",
    "SUSPICIOUS_UNIT_COST",
];

// D7: the warnings the owner fixes on the ingredient itself (a missing cost, a product never bought, a unit
// that does not match), so they link to its sheet. The others are about a batch recipe or a typo in a figure.
const INGREDIENT_WARNING_CODES: readonly string[] = [
    "COMPONENT_COST_MISSING",
    "PRODUCT_LINKED_WITHOUT_PRICE",
    "UNIT_MISMATCH",
];

function isIngredientUnit(unit: string | null): unit is IngredientUnit {
    return MEASURE_UNITS.some(known => known === unit);
}

function isCostSource(source: string): source is CostSource {
    return COST_SOURCES.some(known => known === source);
}

/** "sizes.S" … "sizes.single". */
export function sizeLabelKey(size: ItemSize): string {
    return size === null ? "sizes.single" : `sizes.${size}`;
}

/** The short unit ("g", "ml", "pcs"); null for no unit or one the web does not know. */
export function unitLabelKey(unit: string | null): string | null {
    return isIngredientUnit(unit) ? `units.${unit}` : null;
}

/** The unit spelled out ("Grams"). */
export function unitNameKey(unit: IngredientUnit): string {
    return `unitNames.${unit}`;
}

/** What a cost figure is per: "per kg" for grams, "per litre" for millilitres, "per piece" for pieces. */
export function costBasisKey(unit: IngredientUnit): string {
    return `costBasis.${unit}`;
}

/** Null for a source the web does not know: show it raw. */
export function costSourceLabelKey(source: string): string | null {
    return isCostSource(source) ? `costSources.${source}` : null;
}

/** Null for a code the web does not know: show the backend's message. */
export function costWarningLabelKey(code: string): string | null {
    return COST_WARNING_CODES.includes(code) ? `costWarnings.${code}` : null;
}

/** Whether a warning of this code offers to open the ingredient's sheet. */
export function linksToIngredient(code: string): boolean {
    return INGREDIENT_WARNING_CODES.includes(code);
}
