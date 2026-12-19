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

function renderWithTwoBranches(): ReturnType<typeof render> {
    return render(
        <ManagementBranchScopeProvider branches={[branchA, branchB]} homeBranch={branchA}>
            <StatisticsComponent onClose={jest.fn()} branchId={branchA.id} role={StaffRoles.SUPER_MANAGER} />
        </ManagementBranchScopeProvider>
    );
}

// Shared by "Business tab visibility" and "Pricing tab cost-card visibility" — both need a render
// parameterized only by role, with the same two-branch provider `renderWithTwoBranches` fixes to
// SUPER_MANAGER.
function renderAs(role: StaffRoles): ReturnType<typeof render> {
    return render(
        <ManagementBranchScopeProvider branches={[branchA, branchB]} homeBranch={branchA}>
            <StatisticsComponent onClose={jest.fn()} branchId={branchA.id} role={role} />
        </ManagementBranchScopeProvider>
    );
}

describe("StatisticsComponent", () => {
    // Business is the consolidated company P&L, owner withdrawals included, with no branch
    // dimension -- so it is OWNER-only, mirroring the SecurityConfig matcher. It is a screen of
    // its own now, apart from Analytics.
    describe("Business and Analytics sections", () => {
        const BUSINESS_TABS = ["Overview", "Key metrics", "Profit & loss", "Expenses", "Food cost", "Spoilage", "Channels & fees"];

        beforeEach(() => {
            // Business reads its overview and, off the Overview tab, the full report.
            jest.mocked(getBusinessBranchMonths).mockResolvedValue({
                months: [], previousMonth: "2026-01", branches: [],
                allTime: {orders: 0, grossRevenue: 0, since: null},
            });
            jest.mocked(getBusinessStats).mockReturnValue(new Promise(() => undefined));
        });

        function renderSection(role: StaffRoles, section: "business" | "analytics"): void {
            render(
                <ManagementBranchScopeProvider branches={[branchA, branchB]} homeBranch={branchA}>
                    <StatisticsComponent onClose={jest.fn()} branchId={branchA.id} role={role} section={section} />
                </ManagementBranchScopeProvider>
            );
        }

        it("opens Business for an OWNER with its own tabs, on Overview", () => {
            renderSection(StaffRoles.OWNER, "business");

            expect(screen.getByRole("heading", { name: "Business" })).toBeTruthy();
            expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(BUSINESS_TABS);
            expect(screen.getByRole("tab", { name: "Overview" }).getAttribute("aria-selected")).toBe("true");
            expect(screen.queryByRole("tab", { name: "Dashboard" })).toBeNull();
        });

        it("opens Analytics by default, with no Business tab for anyone", () => {
            renderAs(StaffRoles.OWNER);

            expect(screen.getByRole("heading", { name: "Analytics" })).toBeTruthy();
            expect(screen.getAllByRole("tab").map(t => t.textContent))
                .toEqual(["Dashboard", "Delivery", "Consumption", "Pricing", "Reports", "Shifts"]);
        });

        it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER, StaffRoles.COOK])(
            "gives a %s Analytics even when Business is asked for",
            (role) => {
                // The load-bearing case is SUPER_MANAGER: city-level access reaches the Dashboard
                // and Shifts, so this is what proves the gate is OWNER-only, not just "not a cook".
                renderSection(role, "business");

                expect(screen.getByRole("heading", { name: "Analytics" })).toBeTruthy();
                expect(screen.queryByRole("tab", { name: "Overview" })).toBeNull();
                expect(screen.queryByRole("tab", { name: "Profit & loss" })).toBeNull();
            });

        it("shows no branch control and no date-range button on Business, only the month range", async () => {
            // Business level by design: a branch selector here would be a lie, and the day-grained
            // range picker is the wrong instrument for a monthly report.
            renderSection(StaffRoles.OWNER, "business");

            expect(screen.queryByRole("combobox")).toBeNull();
            const today = formatStatDate(new Date());
            expect(screen.queryByRole("button", { name: `${today} — ${today}` })).toBeNull();
            await switchTab("Profit & loss");
            expect(screen.queryByRole("combobox")).toBeNull();
        });
    });

    // The cost-card section is a second block on the Pricing tab, gated on the same MANAGER+
    // audience as canSeePerformance -- widened from the old OWNER-only Business tab home. The
    // section must be entirely absent from the DOM for a role below MANAGER, not merely hidden.
    describe("Pricing tab cost-card visibility", () => {
        it("shows the cost-card section to a MANAGER after switching to Pricing", async () => {
            renderAs(StaffRoles.MANAGER);
            await switchTab("Pricing");

            expect(await screen.findByTestId("pricing-cost-cards")).toBeTruthy();
            expect(screen.getByTestId("products-table")).toBeTruthy();
        });

        it("hides the cost-card section from a COOK but still shows ProductsTable", async () => {
            renderAs(StaffRoles.COOK);
            await switchTab("Pricing");

            expect(await screen.findByTestId("products-table")).toBeTruthy();
            expect(screen.queryByTestId("pricing-cost-cards")).toBeNull();
        });

        it("shows the cost-card section to an OWNER too (regression)", async () => {
            renderAs(StaffRoles.OWNER);
            await switchTab("Pricing");

            expect(await screen.findByTestId("pricing-cost-cards")).toBeTruthy();
            expect(screen.getByTestId("products-table")).toBeTruthy();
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
        it("offers the Delivery tab to a manager", () => {
            render(
                <ManagementBranchScopeProvider branches={[branchA]} homeBranch={branchA}>
                    <StatisticsComponent onClose={jest.fn()} branchId={branchA.id} role={StaffRoles.MANAGER} />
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

    describe("no provider mounted (bare render — degrades to a single-branch fallback)", () => {
        it("renders no branch selector on any tab, matching the pre-existing bare-render tests", async () => {
            render(<StatisticsComponent onClose={jest.fn()} branchId="solo-branch" role={StaffRoles.SUPER_MANAGER} />);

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
