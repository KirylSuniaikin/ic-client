// Number formats of the editor's cost figures. Money itself is formatBd (three decimals, "—" for none).
const NO_FIGURE = "—";

/** One decimal and a percent sign: 28.4%. "—" when there is no figure. */
export function formatPercent(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return NO_FIGURE;
    return `${value.toFixed(1)}%`;
}

/**
 * Six decimals: a unit cost is per gram, millilitre or piece, so 0.004500 is a real figure and a per-kilogram
 * price mistaken for a per-gram one is only visible at this precision.
 */
export function formatUnitCost(value: number): string {
    return Number.isFinite(value) ? value.toFixed(6) : NO_FIGURE;
}

/** At most four decimals, no trailing zeros: 120, 0.5. */
export function formatAmount(value: number): string {
    return Number.isFinite(value) ? String(Number(value.toFixed(4))) : NO_FIGURE;
}

/** The one threshold the editor draws: a loss. A margin of zero is not red. */
export function isNegative(value: number | null | undefined): boolean {
    return value !== null && value !== undefined && value < 0;
}
