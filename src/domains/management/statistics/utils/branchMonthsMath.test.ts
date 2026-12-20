import {describe, it, expect} from "@jest/globals";
import {
    branchRows, businessRow, changeBetween, formatChange, formatMetric, metricDef, overviewCsv,
} from "./branchMonthsMath";
import type {BranchMonthsResponse, ProfitAndLoss} from "../types";

const cell = (period: string, orders: number, grossRevenue: number, spoilage = 0) =>
    ({period, orders, grossRevenue, spoilage});

const data: BranchMonthsResponse = {
    months: ["2026-11", "2026-12"],
    previousMonth: "2026-10",
    branches: [
        {
            branchId: "hidd", branchName: "Hidd",
            previous: cell("2026-10", 100, 1000, 20),
            months: [cell("2026-11", 110, 1100, 10), cell("2026-12", 99, 1210, 10)],
        },
        {
            branchId: "riffa", branchName: "Riffa",
            previous: cell("2026-10", 0, 0, 0),
            months: [cell("2026-11", 50, 400, 5), cell("2026-12", 50, 400, 0)],
        },
    ],
    allTime: {orders: 5000, grossRevenue: 40000, since: "2024-03-02"},
};

describe("changeBetween", () => {
    it("is a percentage of the earlier figure, good when it rises", () => {
        const change = changeBetween(1100, 1000, metricDef("revenue"));
        expect(change).toEqual({amount: 10, direction: "up", good: true, inPoints: false});
        expect(formatChange(change)).toBe("▲ 10.0%");
    });

    it("calls a drop good for spoilage and food cost", () => {
        expect(changeBetween(10, 20, metricDef("spoilage"))?.good).toBe(true);
        expect(changeBetween(30, 20, metricDef("spoilage"))?.good).toBe(false);
    });

    it("moves a percentage metric in points, not percent", () => {
        const change = changeBetween(31, 31.6, metricDef("foodCost"));
        expect(formatChange(change)).toBe("▼ 0.6 pt");
        expect(change?.good).toBe(true);
    });

    it("has no change from nothing, and none without both figures", () => {
        expect(changeBetween(400, 0, metricDef("revenue"))).toBeNull();
        expect(changeBetween(null, 100, metricDef("avgOrder"))).toBeNull();
        expect(changeBetween(100, null, metricDef("avgOrder"))).toBeNull();
        expect(formatChange(null)).toBe("");
    });

    it("is flat under a twentieth of a percent", () => {
        const change = changeBetween(1000.2, 1000, metricDef("revenue"));
        expect(change?.direction).toBe("flat");
        expect(change?.good).toBeNull();
        expect(formatChange(change)).toBe("0.0%");
    });
});

describe("branchRows", () => {
    it("compares each month with the one before it for the same branch, the first with the month before the range", () => {
        const [hidd] = branchRows(data, "revenue");

        expect(hidd.cells.map(c => c.value)).toEqual([1100, 1210]);
        expect(hidd.cells.map(c => formatChange(c.change))).toEqual(["▲ 10.0%", "▲ 10.0%"]);
        expect(hidd.total).toBe(2310);
    });

    it("adds the branches up in a last All branches row and compares it month to month too", () => {
        const rows = branchRows(data, "revenue");
        const all = rows[rows.length - 1];

        expect(all.name).toBe("All branches");
        expect(all.summary).toBe(true);
        expect(all.cells.map(c => c.value)).toEqual([1500, 1610]);
        // Oct was 1000 for all branches, so Nov is +50%.
        expect(formatChange(all.cells[0].change)).toBe("▲ 50.0%");
        expect(all.total).toBe(3110);
        expect(Math.round(rows[0].share ?? 0)).toBe(74);
        expect(all.share).toBe(100);
    });

    it("shows no change for a branch that had nothing the month before", () => {
        const riffa = branchRows(data, "revenue")[1];

        expect(riffa.cells[0].change).toBeNull();
        expect(riffa.cells[1].change?.direction).toBe("flat");
    });

    it("averages the order value over the orders, with the range's average in place of a total and no share", () => {
        const rows = branchRows(data, "avgOrder");

        expect(rows[0].cells.map(c => c.value)).toEqual([10, 1210 / 99]);
        expect(rows[0].total).toBeCloseTo(2310 / 209);
        expect(rows[0].share).toBeNull();
        // All branches, Nov: 1500 / 160.
        expect(rows[2].cells[0].value).toBeCloseTo(9.375);
    });

    it("has no average for a month with no orders", () => {
        const empty: BranchMonthsResponse = {
            ...data,
            branches: [{branchId: "x", branchName: "X", previous: cell("2026-10", 0, 0), months: [cell("2026-11", 0, 0), cell("2026-12", 2, 10)]}],
        };

        const [row] = branchRows(empty, "avgOrder");
        expect(row.cells[0].value).toBeNull();
        expect(formatMetric(row.cells[0].value, metricDef("avgOrder"))).toBe("—");
        expect(row.cells[1].change).toBeNull();
    });

    it("counts spoilage with a drop as the good direction", () => {
        const [hidd] = branchRows(data, "spoilage");

        expect(formatChange(hidd.cells[0].change)).toBe("▼ 50.0%");
        expect(hidd.cells[0].change?.good).toBe(true);
    });
});

describe("businessRow", () => {
    const pnl = [
        {period: "2026-11", grossRevenue: 1000, cogs: 316, netProfit: 120},
        {period: "2026-12", grossRevenue: 1000, cogs: 310, netProfit: 150},
    ] as unknown as ProfitAndLoss[];

    it("is one Whole business row with food cost as a share of revenue, moving in points", () => {
        const row = businessRow(data.months, pnl, "foodCost");

        expect(row.name).toBe("Whole business");
        expect(row.cells.map(c => formatMetric(c.value, metricDef("foodCost")))).toEqual(["31.6%", "31.0%"]);
        expect(row.cells[0].change).toBeNull();
        expect(formatChange(row.cells[1].change)).toBe("▼ 0.6 pt");
        expect(row.total).toBeNull();
    });

    it("totals net profit over the range and leaves a missing month empty", () => {
        expect(businessRow(data.months, pnl, "netProfit").total).toBe(270);

        const partial = businessRow(data.months, pnl.slice(1), "netProfit");
        expect(partial.cells[0].value).toBeNull();
        expect(partial.total).toBeNull();
    });
});

describe("overviewCsv", () => {
    it("writes each month's value and its change, then the total and share", () => {
        const csv = overviewCsv(branchRows(data, "revenue"), data.months, metricDef("revenue"));
        const lines = csv.split("\n");

        expect(lines[0]).toBe('"Revenue, BHD",2026-11,2026-11 change,2026-12,2026-12 change,Total,Share %');
        expect(lines[1]).toBe("Hidd,1100.000,▲ 10.0%,1210.000,▲ 10.0%,2310.000,74.3");
        expect(lines[3].startsWith("All branches,1500.000,▲ 50.0%")).toBe(true);
    });
});
