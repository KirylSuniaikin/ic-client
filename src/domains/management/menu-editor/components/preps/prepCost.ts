// What the prep list and the prep popup share about a prep's cost.
import type { IngredientUnit } from "../../types";

/** The server answers a cost it cannot work out with zero, which must not read as "free". */
export function hasCost(cost: number): boolean {
    return cost > 0;
}

/** "BD/kg", "BD/l", "BD/pc", as text of the caller's `t`. */
export function costPerText(unit: IngredientUnit, t: (key: string) => string): string {
    switch (unit) {
        case "GRAMS":
            return t("preps.costPer.GRAMS");
        case "ML":
            return t("preps.costPer.ML");
        case "PIECES":
            return t("preps.costPer.PIECES");
    }
}
