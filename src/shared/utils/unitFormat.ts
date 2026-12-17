// Shared by the prep-plan table (component units) and the inventory report table
// (product units); both mirror backend com.icpizza.backend.domain.prepplan.Unit.
export type MeasureUnit = "GRAMS" | "PIECES" | "ML";

// Every unit, in the order a unit picker offers them.
export const MEASURE_UNITS = ["GRAMS", "PIECES", "ML"] as const satisfies readonly MeasureUnit[];

// Nullable input: Product.unit is a nullable column being backfilled by hand, so a
// product with no unit yet renders an em dash rather than an empty cell. Unknown
// non-null strings pass through unchanged (existing prep-plan behaviour).
export function formatUnit(unit: MeasureUnit | string | null | undefined): string {
    if (unit === "GRAMS") return "g";
    if (unit === "PIECES") return "pcs";
    if (unit === "ML") return "ml";
    return unit ?? "—";
}

// Stock is counted, bought and priced per kilogram / litre / piece (products.price is per kg), while
// recipes and the prep plan measure the same GRAMS/ML products in grams / millilitres. The inventory
// count therefore shows the stock unit: a "g" beside a kilogram count reads 8.6 kg as 8.6 g.
export function formatStockUnit(unit: MeasureUnit | string | null | undefined): string {
    if (unit === "GRAMS") return "kg";
    if (unit === "ML") return "L";
    return formatUnit(unit);
}

// Recipes and stock store GRAMS/ML amounts in grams / millilitres and stay that way: these only
// change what is printed, so the owner reads kilograms and litres the way products are bought.
const PER_STOCK_UNIT = 1000;

function isMetric(unit: MeasureUnit | string | null | undefined): boolean {
    return unit === "GRAMS" || unit === "ML";
}

// 250 GRAMS -> 0.25 (kg); pieces pass through unchanged.
export function toStockAmount(amount: number, unit: MeasureUnit | string | null | undefined): number {
    return isMetric(unit) ? amount / PER_STOCK_UNIT : amount;
}

// A cost per gram / ml -> per kg / litre; per piece passes through unchanged.
export function toStockUnitCost(costPerBaseUnit: number, unit: MeasureUnit | string | null | undefined): number {
    return isMetric(unit) ? costPerBaseUnit * PER_STOCK_UNIT : costPerBaseUnit;
}

// "0.250 kg" / "1.5 L" / "3 pcs". Pieces keep their own precision rather than gaining decimals.
export function formatStockAmount(
    amount: number,
    unit: MeasureUnit | string | null | undefined,
    fractionDigits: number = 3,
): string {
    const value = isMetric(unit) ? toStockAmount(amount, unit).toFixed(fractionDigits) : String(amount);
    return `${value} ${formatStockUnit(unit)}`;
}
