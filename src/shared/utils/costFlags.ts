// The two marks a cost screen draws in red, defined once so the menu cost cards and the menu editor's
// cost panel cannot disagree about which item or ingredient needs a look.

/** Food cost, as a percentage of our own sale price, above which an item is flagged. */
export const FOOD_COST_LIMIT_PERCENT = 30;

// Both sides of the comparison are a price scaled by 1000 in floating point, so two equal prices can
// differ in the last bit. Far below a fils per kilogram, the smallest step a price can move.
const PRICE_TOLERANCE = 1e-9;

/** True above the limit; exactly 30% is within it. No figure is not a breach. */
export function isFoodCostAboveLimit(foodCostPercent: number | null | undefined): boolean {
    return foodCostPercent !== null && foodCostPercent !== undefined && foodCostPercent > FOOD_COST_LIMIT_PERCENT;
}

/**
 * True when an ingredient costs more today than its target. Both figures must be on the same basis
 * (both per gram, or both per kilogram). No target means nothing to hold the price to.
 */
export function isAboveTarget(unitCost: number | null | undefined, targetUnitCost: number | null | undefined): boolean {
    if (unitCost === null || unitCost === undefined || targetUnitCost === null || targetUnitCost === undefined) return false;
    return unitCost - targetUnitCost > PRICE_TOLERANCE;
}
