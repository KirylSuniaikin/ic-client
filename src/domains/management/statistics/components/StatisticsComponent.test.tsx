import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StatisticsComponent from "./StatisticsComponent";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { StaffRoles } from "../../../auth/types";
import { formatStatDate } from "./performance/statsFormat";
import type { IBranch } from "../../inventory/types";
import type { StatsResponse } from "../types";

// Heavy tab-content children are stubbed out — this suite only exercises the sticky
// filter row's per-tab branch-control mode and its wiring into the shared scope hooks,
// not each tab's own rendering (covered by their own suites). ConsumptionStatistics and
// ProductsTable pull in @mui/x-data-grid, which needs a TextEncoder polyfill this test
// environment doesn't provide.
jest.mock("./tabs/PerformanceTab", () => ({ PerformanceTab: () => null }));
jest.mock("./tabs/DeliveryTab", () => ({ DeliveryTab: () => null }));
jest.mock("./PrepPlanTable", () => ({ __esModule: true, default: () => null }));
jest.mock("./DoughUsageTable", () => ({ DoughUsageTable: () => null }));
jest.mock("../../consumption/components/ConsumptionStatistics", () => ({ ConsumptionStatistics: () => null }));
jest.mock("../../consumption/components/VendorSpendCard", () => ({ VendorSpendCard: () => null }));
jest.mock("./VatReportCard", () => ({ VatReportCard: () => <div data-testid="vat-report-card"/> }));
jest.mock("./ReportsExportCard", () => ({ ReportsExportCard: () => <div data-testid="reports-export-card"/> }));
jest.mock("./ProductsTable", () => ({ ProductsTable: () => <div data-testid="products-table"/> }));
jest.mock("../../shift/components/StaffSummaryContent", () => ({ StaffSummaryContent: () => null }));
jest.mock("./business/BusinessTab", () => ({ __esModule: true, default: () => null }));
jest.mock("./PricingCostCardsSection", () => ({
    __esModule: true, default: () => <div data-testid="pricing-cost-cards"/>
}));

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/public.ts. useStatistics
// runs for real here (not mocked), so the branch-switch -> refetch wiring is genuine.
jest.mock("../../../../shared/api/public");
// Dough usage has its own endpoint (management.ts) and is awaited first on every refresh, so it
// must resolve here or the get_statistics call the branch-switch test watches is never reached.
jest.mock("../../../../shared/api/management");

import { fetchStatistics } from "../../../../shared/api/public";
import { fetchDoughUsage, getBusinessBranchMonths, getBusinessStats } from "../../../../shared/api/management";

const mockFetchStatistics = jest.mocked(fetchStatistics);
const mockFetchDoughUsage = jest.mocked(fetchDoughUsage);

const branchA: IBranch = { id: "a", externalId: "ext-a", branchNo: 1, branchName: "Branch A", locale: "en", latitude: null, longitude: null };
const branchB: IBranch = { id: "b", externalId: "ext-b", branchNo: 2, branchName: "Branch B", locale: "en", latitude: null, longitude: null };

const emptyStats = {
    totalPickUpRevenue: 0,
    totalPickUpOrderCount: 0,
    newCustomerOrderedCount: 0,
    oldCustomerOrderedCount: 0,
    oldCstmrOrderCount: 0,
    arpu: null,
    uniqueCustomersAllTime: 0,
    repeatCustomersAllTime: 0,
    averageOrderValueAllTime: null,
    monthTotalCustomers: 0,
    retainedCustomers: 0,
    retentionPercentage: null,
    doughUsageTOS: [],
    sellsByHour: [],
    totalTalabatOrders: 0,
    totalTalabatRevenue: 0,
    topProducts: [],
    totalKeetaOrders: 0,
    totalKeetaRevenue: 0,
    averagePrepTimeSeconds: null,
} as unknown as StatsResponse;

async function switchTab(name: string): Promise<void> {
    await userEvent.click(screen.getByRole("tab", { name }));
}

function renderWithTwoBranches(role: StaffRoles = StaffRoles.OWNER): ReturnType<typeof render> {
    return render(
        <ManagementBranchScopeProvider branches={[branchA, branchB]} homeBranch={branchA}>
            <StatisticsComponent onClose={jest.fn()} branchId={branchA.id} role={role} />
        </ManagementBranchScopeProvider>
    );
}

describe("StatisticsComponent", () => {
    // Business Stats is the consolidated company P&L, owner withdrawals included, and has no branch
    // dimension -- so it is OWNER-only, mirroring the SecurityConfig matcher. These assertions are
    // about the tab STRIP: a role that must not see it must not be offered it.
    describe("Analytics (Business) tab visibility", () => {
        beforeEach(() => {
            jest.mocked(getBusinessBranchMonths).mockResolvedValue({
                months: [], previousMonth: "2026-01", branches: [], allTime: {orders: 0, grossRevenue: 0, since: null},
            });
            jest.mocked(getBusinessStats).mockReturnValue(new Promise(() => undefined));
        });

        it("offers the Analytics tab to an OWNER", () => {
            renderWithTwoBranches(StaffRoles.OWNER);

            expect(screen.queryByRole("tab", { name: "Analytics" })).toBeTruthy();
        });

        it("hides the Analytics tab from a SUPER_MANAGER", () => {
            // The load-bearing case: proves the gate is OWNER-only rather than just "not a cook".
            renderWithTwoBranches(StaffRoles.SUPER_MANAGER);

            expect(screen.queryByRole("tab", { name: "Analytics" })).toBeNull();
            // Reduced stats: Dashboard and Pricing only, opening on the Dashboard.
            expect(screen.getByRole("tab", { name: "Dashboard", selected: true })).toBeTruthy();
            const today = formatStatDate(new Date());
            expect(screen.getByRole("button", { name: `${today} — ${today}` })).toBeTruthy();
        });

        it("hides the Analytics tab from a MANAGER", () => {
            renderWithTwoBranches(StaffRoles.MANAGER);

            expect(screen.queryByRole("tab", { name: "Analytics" })).toBeNull();
        });

        it("hides the Analytics tab from a COOK", () => {
            renderWithTwoBranches(StaffRoles.COOK);

            expect(screen.queryByRole("tab", { name: "Analytics" })).toBeNull();
        });

        it("shows no branch control and no date-range button on Analytics' default Revenue table", async () => {
            // The branch table has a row per branch; only the All-time pick brings the picker (see
            // StatisticsComponent.business.test). The day-grained range picker is the wrong
            // instrument for a monthly report.
            renderWithTwoBranches(StaffRoles.OWNER);
            await switchTab("Analytics");

            expect(screen.queryByRole("combobox")).toBeNull();
            const today = formatStatDate(new Date());
            expect(screen.queryByRole("button", { name: `${today} — ${today}` })).toBeNull();
        });
    });

    // The cost-card section is a second block on the Pricing tab. Among the manager roles only
    // MANAGER and up can open Pricing. The section must be entirely absent from the DOM for a role
    // below MANAGER, not merely hidden.
    describe("Pricing tab cost-card visibility", () => {
        it("shows the cost-card section to an OWNER after switching to Pricing", async () => {
            renderWithTwoBranches(StaffRoles.OWNER);
            await switchTab("Pricing");

            expect(await screen.findByTestId("pricing-cost-cards")).toBeTruthy();
            expect(screen.getByTestId("products-table")).toBeTruthy();
        });

        it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER])("shows a %s the cost-card section after switching to Pricing", async (role) => {
            renderWithTwoBranches(role);
            expect(screen.queryByTestId("pricing-cost-cards")).toBeNull();
            await switchTab("Pricing");

            expect(await screen.findByTestId("pricing-cost-cards")).toBeTruthy();
            expect(screen.getByTestId("products-table")).toBeTruthy();
        });

        it("hides the cost-card section from a COOK but still shows ProductsTable", async () => {
            renderWithTwoBranches(StaffRoles.COOK);
            await switchTab("Pricing");

            expect(await screen.findByTestId("products-table")).toBeTruthy();
            expect(screen.queryByTestId("pricing-cost-cards")).toBeNull();
        });
    });

    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchStatistics.mockResolvedValue(emptyStats);
        mockFetchDoughUsage.mockResolvedValue([]);
    });

    describe("per-tab branch control mode (>= 2 branches in scope)", () => {
        it("shows a multi-select branch control and the date-range button on Performance (default tab)", () => {
            renderWithTwoBranches();

            expect(screen.getAllByRole("combobox")).toHaveLength(1);
            const today = formatStatDate(new Date());
            expect(screen.getByRole("button", { name: `${today} — ${today}` })).toBeTruthy();
        });

        // Delivery reads the same range and the same branch set as Performance, and both grids
        // come from the one refresh — so hiding either control there would leave a range nobody
        // could change.
        it("shows a multi-select branch control and the date-range button on Delivery", async () => {
            renderWithTwoBranches();
            await switchTab("Delivery");

            expect(screen.getAllByRole("combobox")).toHaveLength(1);
            const today = formatStatDate(new Date());
            expect(screen.getByRole("button", { name: `${today} — ${today}` })).toBeTruthy();
        });

        it("shows a multi-select branch control with no date-range button on Consumption", async () => {
            renderWithTwoBranches();
            await switchTab("Consumption");

            expect(screen.getAllByRole("combobox")).toHaveLength(1);
            const today = formatStatDate(new Date());
            expect(screen.queryByRole("button", { name: `${today} — ${today}` })).toBeNull();
        });

        it("shows no branch control and no date-range button on Pricing", async () => {
            renderWithTwoBranches();
            await switchTab("Pricing");

            expect(screen.queryByRole("combobox")).toBeNull();
            const today = formatStatDate(new Date());
            expect(screen.queryByRole("button", { name: `${today} — ${today}` })).toBeNull();
        });

        it("shows a single-select branch control (no checkbox rows) with no date-range button on Reports", async () => {
            renderWithTwoBranches();
            await switchTab("Reports");

            expect(screen.getAllByRole("combobox")).toHaveLength(1);
            const today = formatStatDate(new Date());
            expect(screen.queryByRole("button", { name: `${today} — ${today}` })).toBeNull();

            await userEvent.click(screen.getByRole("combobox"));
            expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
        });

        it("shows a single-select branch control with no date-range button on Shifts", async () => {
            renderWithTwoBranches();
            await switchTab("Shifts");

            expect(screen.getAllByRole("combobox")).toHaveLength(1);
            const today = formatStatDate(new Date());
            expect(screen.queryByRole("button", { name: `${today} — ${today}` })).toBeNull();
        });

        it("the Performance/Consumption control is the multi-select variant (has checkbox rows)", async () => {
            renderWithTwoBranches();

            await userEvent.click(screen.getByRole("combobox"));
            expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0);
        });
    });

    /**
     * Every endpoint behind the Delivery tab is /api/management/delivery/**, which is
     * MANAGER-and-up. Offering the tab to a role that would only ever get a 403 is worse than
     * not offering it.
     */
    describe("Delivery tab role gate", () => {
        it("offers the Delivery tab to an owner", () => {
            render(
                <ManagementBranchScopeProvider branches={[branchA]} homeBranch={branchA}>
                    <StatisticsComponent onClose={jest.fn()} branchId={branchA.id} role={StaffRoles.OWNER} />
                </ManagementBranchScopeProvider>
            );

            expect(screen.getByRole("tab", { name: "Delivery" })).toBeTruthy();
        });

        it("hides it from a role that cannot read the delivery endpoints", () => {
            render(
                <ManagementBranchScopeProvider branches={[branchA]} homeBranch={branchA}>
                    <StatisticsComponent onClose={jest.fn()} branchId={branchA.id} role={StaffRoles.COOK} />
                </ManagementBranchScopeProvider>
            );

            expect(screen.queryByRole("tab", { name: "Delivery" })).toBeNull();
            expect(screen.queryByRole("tab", { name: "Dashboard" })).toBeNull();
        });
    });

    describe("reduced statistics (Dashboard and Pricing only)", () => {
        const allTabs = ["Dashboard", "Analytics", "Delivery", "Consumption", "Pricing", "Reports", "Shifts"];
        const reducedTabs = ["Dashboard", "Pricing"];

        function expectOnlyReducedTabs(): void {
            expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(reducedTabs);
        }

        it("gives a MANAGER only Dashboard and Pricing, no branch picker, and the date-range button", () => {
            // Two branches in scope so the picker would otherwise show — proves the MANAGER guard.
            renderWithTwoBranches(StaffRoles.MANAGER);

            expectOnlyReducedTabs();
            expect(screen.queryByRole("combobox")).toBeNull();
            const today = formatStatDate(new Date());
            expect(screen.getByRole("button", { name: `${today} — ${today}` })).toBeTruthy();
        });

        it("gives a SUPER_MANAGER only Dashboard and Pricing but keeps the branch filter", () => {
            renderWithTwoBranches(StaffRoles.SUPER_MANAGER);

            expectOnlyReducedTabs();
            expect(screen.getAllByRole("combobox")).toHaveLength(1);
        });

        it("keeps every tab for an OWNER", () => {
            renderWithTwoBranches(StaffRoles.OWNER);

            allTabs.forEach(t => expect(screen.getByRole("tab", { name: t })).toBeTruthy());
        });
    });

    describe("no provider mounted (bare render — degrades to a single-branch fallback)", () => {
        it("renders no branch selector on any tab, matching the pre-existing bare-render tests", async () => {
            render(<StatisticsComponent onClose={jest.fn()} branchId="solo-branch" role={StaffRoles.OWNER} />);

            expect(screen.queryByRole("combobox")).toBeNull();

            await switchTab("Consumption");
            expect(screen.queryByRole("combobox")).toBeNull();

            await switchTab("Reports");
            expect(screen.queryByRole("combobox")).toBeNull();
        });
    });

    describe("Reports tab", () => {
        it("renders the export card before the VAT report card", async () => {
            renderWithTwoBranches();

            await switchTab("Reports");

            const exportCard = screen.getByTestId("reports-export-card");
            const vatCard = screen.getByTestId("vat-report-card");
            expect(exportCard.compareDocumentPosition(vatCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        });
    });

    describe("branch-switch refetch", () => {
        it("refetches statistics with both ids joined into one branchId param when a second branch is selected", async () => {
            renderWithTwoBranches();

            await screen.findByRole("combobox");
            mockFetchStatistics.mockClear();

            await userEvent.click(screen.getByRole("combobox"));
            await userEvent.click(within(screen.getByRole("listbox")).getByText("Branch B"));

            await waitFor(() => expect(mockFetchStatistics).toHaveBeenCalled());
            const lastCall = mockFetchStatistics.mock.calls[mockFetchStatistics.mock.calls.length - 1];
            expect(lastCall[3]).toBe("a,b");
        });
    });
});
