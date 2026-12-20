import {jest, describe, it, expect} from "@jest/globals";
import React from "react";
import {fireEvent, render, screen, within} from "@testing-library/react";
import BranchMonthsOverview from "./BranchMonthsOverview";
import type {BranchMonthsResponse, ProfitAndLoss} from "../../types";

const cell = (period: string, orders: number, grossRevenue: number, spoilage = 0) =>
    ({period, orders, grossRevenue, spoilage});

const data: BranchMonthsResponse = {
    months: ["2026-11", "2026-12"],
    previousMonth: "2026-10",
    branches: [
        {branchId: "hidd", branchName: "Hidd", previous: cell("2026-10", 100, 1000, 20), months: [cell("2026-11", 110, 1100, 10), cell("2026-12", 99, 990, 30)]},
        {branchId: "riffa", branchName: "Riffa", previous: cell("2026-10", 0, 0), months: [cell("2026-11", 50, 400), cell("2026-12", 50, 400)]},
    ],
    allTime: {orders: 5000, grossRevenue: 40000, since: "2024-03-02"},
};

const pnl = [
    {period: "2026-11", grossRevenue: 1000, cogs: 316, netProfit: 120},
    {period: "2026-12", grossRevenue: 1000, cogs: 310, netProfit: 150},
] as unknown as ProfitAndLoss[];

function renderOverview(overrides: Partial<React.ComponentProps<typeof BranchMonthsOverview>> = {}) {
    const onMetricChange = jest.fn();
    render(
        <BranchMonthsOverview
            data={data} loading={false} failed={false} metric="revenue" onMetricChange={onMetricChange}
            profitAndLoss={null} profitAndLossLoading={false} {...overrides}
        />
    );
    return onMetricChange;
}

const change = (row: string, period: string): HTMLElement => screen.getByTestId(`overview-change-${row}-${period}`);

describe("BranchMonthsOverview", () => {
    it("shows the all-time tiles above the table", () => {
        renderOverview();

        expect(screen.getByText("40,000.000 BHD")).toBeTruthy();
        expect(screen.getByText("5,000")).toBeTruthy();
        expect(screen.getByText("8.000 BHD")).toBeTruthy();
        expect(screen.getByText("Mar 2024")).toBeTruthy();
    });

    it("lists every branch by month with its change from the month before, then All branches", () => {
        renderOverview();

        const table = screen.getByRole("table", {name: "Revenue, BHD"});
        expect(within(table).getAllByRole("columnheader").map(h => h.textContent))
            .toEqual(["Revenue, BHD", "Nov 26", "Dec 26", "Total", "Share"]);
        expect(within(table).getAllByRole("row").slice(1).map(r => r.querySelector("td")?.textContent))
            .toEqual(["Hidd", "Riffa", "All branches"]);
        expect(within(screen.getByTestId("overview-row-hidd")).getByText("1,100.000")).toBeTruthy();
        expect(change("hidd", "2026-11").textContent).toBe("▲ 10.0%");
        expect(change("hidd", "2026-12").textContent).toBe("▼ 10.0%");
        // Nothing the month before: no percentage is claimed.
        expect(change("riffa", "2026-11").textContent).toBe("");
        expect(change("all", "2026-11").textContent).toBe("▲ 50.0%");
    });

    it("colours a rise green and a fall red, and the other way round for spoilage", () => {
        renderOverview();
        expect(change("hidd", "2026-11").style.color || getComputedStyle(change("hidd", "2026-11")).color).toBe("rgb(22, 101, 52)");
        expect(getComputedStyle(change("hidd", "2026-12")).color).toBe("rgb(180, 35, 24)");
    });

    it("treats a spoilage drop as good", () => {
        renderOverview({metric: "spoilage"});

        expect(change("hidd", "2026-11").textContent).toBe("▼ 50.0%");
        expect(getComputedStyle(change("hidd", "2026-11")).color).toBe("rgb(22, 101, 52)");
        expect(getComputedStyle(change("hidd", "2026-12")).color).toBe("rgb(180, 35, 24)");
    });

    it("switches the figure from the picker", () => {
        const onMetricChange = renderOverview();

        expect(screen.getByRole("radio", {name: "Revenue"}).getAttribute("aria-checked")).toBe("true");
        fireEvent.click(screen.getByRole("radio", {name: "Orders"}));
        expect(onMetricChange).toHaveBeenCalledWith("orders");
        expect(screen.getAllByRole("radio").map(r => r.textContent))
            .toEqual(["Revenue", "Orders", "Avg order", "Spoilage", "Food cost %", "Net profit"]);
    });

    it("shows one Whole business row for food cost, in points, and says it is not split by branch", () => {
        renderOverview({metric: "foodCost", profitAndLoss: pnl});

        const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
        expect(rows).toHaveLength(1);
        expect(rows[0].querySelector("td")?.textContent).toBe("Whole business");
        expect(within(rows[0]).getByText("31.6%")).toBeTruthy();
        expect(change("business", "2026-12").textContent).toBe("▼ 0.6 pt");
        expect(screen.getByTestId("overview-business-wide-note").textContent).toContain("Not split by branch");
        expect(screen.queryByRole("columnheader", {name: "Share"})).toBeNull();
    });

    it("waits with a skeleton while the profit statement loads, and says so when it cannot", () => {
        const {unmount} = render(
            <BranchMonthsOverview data={data} loading={false} failed={false} metric="netProfit"
                                  onMetricChange={jest.fn()} profitAndLoss={null} profitAndLossLoading/>
        );
        expect(screen.queryByRole("table")).toBeNull();
        expect(screen.queryByTestId("business-overview-error")).toBeNull();
        unmount();

        renderOverview({metric: "netProfit", profitAndLoss: null, profitAndLossLoading: false});
        expect(screen.getByTestId("business-overview-error").textContent).toBe("The profit statement could not be loaded.");
    });

    it("says the overview could not be loaded when the request failed", () => {
        renderOverview({data: null, failed: true});

        expect(screen.getByTestId("business-overview-error").textContent).toBe("The overview could not be loaded.");
        expect(screen.queryByRole("button", {name: "Download Overview"})).toBeNull();
    });

    it("offers the table as a download", () => {
        renderOverview();

        expect(screen.getByRole("button", {name: "Download Overview"})).toBeTruthy();
    });
});
