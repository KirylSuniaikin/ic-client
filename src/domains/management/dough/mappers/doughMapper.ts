import { DoughUsageRow } from "../../statistics/types";

export const GRAMS_BY_TYPE: Record<string, number> = {
    "Brick Dough": 150,
    "S Dough": 200,
    "M Dough": 300,
    "L Dough": 360,
    "Other": 0,
};

const w = (type: string): number => GRAMS_BY_TYPE[type] ?? 0;

export function makeTotalsDynamic(rows: DoughUsageRow[], dateKeys: string[]): DoughUsageRow {
    const totals: DoughUsageRow = {
        id: "__total_row",
        // The totals are summed in grams; the usage table prints them in kilograms.
        doughType: "Total dough (kg)",
        isTotal: true,
    };

    for (const date of dateKeys) {
        totals[date] = rows.reduce((acc, r) => {
            const qty = (r[date] as number) || 0;
            return acc + qty * w(r.doughType);
        }, 0);
    }

    return totals;
}
