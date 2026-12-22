import {describe, it, expect, jest, afterEach} from "@jest/globals";
import React from "react";
import {fireEvent, render, screen, within} from "@testing-library/react";
import {PerformanceTab} from "./PerformanceTab";
import type {UseDashboard} from "../../hooks/useDashboard";
import type {DashboardBranch, DashboardMetrics, DashboardResponse, DeliveryAvailabilityStats} from "../../types";

// Both Details tables are @mui/x-data-grid, which cannot load in this jest environment (no
// TextEncoder); they have their own suites.
jest.mock("../TopProductsTable", () => ({TopProductsTable: () => <div data-testid="top-products"/>}));
jest.mock("../RevenueByHourTable", () => ({RevenueByHourTable: () => <div data-testid="revenue-by-hour"/>}));

// jsdom implements no matchMedia, so useMediaQuery reads false (desktop) unless stubbed.
function stubViewportAsPhone(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches,
            media: query,
            onchange: null,
            addListener: jest.fn(),
            removeListener: jest.fn(),
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            dispatchEvent: jest.fn(),
        }),
    });
}

function metrics(overrides: Partial<DashboardMetrics> = {}): DashboardMetrics {
    return {
        revenue: 1000,
        orders: 100,
        averageOrderValue: 10,
        channels: {
            pickUp: {revenue: 200, orders: 20},
            delivery: {revenue: 300, orders: 30},
            talabat: {revenue: 400, orders: 40},
            keeta: {revenue: 100, orders: 10},
        },
        newCustomers: 30,
        returningCustomers: 50,
        returningOrderShare: 0.42,
        ordersPerCustomer: 1.5,
        cameBackWithin30DaysShare: 0.25,
        averagePrepSeconds: 720,
        ...overrides,
    };
}

function branch(id: string, name: string, current: Partial<DashboardMetrics>, previous: Partial<DashboardMetrics> = {}): DashboardBranch {
    return {branchId: id, branchName: name, current: metrics(current), previous: metrics(previous)};
}

function availability(noCourierSeconds: number, observedSeconds: number = 1000): DeliveryAvailabilityStats {
    return {
        observedSeconds,
        unavailableSeconds: noCourierSeconds,
        byReason: [{reason: "NO_COURIER", seconds: noCourierSeconds, occurrences: 1}],
        byHour: [{dayOfWeek: 1, hour: 20, noCourierSeconds, observedSeconds}],
    };
}

function dashboardResponse(overrides: Partial<DashboardResponse> = {}): DashboardResponse {
    return {
        period: {startDate: "2026-11-23", finishDate: "2026-11-29"},
        comparePeriod: {startDate: "2026-11-16", finishDate: "2026-11-22"},
        total: metrics(),
        previousTotal: metrics({revenue: 800, orders: 80, returningOrderShare: 0.408, averagePrepSeconds: 630}),
        branches: [],
        ...overrides,
    };
}

function hookState(overrides: Partial<UseDashboard> = {}): UseDashboard {
    return {
        data: dashboardResponse(),
        availability: {current: availability(100), previous: availability(50), byBranch: {}},
        loading: false,
        error: null,
        availabilityError: null,
        reload: jest.fn<void, []>(),
        ...overrides,
    };
}

function renderTab(dashboard: UseDashboard, selectedBranchCount: number = 1): void {
    render(
        <PerformanceTab
            dashboard={dashboard}
            selectedBranchCount={selectedBranchCount}
            rangeStats={null}
            sellStats={[]}
        />
    );
}

const TWO_BRANCHES: DashboardBranch[] = [
    branch("b1", "Seef", {revenue: 600, orders: 60, averagePrepSeconds: 600}, {revenue: 500}),
    branch("b2", "Juffair", {revenue: 400, orders: 40, averagePrepSeconds: 900}, {revenue: 500}),
];

afterEach(() => {
    // Leaving a stub installed would silently flip every later test to the phone branch.
    Reflect.deleteProperty(window, "matchMedia");
});

describe.each([
    ["PC", false],
    ["phone", true],
])("PerformanceTab headline tiles (%s)", (_label, phone) => {
    it("renders the six tiles with their trends", () => {
        stubViewportAsPhone(phone);
        renderTab(hookState());

        const revenue = screen.getByTestId("tile-revenue");
        expect(within(revenue).getByText("1,000.000 BD")).toBeTruthy();
        expect(within(revenue).getByLabelText("up 25%")).toBeTruthy();

        expect(within(screen.getByTestId("tile-orders")).getByText("100")).toBeTruthy();
        expect(within(screen.getByTestId("tile-aov")).getByText("10.000 BD")).toBeTruthy();

        const returning = screen.getByTestId("tile-returning");
        expect(within(returning).getByText("42.0%")).toBeTruthy();
        expect(within(returning).getByLabelText("up 1.2 pts")).toBeTruthy();

        // 100 / 1000 now vs 50 / 1000 before: a rise, and a rise in no-courier time is bad.
        const noCourier = screen.getByTestId("tile-noCourier");
        expect(within(noCourier).getByText("10.0%")).toBeTruthy();
        const noCourierTrend = within(noCourier).getByLabelText("up 5.0 pts");
        expect(noCourierTrend.getAttribute("data-tone")).toBe("bad");

        const prep = screen.getByTestId("tile-prep");
        expect(within(prep).getByText("12m 0s")).toBeTruthy();
        expect(within(prep).getByLabelText("up 1.5 min").getAttribute("data-tone")).toBe("bad");
    });
});

describe("PerformanceTab missing values", () => {
    it("shows an em dash with a reason for a null, never a zero", () => {
        renderTab(hookState({
            data: dashboardResponse({total: metrics({averageOrderValue: null, averagePrepSeconds: null})}),
        }));

        const aov = screen.getByTestId("tile-aov");
        expect(within(aov).getByLabelText("Not available: No orders in this period").textContent).toBe("—");
        expect(within(aov).queryByText(/0\.000/)).toBeNull();
        expect(within(screen.getByTestId("tile-prep")).getByText("—")).toBeTruthy();
    });

    it("shows an em dash for no-courier when availability failed, with a warning", () => {
        renderTab(hookState({
            availability: {current: null, previous: null, byBranch: {}},
            availabilityError: "HTTP 503",
        }));

        expect(within(screen.getByTestId("tile-noCourier"))
            .getByLabelText("Not available: Delivery availability did not load")).toBeTruthy();
        expect(screen.getByText(/delivery availability did not load: HTTP 503/)).toBeTruthy();
    });
});

describe("PerformanceTab loading and errors", () => {
    it("shows skeletons while loading", () => {
        renderTab(hookState({data: null, loading: true}));
        expect(screen.queryByTestId("tile-revenue")).toBeNull();
        expect(screen.getAllByTestId("tile-skeleton").length).toBeGreaterThan(0);
    });

    it("shows the error in an Alert with a retry", () => {
        const reload = jest.fn<void, []>();
        renderTab(hookState({data: null, error: "Failed to load the dashboard: HTTP 500", reload}));

        expect(screen.getByRole("alert").textContent).toContain("HTTP 500");
        fireEvent.click(screen.getByRole("button", {name: "Retry"}));
        expect(reload).toHaveBeenCalledTimes(1);
    });
});

describe("PerformanceTab branches side by side", () => {
    it("is absent with a single branch selected", () => {
        renderTab(hookState({data: dashboardResponse({branches: [TWO_BRANCHES[0]]})}), 1);
        expect(screen.queryByText("Branches side by side")).toBeNull();
        expect(screen.queryByTestId("branches-table")).toBeNull();
    });

    it("renders one row per branch and marks the worst value in each column", () => {
        renderTab(hookState({
            data: dashboardResponse({branches: TWO_BRANCHES}),
            availability: {current: availability(100), previous: availability(50), byBranch: {b1: availability(300), b2: availability(10)}},
        }), 2);

        expect(screen.getByText("Branches side by side")).toBeTruthy();
        const seef = "b1";
        const juffair = "b2";
        const cell = (row: string, column: string): HTMLElement => screen.getByTestId(`branch-cell-${row}-${column}`);

        // Lower revenue is worse; higher no-courier and prep are worse.
        expect(cell(juffair, "revenue").getAttribute("data-worst")).toBe("true");
        expect(cell(seef, "revenue").getAttribute("data-worst")).toBeNull();
        expect(cell(seef, "noCourier").getAttribute("data-worst")).toBe("true");
        expect(cell(seef, "noCourier").textContent).toBe("30.0%");
        expect(cell(juffair, "prep").getAttribute("data-worst")).toBe("true");
        // Equal values everywhere: nothing to call worst.
        expect(cell(seef, "newCustomers").getAttribute("data-worst")).toBeNull();
        expect(cell(juffair, "newCustomers").getAttribute("data-worst")).toBeNull();
    });

    it("sorts by a column when its header is clicked, and reverses on a second click", () => {
        renderTab(hookState({data: dashboardResponse({branches: TWO_BRANCHES})}), 2);

        const rowOrder = (): string[] =>
            screen.getAllByTestId(/^branch-row-/).map(row => row.dataset.testid ?? "");

        expect(rowOrder()).toEqual(["branch-row-b1", "branch-row-b2"]);

        fireEvent.click(screen.getByRole("button", {name: "Prep"}));
        expect(rowOrder()).toEqual(["branch-row-b2", "branch-row-b1"]);

        fireEvent.click(screen.getByRole("button", {name: "Prep"}));
        expect(rowOrder()).toEqual(["branch-row-b1", "branch-row-b2"]);

        fireEvent.click(screen.getByRole("button", {name: "Branch"}));
        expect(rowOrder()).toEqual(["branch-row-b2", "branch-row-b1"]);
    });

    it("shows the order count inside each wide-enough bar segment on PC, with a legend", () => {
        stubViewportAsPhone(false);
        const narrow = branch("b3", "Riffa", {
            channels: {
                pickUp: {revenue: 10, orders: 1},
                delivery: {revenue: 450, orders: 45},
                talabat: {revenue: 500, orders: 50},
                keeta: {revenue: 40, orders: 4},
            },
        });
        renderTab(hookState({data: dashboardResponse({branches: [TWO_BRANCHES[0], narrow]})}), 2);

        expect(screen.getByTestId("channel-legend")).toBeTruthy();
        const seef = screen.getByTestId("branch-row-b1");
        expect(within(seef).getByTestId("mix-label-talabat").textContent).toBe("40");
        expect(within(seef).getByTestId("mix-label-pickUp").textContent).toBe("20");
        expect(within(seef).getByTestId("mix-segment-talabat").getAttribute("aria-label"))
            .toBe("Talabat · 40 orders · 400.000 BD · 40%");

        // A 1% sliver is too narrow for its number: it lives in the tooltip only.
        const riffa = screen.getByTestId("branch-row-b3");
        expect(within(riffa).queryByTestId("mix-label-pickUp")).toBeNull();
        expect(within(riffa).getByTestId("mix-segment-pickUp").getAttribute("aria-label"))
            .toBe("Pick up · 1 order · 10.000 BD · 1%");
    });

    it("adds Jahez to the bar and the legend when a branch had Jahez orders", () => {
        stubViewportAsPhone(false);
        const withJahez = branch("b3", "Riffa", {channels: {...metrics().channels, jahez: {revenue: 250, orders: 25}}});
        renderTab(hookState({data: dashboardResponse({branches: [TWO_BRANCHES[0], withJahez]})}), 2);

        expect(within(screen.getByTestId("channel-legend")).getByText("Jahez")).toBeTruthy();
        expect(within(screen.getByTestId("branch-row-b3")).getByTestId("mix-label-jahez").textContent).toBe("25");
        expect(within(screen.getByTestId("branch-row-b1")).queryByTestId("mix-segment-jahez")).toBeNull();
    });

    it("becomes one card per branch on a phone, with the same figures and the bar", () => {
        stubViewportAsPhone(true);
        renderTab(hookState({
            data: dashboardResponse({branches: TWO_BRANCHES}),
            availability: {current: availability(100), previous: availability(50), byBranch: {b1: availability(300), b2: availability(10)}},
        }), 2);

        expect(screen.queryByTestId("branches-table")).toBeNull();
        const card = screen.getByTestId("branch-card-b1");
        expect(within(card).getByText("Seef")).toBeTruthy();
        expect(within(card).getByText("600.000 BD")).toBeTruthy();
        expect(within(card).getByText("30.0%")).toBeTruthy();
        expect(within(card).getByTestId("channel-mix-bar")).toBeTruthy();
        expect(screen.getByTestId("branch-card-b2")).toBeTruthy();
    });
});

describe.each([
    ["PC", false],
    ["phone", true],
])("PerformanceTab channels, customers and details (%s)", (_label, phone) => {
    it("renders the four channel cards with orders, average and trend", () => {
        stubViewportAsPhone(phone);
        renderTab(hookState());

        const talabat = screen.getByTestId("channel-card-talabat");
        expect(within(talabat).getByText("Talabat")).toBeTruthy();
        expect(within(talabat).getByText("400.000 BD")).toBeTruthy();
        expect(within(talabat).getByText(/40 orders · 10\.000 BD avg/)).toBeTruthy();
        expect(screen.getByText("Delivery (own couriers)")).toBeTruthy();
    });

    it("leaves the Jahez card out when there were no Jahez orders", () => {
        stubViewportAsPhone(phone);
        renderTab(hookState());

        expect(screen.queryByTestId("channel-card-jahez")).toBeNull();
    });

    it("shows the Jahez card when there were Jahez orders", () => {
        stubViewportAsPhone(phone);
        const channels = metrics().channels;
        renderTab(hookState({
            data: dashboardResponse({
                total: metrics({channels: {...channels, jahez: {revenue: 60, orders: 5}}}),
                previousTotal: metrics({channels: {...channels, jahez: {revenue: 40, orders: 4}}}),
            }),
        }));
        const jahez = screen.getByTestId("channel-card-jahez");
        expect(within(jahez).getByText("Jahez")).toBeTruthy();
        expect(within(jahez).getByText("60.000 BD")).toBeTruthy();
        expect(within(jahez).getByText(/5 orders · 12\.000 BD avg/)).toBeTruthy();
        expect(within(jahez).getByLabelText("up 50%")).toBeTruthy();
    });

    it("renders the four customer tiles with trends", () => {
        stubViewportAsPhone(phone);
        renderTab(hookState({
            data: dashboardResponse({previousTotal: metrics({newCustomers: 20, cameBackWithin30DaysShare: 0.2})}),
        }));

        expect(within(screen.getByTestId("tile-newCustomers")).getByLabelText("up 50%")).toBeTruthy();
        expect(within(screen.getByTestId("tile-cameBack")).getByText("25.0%")).toBeTruthy();
        expect(within(screen.getByTestId("tile-cameBack")).getByLabelText("up 5.0 pts")).toBeTruthy();
        expect(within(screen.getByTestId("tile-ordersPerCustomer")).getByText("1.50")).toBeTruthy();
        expect(screen.getByTestId("tile-returningCustomers")).toBeTruthy();
    });

    it("keeps every Details card collapsed until opened", () => {
        stubViewportAsPhone(phone);
        renderTab(hookState());

        for (const title of ["Items sold", "Revenue by hour", "No courier by hour"]) {
            expect(screen.getByRole("button", {name: `Expand ${title}`})).toBeTruthy();
        }
        expect(screen.queryByTestId("revenue-by-hour")).toBeNull();
        expect(screen.queryByTestId("global-stats")).toBeNull();
        expect(screen.queryByTestId("no-courier-grid")).toBeNull();

        fireEvent.click(screen.getByText("No courier by hour"));
        const grid = screen.getByTestId("no-courier-grid");
        expect(within(grid).getByText("10%")).toBeTruthy();
    });
});
