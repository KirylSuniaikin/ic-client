import {jest, describe, it, expect, beforeEach} from "@jest/globals";
import React from "react";
import {render, screen, waitFor} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {format, subMonths} from "date-fns";
import StatisticsComponent from "./StatisticsComponent";
import {StaffRoles} from "../../../auth/types";
import type {BranchMonthsResponse, BusinessStatsResponse} from "../types";

// The Business tab's data wiring: nothing loads until the tab is opened; then the overview comes
// from its own endpoint and the report's cards sit under it. The cards have their own suites.
jest.mock("./business/BusinessTab", () => ({
    __esModule: true,
    default: ({view, loading}: {view?: string; loading: boolean}) =>
        <div data-testid="business-tab" data-view={view} data-loading={String(loading)}/>,
}));
jest.mock("./tabs/PerformanceTab", () => ({PerformanceTab: () => null}));
jest.mock("./tabs/DeliveryTab", () => ({DeliveryTab: () => null}));
jest.mock("./PrepPlanTable", () => ({__esModule: true, default: () => null}));
jest.mock("./DoughUsageTable", () => ({DoughUsageTable: () => null}));
jest.mock("../../consumption/components/ConsumptionStatistics", () => ({ConsumptionStatistics: () => null}));
jest.mock("../../consumption/components/VendorSpendCard", () => ({VendorSpendCard: () => null}));
jest.mock("./ProductsTable", () => ({ProductsTable: () => null}));
jest.mock("../../shift/components/StaffSummaryContent", () => ({StaffSummaryContent: () => null}));
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/public");

import {fetchStatistics} from "../../../../shared/api/public";
import {getBusinessBranchMonths, getBusinessStats} from "../../../../shared/api/management";

const mockBranchMonths = jest.mocked(getBusinessBranchMonths);
const mockBusinessStats = jest.mocked(getBusinessStats);
const mockFetchStatistics = jest.mocked(fetchStatistics);

const thisMonth = format(new Date(), "yyyy-MM");
const fiveBack = format(subMonths(new Date(), 5), "yyyy-MM");

const overview: BranchMonthsResponse = {
    months: [thisMonth],
    previousMonth: format(subMonths(new Date(), 1), "yyyy-MM"),
    branches: [{
        branchId: "hidd", branchName: "Hidd",
        previous: {period: "p", orders: 10, grossRevenue: 100, spoilage: 0},
        months: [{period: thisMonth, orders: 12, grossRevenue: 120, spoilage: 0}],
    }],
    allTime: {orders: 1, grossRevenue: 1, since: null},
};

const report = {profitAndLoss: [{period: thisMonth, grossRevenue: 100, cogs: 30, netProfit: 9}]} as unknown as BusinessStatsResponse;

async function renderBusiness(role: StaffRoles = StaffRoles.OWNER): Promise<void> {
    render(<StatisticsComponent onClose={jest.fn()} branchId="a" role={role}/>);
    await userEvent.click(screen.getByRole("tab", {name: "Business"}));
}

describe("StatisticsComponent — Business tab", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockBranchMonths.mockResolvedValue(overview);
        mockBusinessStats.mockResolvedValue(report);
    });

    it("keeps one Statistics screen with the same tab strip", () => {
        render(<StatisticsComponent onClose={jest.fn()} branchId="a" role={StaffRoles.OWNER}/>);

        expect(screen.getByRole("heading", {name: "Statistics"})).toBeTruthy();
        expect(screen.getAllByRole("tab").map(t => t.textContent))
            .toEqual(["Dashboard", "Business", "Delivery", "Consumption", "Pricing", "Reports", "Shifts"]);
    });

    it("loads nothing for Business until the tab is opened", async () => {
        render(<StatisticsComponent onClose={jest.fn()} branchId="a" role={StaffRoles.OWNER}/>);

        await waitFor(() => expect(mockFetchStatistics).toHaveBeenCalled());
        expect(mockBranchMonths).not.toHaveBeenCalled();
        expect(mockBusinessStats).not.toHaveBeenCalled();
    });

    it("opens on the overview for the last six months, with no old cards under it and no full report yet", async () => {
        await renderBusiness();

        await screen.findByTestId("overview-row-hidd");
        expect(mockBranchMonths).toHaveBeenCalledTimes(1);
        expect(mockBranchMonths).toHaveBeenCalledWith(fiveBack, thisMonth);
        expect(screen.queryByTestId("business-tab")).toBeNull();
        expect(mockBusinessStats).not.toHaveBeenCalled();
        expect(screen.getAllByRole("tablist")[1].textContent)
            .toBe("OverviewKey metricsProfit & lossExpensesFood costSpoilageChannels & fees");
    });

    it("shows each part of the report in its own section, fetching the report once", async () => {
        await renderBusiness();
        await screen.findByTestId("overview-row-hidd");

        await userEvent.click(screen.getByRole("tab", {name: "Profit & loss"}));
        expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe("pnl");
        await waitFor(() => expect(mockBusinessStats).toHaveBeenCalledWith(fiveBack, thisMonth));
        await waitFor(() => expect(screen.getByTestId("business-tab").getAttribute("data-loading")).toBe("false"));
        expect(screen.queryByTestId("overview-row-hidd")).toBeNull();

        for (const [name, view] of [["Key metrics", "keyMetrics"], ["Expenses", "expenses"], ["Food cost", "foodCost"],
            ["Spoilage", "spoilage"], ["Channels & fees", "channels"]]) {
            await userEvent.click(screen.getByRole("tab", {name}));
            expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe(view);
        }
        await userEvent.click(screen.getByRole("tab", {name: "Pricing"}));
        await userEvent.click(screen.getByRole("tab", {name: "Business"}));
        expect(mockBusinessStats).toHaveBeenCalledTimes(1);
        expect(mockBranchMonths).toHaveBeenCalledTimes(1);
    });

    it("shows a section as loading, never as failed, before the report's first answer", async () => {
        mockBusinessStats.mockReturnValue(new Promise(() => undefined));
        await renderBusiness();
        await userEvent.click(screen.getByRole("tab", {name: "Key metrics"}));

        expect(screen.getByTestId("business-tab").getAttribute("data-loading")).toBe("true");
    });

    it("answers food cost and net profit from the report as one Whole business row", async () => {
        await renderBusiness();
        await screen.findByTestId("overview-row-hidd");

        await userEvent.click(screen.getByRole("radio", {name: "Net profit"}));

        await waitFor(() => expect(mockBusinessStats).toHaveBeenCalledTimes(1));
        expect(await screen.findByTestId("overview-row-business")).toBeTruthy();
        expect(screen.getByTestId("overview-business-wide-note")).toBeTruthy();
    });

    it("makes no Business request for a manager, who has no Business tab", async () => {
        render(<StatisticsComponent onClose={jest.fn()} branchId="a" role={StaffRoles.MANAGER}/>);

        await waitFor(() => expect(mockFetchStatistics).toHaveBeenCalled());
        expect(screen.queryByRole("tab", {name: "Business"})).toBeNull();
        expect(mockBranchMonths).not.toHaveBeenCalled();
        expect(mockBusinessStats).not.toHaveBeenCalled();
    });
});
