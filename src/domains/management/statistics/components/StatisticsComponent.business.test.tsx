import {jest, describe, it, expect, beforeEach, afterEach} from "@jest/globals";
import React from "react";
import {render, screen, waitFor, within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {format, subMonths} from "date-fns";
import StatisticsComponent from "./StatisticsComponent";
import {ManagementBranchScopeProvider} from "../../_shared/context/ManagementBranchScope";
import type {IBranch} from "../../inventory/types";
import {StaffRoles} from "../../../auth/types";
import type {BranchMonthsResponse, BusinessStatsResponse} from "../types";

// The Analytics tab's wiring (still "Business" inside): nothing loads until the tab is opened; one
// switcher on the date row picks a figure for the branch table or a report card; the full report
// loads only for a pick that reads it, Overview (what the tab opens on) included. The cards have their own suites.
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
jest.mock("../../discipline/utils/downloadBlob");
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/public");

import {fetchStatistics} from "../../../../shared/api/public";
import {
    dismissNotice, downloadBusinessSheet, getBusinessBranchMonths, getBusinessStats, getNoticeDismissals,
} from "../../../../shared/api/management";
import {downloadBlob} from "../../discipline/utils/downloadBlob";

const mockBranchMonths = jest.mocked(getBusinessBranchMonths);
const mockBusinessStats = jest.mocked(getBusinessStats);
const mockDismissals = jest.mocked(getNoticeDismissals);
const mockFetchStatistics = jest.mocked(fetchStatistics);

const branchA: IBranch = {id: "a", externalId: "ext-a", branchNo: 1, branchName: "Branch A", locale: "en", latitude: null, longitude: null};
const branchB: IBranch = {id: "b", externalId: "ext-b", branchNo: 2, branchName: "Branch B", locale: "en", latitude: null, longitude: null};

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

const report = {
    profitAndLoss: [{period: thisMonth, grossRevenue: 100, cogs: 30, netProfit: 9}],
    notices: ["60 write-off lines in this period could not be costed, so the write-off totals are understated."],
} as unknown as BusinessStatsResponse;

const TABLE_PILLS = ["Revenue", "Orders", "Avg order", "Spoilage", "Food cost %", "Net profit"];
const CARD_PILLS: [string, string][] = [
    ["KPI", "keyMetrics"], ["Profit & loss", "pnl"], ["Expenses", "expenses"], ["Channels & fees", "channels"],
];

// A card that is not a BusinessTab view: it reads get_statistics, so it never wakes the report.
const ALL_TIME_PILL = "All-time stats";
const ALL_PILLS = ["Overview", ...TABLE_PILLS, ...CARD_PILLS.map(([name]) => name), ALL_TIME_PILL];

async function renderAnalytics(role: StaffRoles = StaffRoles.OWNER): Promise<void> {
    render(<StatisticsComponent onClose={jest.fn()} branchId="a" role={role}/>);
    await userEvent.click(screen.getByRole("tab", {name: "Analytics"}));
}

/** The tab on its branch table: Overview is what it opens on, so Revenue has to be picked. */
async function renderBranchTable(): Promise<void> {
    await renderAnalytics();
    await userEvent.click(pill("Revenue"));
    await screen.findByTestId("overview-row-hidd");
}

function pill(name: string): HTMLElement {
    return within(screen.getByRole("group", {name: "What to show"})).getByRole("button", {name});
}

function stubViewportAsPhone(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches, media: query, onchange: null,
            addListener: jest.fn(), removeListener: jest.fn(),
            addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
        }),
    });
}

describe("StatisticsComponent — Analytics tab", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockBranchMonths.mockResolvedValue(overview);
        mockBusinessStats.mockResolvedValue(report);
        mockDismissals.mockResolvedValue([]);
    });

    it("names the tab Analytics in the one Statistics tab strip", () => {
        render(<StatisticsComponent onClose={jest.fn()} branchId="a" role={StaffRoles.OWNER}/>);

        expect(screen.getByRole("heading", {name: "Statistics"})).toBeTruthy();
        expect(screen.getAllByRole("tab").map(t => t.textContent))
            .toEqual(["Dashboard", "Analytics", "Delivery", "Consumption", "Pricing", "Reports", "Shifts"]);
    });

    it("loads nothing for Analytics until the tab is opened", async () => {
        render(<StatisticsComponent onClose={jest.fn()} branchId="a" role={StaffRoles.OWNER}/>);

        await waitFor(() => expect(mockFetchStatistics).toHaveBeenCalled());
        expect(mockBranchMonths).not.toHaveBeenCalled();
        expect(mockBusinessStats).not.toHaveBeenCalled();
        expect(mockDismissals).not.toHaveBeenCalled();
    });

    it("opens on Overview for the last six months, with one switcher on the date row and no second tab row", async () => {
        await renderAnalytics();

        await waitFor(() => expect(screen.getByTestId("business-tab").getAttribute("data-loading")).toBe("false"));
        expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe("overview");
        expect(screen.queryByTestId("business-overview")).toBeNull();
        expect(mockBusinessStats).toHaveBeenCalledTimes(1);
        expect(mockBusinessStats).toHaveBeenCalledWith(fiveBack, thisMonth);
        expect(mockBranchMonths).toHaveBeenCalledTimes(1);
        expect(mockBranchMonths).toHaveBeenCalledWith(fiveBack, thisMonth);
        expect(screen.getAllByRole("tablist")).toHaveLength(1);
        expect(screen.queryByRole("radiogroup")).toBeNull();

        const group = screen.getByRole("group", {name: "What to show"});
        expect(within(group).getAllByRole("button").map(b => b.getAttribute("aria-label")))
            .toEqual(ALL_PILLS);
        expect(pill("Overview").getAttribute("aria-pressed")).toBe("true");
        // On the same row as the month range, to its right.
        const dateButton = screen.getByRole("button", {name: /—/});
        expect(dateButton.parentElement).toBe(group.parentElement);
        expect(dateButton.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows the branch table for Revenue, with no card under it", async () => {
        await renderBranchTable();

        expect(screen.getByRole("table", {name: "Revenue, BHD"})).toBeTruthy();
        expect(screen.queryByTestId("business-tab")).toBeNull();
    });

    it("answers orders and avg order from the branch table alone, without fetching anything more", async () => {
        await renderBranchTable();

        await userEvent.click(pill("Orders"));
        expect(screen.getByRole("table", {name: "Orders"})).toBeTruthy();
        expect(pill("Orders").getAttribute("aria-pressed")).toBe("true");
        await userEvent.click(pill("Avg order"));
        expect(screen.getByRole("table", {name: "Avg order, BHD"})).toBeTruthy();

        expect(screen.queryByTestId("business-tab")).toBeNull();
        expect(mockBusinessStats).toHaveBeenCalledTimes(1);
        expect(mockBranchMonths).toHaveBeenCalledTimes(1);
    });

    it("shows the Spoilage card under the spoilage table", async () => {
        await renderBranchTable();

        await userEvent.click(pill("Spoilage"));

        expect(screen.getByRole("table", {name: "Spoilage at cost, BHD"})).toBeTruthy();
        expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe("spoilage");
        await waitFor(() => expect(mockBusinessStats).toHaveBeenCalledWith(fiveBack, thisMonth));
    });

    it("shows the Food cost card under the food cost table", async () => {
        await renderBranchTable();

        await userEvent.click(pill("Food cost %"));

        expect(await screen.findByTestId("overview-row-business")).toBeTruthy();
        expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe("foodCost");
        expect(mockBusinessStats).toHaveBeenCalledTimes(1);
    });

    it("answers net profit from the report as one Whole business row, with no card under it", async () => {
        await renderBranchTable();

        await userEvent.click(pill("Net profit"));

        await waitFor(() => expect(mockBusinessStats).toHaveBeenCalledTimes(1));
        expect(await screen.findByTestId("overview-row-business")).toBeTruthy();
        expect(screen.getByTestId("overview-business-wide-note")).toBeTruthy();
        expect(screen.queryByTestId("business-tab")).toBeNull();
    });

    it("shows the all-time stats card without fetching the monthly report again", async () => {
        await renderBranchTable();

        await userEvent.click(pill(ALL_TIME_PILL));

        expect(await screen.findByText("Global Stats")).toBeTruthy();
        expect(screen.queryByTestId("business-tab")).toBeNull();
        expect(screen.queryByTestId("business-overview")).toBeNull();
        expect(mockBusinessStats).toHaveBeenCalledTimes(1);
    });

    it("offers the multi-select branch picker for the all-time card only", async () => {
        render(
            <ManagementBranchScopeProvider branches={[branchA, branchB]} homeBranch={branchA}>
                <StatisticsComponent onClose={jest.fn()} branchId="a" role={StaffRoles.OWNER}/>
            </ManagementBranchScopeProvider>
        );
        await userEvent.click(screen.getByRole("tab", {name: "Analytics"}));
        await userEvent.click(pill("Revenue"));
        await screen.findByTestId("overview-row-hidd");

        // The branch table has a row per branch already: a picker would only hide rows by default.
        expect(screen.queryByRole("combobox")).toBeNull();
        await userEvent.click(pill(ALL_TIME_PILL));
        await userEvent.click(screen.getByRole("combobox"));
        expect(screen.getAllByRole("checkbox")).toHaveLength(2);
        await userEvent.keyboard("{Escape}");
        // P&L is the whole business: a picker here would claim to scope what it cannot.
        await userEvent.click(pill("Profit & loss"));
        expect(screen.queryByRole("combobox")).toBeNull();
    });

    it("shows each report card full width in place of the table, fetching the report once", async () => {
        await renderBranchTable();

        for (const [name, view] of CARD_PILLS) {
            await userEvent.click(pill(name));
            expect(pill(name).getAttribute("aria-pressed")).toBe("true");
            expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe(view);
            expect(screen.queryByTestId("business-overview")).toBeNull();
            // The download stays, right-aligned above the card.
            expect(screen.getByRole("button", {name: "Download Analytics as Excel"})).toBeTruthy();
        }
        await waitFor(() => expect(screen.getByTestId("business-tab").getAttribute("data-loading")).toBe("false"));

        await userEvent.click(screen.getByRole("tab", {name: "Pricing"}));
        await userEvent.click(screen.getByRole("tab", {name: "Analytics"}));
        expect(mockBusinessStats).toHaveBeenCalledTimes(1);
        expect(mockBranchMonths).toHaveBeenCalledTimes(1);
    });

    it("shows a card as loading, never as failed, before the report's first answer", async () => {
        mockBusinessStats.mockReturnValue(new Promise(() => undefined));
        await renderAnalytics();
        await userEvent.click(pill("KPI"));

        expect(screen.getByTestId("business-tab").getAttribute("data-loading")).toBe("true");
    });

    it("shows the report's notices above the view once the report and the hidden list have loaded", async () => {
        await renderAnalytics();

        expect(await screen.findByText(/60 write-off lines/)).toBeTruthy();
        expect(mockDismissals).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("button", {name: "Hide this note for all owners"})).toBeTruthy();
    });

    it("hides a notice by the server's key when the report sends noticeDetails", async () => {
        mockBusinessStats.mockResolvedValue({
            ...report,
            noticeDetails: [{key: "write-offs-uncosted", count: 60, text: report.notices[0]}],
        });
        jest.mocked(dismissNotice).mockResolvedValue(undefined);
        await renderAnalytics();
        await userEvent.click(pill("KPI"));

        await userEvent.click(await screen.findByRole("button", {name: "Hide this note for all owners"}));

        expect(dismissNotice).toHaveBeenCalledWith("write-offs-uncosted", 60);
        expect(screen.queryByText(/60 write-off lines/)).toBeNull();
    });

    it("downloads the selected range as one Excel workbook", async () => {
        const blob = new Blob(["PK"]);
        jest.mocked(downloadBusinessSheet).mockResolvedValue({blob, filename: "server-name.xlsx"});
        await renderBranchTable();

        await userEvent.click(screen.getByRole("button", {name: "Download Analytics as Excel"}));

        await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(blob, `IC-Pizza-Analytics-${fiveBack}-${thisMonth}.xlsx`));
        // No sections: the server sends every sheet.
        expect(downloadBusinessSheet).toHaveBeenCalledWith(fiveBack, thisMonth);
        expect(jest.mocked(downloadBusinessSheet).mock.calls[0]).toHaveLength(2);
    });

    it("makes no Analytics request for a manager, who has no Analytics tab", async () => {
        render(<StatisticsComponent onClose={jest.fn()} branchId="a" role={StaffRoles.MANAGER}/>);

        await waitFor(() => expect(mockFetchStatistics).toHaveBeenCalled());
        expect(screen.queryByRole("tab", {name: "Analytics"})).toBeNull();
        expect(mockBranchMonths).not.toHaveBeenCalled();
        expect(mockBusinessStats).not.toHaveBeenCalled();
        expect(mockDismissals).not.toHaveBeenCalled();
    });

    describe("on a phone", () => {
        beforeEach(() => stubViewportAsPhone(true));
        afterEach(() => Reflect.deleteProperty(window, "matchMedia"));

        it("folds the switcher into one dark dropdown beside the dates, with two labelled groups", async () => {
            await renderAnalytics();

            expect(screen.queryByRole("group", {name: "What to show"})).toBeNull();
            const trigger = screen.getByRole("button", {name: /^Showing Overview/});
            expect(trigger.textContent).toBe("Overview");
            expect(getComputedStyle(trigger).height).toBe("44px");
            expect(trigger.parentElement).toBe(screen.getByRole("button", {name: /—/}).parentElement);

            await userEvent.click(trigger);
            const menu = screen.getByRole("menu", {name: "What to show"});
            expect(within(menu).getByText("By branch")).toBeTruthy();
            expect(within(menu).getByText("Reports")).toBeTruthy();
            const items = within(menu).getAllByRole("menuitemradio");
            expect(items.map(i => i.textContent))
                .toEqual(ALL_PILLS);
            expect(items.filter(i => i.getAttribute("aria-checked") === "true").map(i => i.textContent)).toEqual(["Overview"]);
            items.forEach(i => expect(getComputedStyle(i).minHeight).toBe("44px"));

            await userEvent.click(within(menu).getByRole("menuitemradio", {name: "Profit & loss"}));

            await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
            expect(screen.getByTestId("business-tab").getAttribute("data-view")).toBe("pnl");
            expect(screen.getByRole("button", {name: /^Showing Profit & loss/}).textContent).toBe("Profit & loss");
            await waitFor(() => expect(mockBusinessStats).toHaveBeenCalledTimes(1));
        });

        it("ticks the current pick when the menu reopens", async () => {
            await renderAnalytics();

            await userEvent.click(screen.getByRole("button", {name: /^Showing Overview/}));
            await userEvent.click(screen.getByRole("menuitemradio", {name: "Orders"}));
            await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
            await userEvent.click(screen.getByRole("button", {name: /^Showing Orders/}));

            expect(screen.getByRole("menuitemradio", {name: "Orders"}).getAttribute("aria-checked")).toBe("true");
            expect(screen.getByRole("menuitemradio", {name: "Overview"}).getAttribute("aria-checked")).toBe("false");
        });
    });
});
