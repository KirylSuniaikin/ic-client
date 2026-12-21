import { formatUnit } from "../../../shared/utils/unitFormat";
import type { MeasureUnit } from "../../../shared/utils/unitFormat";

// Grams and millilitres are whole numbers only: in the paper "Spoilage" sheet a decimal gram value
// ("0.311g") always meant kilograms, so refusing the decimal point removes that trap at the keyboard.
const WHOLE_PATTERN = /^\d{0,7}$/;
// Pieces (and a product with no unit) follow the backend's @Digits(integer = 7, fraction = 3).
const DECIMAL_PATTERN = /^\d{0,7}(\.\d{0,3})?$/;

export function quantityPatternFor(unit: MeasureUnit | null): RegExp {
    return unit === "GRAMS" || unit === "ML" ? WHOLE_PATTERN : DECIMAL_PATTERN;
}

export function parseQuantity(raw: string): number | null {
    if (raw === "" || raw === ".") return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
}

export function formatWriteOffQuantity(quantity: number | null, unit: MeasureUnit | null): string {
    if (quantity === null) return "—";
    const value = String(quantity);
    return unit === null ? value : `${value} ${formatUnit(unit)}`;
}
