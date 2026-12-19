import type {BranchMonthCell, BranchMonthsResponse, ProfitAndLoss} from "../types";

// Pure maths behind the Business overview table, kept out of the component so it can be tested.

export type OverviewMetric = "revenue" | "orders" | "avgOrder" | "spoilage" | "foodCost" | "netProfit";

export type MetricDef = {
    key: OverviewMetric;
    label: string;
    /** What the table's corner says, unit included. */
    heading: string;
    /** Split by branch, or one row for the whole business (figures that only exist in the accounts). */
    perBranch: boolean;
    /** A drop is the good direction (spoilage, food cost). */
    lowerIsBetter: boolean;
    /** Changes in percentage points rather than percent (a metric that is itself a percentage). */
    changeInPoints: boolean;
    /** Months can be added up into a Total column, and a branch's total is a share of the business. */
    additive: boolean;
    decimals: number;
    suffix: string;
};

export const OVERVIEW_METRICS: MetricDef[] = [
    {key: "revenue", label: "Revenue", heading: "Revenue, BHD", perBranch: true, lowerIsBetter: false, changeInPoints: false, additive: true, decimals: 3, suffix: ""},
    {key: "orders", label: "Orders", heading: "Orders", perBranch: true, lowerIsBetter: false, changeInPoints: false, additive: true, decimals: 0, suffix: ""},
    {key: "avgOrder", label: "Avg order", heading: "Avg order, BHD", perBranch: true, lowerIsBetter: false, changeInPoints: false, additive: false, decimals: 3, suffix: ""},
    {key: "spoilage", label: "Spoilage", heading: "Spoilage at cost, BHD", perBranch: true, lowerIsBetter: true, changeInPoints: false, additive: true, decimals: 3, suffix: ""},
    {key: "foodCost", label: "Food cost %", heading: "Food cost, % of revenue", perBranch: false, lowerIsBetter: true, changeInPoints: true, additive: false, decimals: 1, suffix: "%"},
    {key: "netProfit", label: "Net profit", heading: "Net profit, BHD", perBranch: false, lowerIsBetter: false, changeInPoints: false, additive: false, decimals: 3, suffix: ""},
];

export function metricDef(key: OverviewMetric): MetricDef {
    return OVERVIEW_METRICS.find(m => m.key === key) ?? OVERVIEW_METRICS[0];
}

export type Change = {
    /** Signed size of the move: percent, or points for a percentage metric. */
    amount: number;
    direction: "up" | "down" | "flat";
    /** Whether the move is the good direction for this metric; null when flat. */
    good: boolean | null;
    inPoints: boolean;
};

export type OverviewCell = {
    period: string;
    /** Null when there is nothing to show (no orders to average, no P&L month). */
    value: number | null;
    /** Null when there is no earlier figure to compare with, or it was zero. */
    change: Change | null;
};

export type OverviewRow = {
    key: string;
    name: string;
    /** The bottom "All branches" row, or the single business-wide row. */
    summary: boolean;
    cells: OverviewCell[];
    /** Null for a metric whose months cannot be added up. Avg order shows the range's own average. */
    total: number | null;
    /** Percent of the business total; null where it means nothing. */
    share: number | null;
};

type Sums = { orders: number; grossRevenue: number; spoilage: number };

function sumsOf(cell: BranchMonthCell | undefined): Sums {
    return {orders: cell?.orders ?? 0, grossRevenue: cell?.grossRevenue ?? 0, spoilage: cell?.spoilage ?? 0};
}

function addSums(a: Sums, b: Sums): Sums {
    return {orders: a.orders + b.orders, grossRevenue: a.grossRevenue + b.grossRevenue, spoilage: a.spoilage + b.spoilage};
}

const ZERO: Sums = {orders: 0, grossRevenue: 0, spoilage: 0};

function valueOf(metric: OverviewMetric, sums: Sums): number | null {
    switch (metric) {
        case "revenue": return sums.grossRevenue;
        case "orders": return sums.orders;
        case "spoilage": return sums.spoilage;
        case "avgOrder": return sums.orders === 0 ? null : sums.grossRevenue / sums.orders;
        default: return null;
    }
}

/**
 * How {@code current} moved from {@code previous}. Null when either is missing or the earlier one is
 * zero: a rise from nothing has no percentage, and inventing one ("+100%", "new") reads as a claim.
 */
export function changeBetween(current: number | null, previous: number | null, def: MetricDef): Change | null {
    if (current === null || previous === null) return null;
    let amount: number;
    if (def.changeInPoints) {
        amount = current - previous;
    } else {
        if (previous === 0) return null;
        amount = ((current - previous) / Math.abs(previous)) * 100;
    }
    // Under a twentieth of a percent prints as 0.0, so call it flat rather than "▲ 0.0%".
    if (Math.abs(amount) < 0.05) return {amount: 0, direction: "flat", good: null, inPoints: def.changeInPoints};
    const up = amount > 0;
    return {amount, direction: up ? "up" : "down", good: def.lowerIsBetter ? !up : up, inPoints: def.changeInPoints};
}

/** One row per branch plus "All branches", each month compared with the month before it. */
export function branchRows(data: BranchMonthsResponse, metric: OverviewMetric): OverviewRow[] {
    const def = metricDef(metric);
    const monthCount = data.months.length;
    const allPrevious = data.branches.reduce((acc, b) => addSums(acc, sumsOf(b.previous)), ZERO);
    const allByMonth: Sums[] = data.months.map((_, i) =>
        data.branches.reduce((acc, b) => addSums(acc, sumsOf(b.months[i])), ZERO));
    const allRange = allByMonth.reduce(addSums, ZERO);
    const businessTotal = valueOf(metric, allRange);

    const build = (key: string, name: string, summary: boolean, previous: Sums, byMonth: Sums[]): OverviewRow => {
        const cells: OverviewCell[] = [];
        for (let i = 0; i < monthCount; i++) {
            const value = valueOf(metric, byMonth[i]);
            const before = valueOf(metric, i === 0 ? previous : byMonth[i - 1]);
            cells.push({period: data.months[i], value, change: changeBetween(value, before, def)});
        }
        const range = byMonth.reduce(addSums, ZERO);
        // Avg order is not additive, but the range's own average is the honest "total" for it.
        const total = def.additive || metric === "avgOrder" ? valueOf(metric, range) : null;
        const share = def.additive && total !== null && businessTotal !== null && businessTotal !== 0
            ? (total / businessTotal) * 100
            : null;
        return {key, name, summary, cells, total, share};
    };

    const rows = data.branches.map(b => build(
        b.branchId ?? "no-branch", b.branchName, false, sumsOf(b.previous), b.months.map(sumsOf)));
    rows.push(build("all", "All branches", true, allPrevious, allByMonth));
    return rows;
}

function pnlValue(metric: OverviewMetric, month: ProfitAndLoss | undefined): number | null {
    if (!month) return null;
    if (metric === "netProfit") return month.netProfit;
    if (metric === "foodCost") return month.grossRevenue === 0 ? null : (month.cogs / month.grossRevenue) * 100;
    return null;
}

/**
 * The single "Whole business" row for a figure that only exists in the accounts. The first month has
 * nothing before it to compare with unless the report happens to hold it.
 */
export function businessRow(months: string[], pnl: ProfitAndLoss[], metric: OverviewMetric): OverviewRow {
    const def = metricDef(metric);
    const byPeriod = new Map(pnl.map(m => [m.period, m]));
    const values = months.map(period => pnlValue(metric, byPeriod.get(period)));
    const cells = months.map((period, i) => ({
        period,
        value: values[i],
        change: i === 0 ? null : changeBetween(values[i], values[i - 1], def),
    }));
    const total = metric === "netProfit" && values.every(v => v !== null)
        ? values.reduce<number>((sum, v) => sum + (v ?? 0), 0)
        : null;
    return {key: "business", name: "Whole business", summary: true, cells, total, share: null};
}

export function formatMetric(value: number | null, def: MetricDef): string {
    if (value === null || Number.isNaN(value)) return "—";
    return value.toLocaleString("en-US", {minimumFractionDigits: def.decimals, maximumFractionDigits: def.decimals}) + def.suffix;
}

export function formatChange(change: Change | null): string {
    if (change === null) return "";
    if (change.direction === "flat") return change.inPoints ? "0.0 pt" : "0.0%";
    const arrow = change.direction === "up" ? "▲" : "▼";
    return `${arrow} ${Math.abs(change.amount).toFixed(1)}${change.inPoints ? " pt" : "%"}`;
}

function csvCell(text: string): string {
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The table as CSV: each month's value followed by its change from the month before. */
export function overviewCsv(rows: OverviewRow[], months: string[], def: MetricDef): string {
    const plain = (value: number | null): string => value === null ? "" : value.toFixed(def.decimals);
    const header = [def.heading, ...months.flatMap(m => [m, `${m} change`])];
    const withTotal = rows.some(r => r.total !== null);
    const withShare = rows.some(r => r.share !== null);
    if (withTotal) header.push(def.additive ? "Total" : "Average");
    if (withShare) header.push("Share %");
    const lines = rows.map(row => {
        const line = [row.name, ...row.cells.flatMap(c => [plain(c.value), formatChange(c.change)])];
        if (withTotal) line.push(plain(row.total));
        if (withShare) line.push(row.share === null ? "" : row.share.toFixed(1));
        return line;
    });
    return [header, ...lines].map(line => line.map(csvCell).join(",")).join("\n");
}
