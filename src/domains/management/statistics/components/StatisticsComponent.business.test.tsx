import {jest, describe, it, expect, beforeEach} from "@jest/globals";
import React from "react";
import {render, screen, waitFor} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {format, subMonths} from "date-fns";
import StatisticsComponent from "./StatisticsComponent";
import {StaffRoles} from "../../../auth/types";
import type {BranchMonthsResponse, BusinessStatsResponse} from "../types";

// The Business screen's data wiring: the overview comes from its own endpoint, and the full report
// is only fetched once something needs it. The report's cards have their own suites.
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
import {getBusinessBranchMonths, getBusinessStats, fetchDashboardStats} from "../../../../shared/api/management";

const mockBranchMonths = jest.mocked(getBusinessBranchMonths);
const mockBusinessStats = jest.mocked(getBusinessStats);
const mockFetchStatistics = jest.mocked(fetchStatistics);
const mockDashboard = jest.mocked(fetchDashboardStats);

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

function renderBusiness(role: StaffRoles = StaffRoles.OWNER): void {
    render(<StatisticsComponent onClose={jest.fn()} branchId="a" role={role} section="business"/>);
}

describe("StatisticsComponent — Business screen", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockBranchMonths.mockResolvedValue(overview);
        mockBusinessStats.mockResolvedValue(report);
    });

    it("opens on the overview for the last six months without fetching the full report or any Analytics feed", async () => {
        renderBusiness();

        await screen.findByTestId("overview-row-hidd");
        expect(mockBranchMonths).toHaveBeenCalledTimes(1);
        expect(mockBranchMonths).toHaveBeenCalledWith(fiveBack, thisMonth);
        expect(mockBusinessStats).not.toHaveBeenCalled();
        expect(mockFetchStatistics).not.toHaveBeenCalled();
        expect(mockDashboard).not.toHaveBeenCalled();
    });

    it("fetches the full report once, when a tab that reads it is first opened", async () => {
        renderBusiness();
        await screen.findByTestId("overview-row-hidd");

        await userEvent.click(screen.getByRole("tab", {name: "Profit & loss"}));
        // Still on its way rather than "could not be loaded".
        expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe("pnl");
        await waitFor(() => expect(mockBusinessStats).toHaveBeenCalledTimes(1));
        expect(mockBusinessStats).toHaveBeenCalledWith(fiveBack, thisMonth);
        await waitFor(() => expect(screen.getByTestId("business-tab").getAttribute("data-loading")).toBe("false"));

        await userEvent.click(screen.getByRole("tab", {name: "Expenses"}));
        expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe("expenses");
        await userEvent.click(screen.getByRole("tab", {name: "Overview"}));
        await userEvent.click(screen.getByRole("tab", {name: "Channels & fees"}));
        expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe("channels");
        expect(mockBusinessStats).toHaveBeenCalledTimes(1);
    });

    it("never shows the report as failed before it has been asked for", async () => {
        let release: (value: BusinessStatsResponse) => void = () => undefined;
        mockBusinessStats.mockReturnValue(new Promise(resolve => { release = resolve; }));
        renderBusiness();
        await screen.findByTestId("overview-row-hidd");

        await userEvent.click(screen.getByRole("tab", {name: "Key metrics"}));

        expect(screen.getByTestId("business-tab").getAttribute("data-loading")).toBe("true");
        release(report);
        await waitFor(() => expect(screen.getByTestId("business-tab").getAttribute("data-loading")).toBe("false"));
    });

    it("fetches the full report when the overview is asked for a figure only the accounts have", async () => {
        renderBusiness();
        await screen.findByTestId("overview-row-hidd");

        await userEvent.click(screen.getByRole("radio", {name: "Net profit"}));

        await waitFor(() => expect(mockBusinessStats).toHaveBeenCalledTimes(1));
        expect(await screen.findByTestId("overview-row-business")).toBeTruthy();
        expect(screen.getByTestId("overview-business-wide-note")).toBeTruthy();
    });

    it("makes no Business request at all for a manager who asks for Business", async () => {
        renderBusiness(StaffRoles.MANAGER);

        expect(screen.getByRole("heading", {name: "Analytics"})).toBeTruthy();
        await waitFor(() => expect(mockFetchStatistics).toHaveBeenCalled());
        expect(mockBranchMonths).not.toHaveBeenCalled();
        expect(mockBusinessStats).not.toHaveBeenCalled();
    });
});
