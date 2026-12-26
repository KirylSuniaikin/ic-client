import {describe, it, expect, jest} from "@jest/globals";
import React from "react";
import {render, screen} from "@testing-library/react";
import {DateRangeStatsCard} from "./DateRangeStatsCard";
import type {ChannelTotals, DashboardChannel, DashboardChannels, StatsResponse} from "../../types";
// The AOV tile and the items heading resolve their copy through useTranslation("statistics").
import "../../../../../shared/i18n";

// Both pull in @mui/x-data-grid, which needs a TextEncoder polyfill this test
// environment doesn't provide — stub them out since this suite only exercises
// the trend-caption date logic, not these tables' own rendering.
jest.mock("../TopProductsTable", () => ({
    TopProductsTable: () => null,
}));
jest.mock("../RevenueByHourTable", () => ({
    RevenueByHourTable: () => null,
}));

const baseStats: StatsResponse = {
    totalPickUpRevenue: 100,
    totalPickUpOrderCount: 5,
    newCustomerOrderedCount: 1,
    oldCustomerOrderedCount: 4,
    oldCstmrOrderCount: 4,
    unknownCustomerOrderCount: 0,
    arpu: 20,
    uniqueCustomersAllTime: 10,
    repeatCustomersAllTime: 4,
    averageOrderValueAllTime: 20,
    monthTotalCustomers: 10,
    retainedCustomers: 4,
    retentionPercentage: 40,
    doughUsageTOS: [],
    sellsByHour: [],
    totalTalabatOrders: 2,
    totalTalabatRevenue: 40,
    topProducts: [],
    totalKeetaOrders: 1,
    totalKeetaRevenue: 10,
    averagePrepTimeSeconds: 300,
};

const NONE: DashboardChannel = {revenue: 0, orders: 0};

function channels(overrides: Partial<DashboardChannels> = {}): DashboardChannels {
    return {pickUp: NONE, delivery: NONE, talabat: NONE, keeta: NONE, jahez: NONE, ...overrides};
}

const NO_EXTRA_CHANNELS: ChannelTotals = {current: channels(), previous: channels()};

function cardText(title: string): string {
    return screen.getByText(title).closest(".MuiCard-root")?.textContent ?? "";
}

describe("DateRangeStatsCard Delivery and Jahez", () => {
    function renderCard(channelTotals: ChannelTotals | null, stats: StatsResponse = baseStats): void {
        render(<DateRangeStatsCard stats={stats} channelTotals={channelTotals} sellStats={[]}/>);
    }

    it("shows own Delivery revenue, orders and trend, and counts it in the average", () => {
        renderCard({
            current: channels({delivery: {revenue: 50.004, orders: 2}}),
            previous: channels({delivery: {revenue: 25, orders: 1}}),
        });

        expect(cardText("Delivery")).toBe("DeliveryRevenue50BD100%Orders2");
        // (150 + 50.004) BD over (8 + 2) orders.
        expect(cardText("Average Order Value")).toContain("20.00");
        expect(cardText("Average Order Value")).toContain("Pick Up + Delivery + Talabat + Keeta");
    });

    it("leaves Jahez out when neither period had Jahez orders", () => {
        renderCard(NO_EXTRA_CHANNELS);

        expect(screen.queryByText("Jahez")).toBeNull();
    });

    it("shows Jahez and counts it in the average when it had orders", () => {
        renderCard({current: channels({jahez: {revenue: 30, orders: 2}}), previous: channels()});

        expect(cardText("Jahez")).toContain("30");
        expect(cardText("Average Order Value")).toContain("18.00");
        expect(cardText("Average Order Value")).toContain("+ Jahez");
    });

    it("shows Jahez when only the compared period had orders", () => {
        renderCard({current: channels(), previous: channels({jahez: {revenue: 30, orders: 2}})});

        expect(cardText("Jahez")).toContain("100%");
    });

    it("shows dashes, never zeros, when the channel totals did not load", () => {
        renderCard(null);

        expect(cardText("Delivery")).toBe("DeliveryRevenue—Orders—");
        expect(cardText("Average Order Value")).toContain("—");
        expect(cardText("Pick Up")).toContain("100");
    });

    it("does not call a range with only Delivery orders empty", () => {
        renderCard({current: channels({delivery: {revenue: 9, orders: 1}}), previous: channels()},
            {...baseStats, totalPickUpOrderCount: 0, totalTalabatOrders: 0, totalKeetaOrders: 0});

        expect(screen.queryByText("No orders in this range")).toBeNull();
        expect(cardText("Delivery")).toContain("9");
    });
});

describe("DateRangeStatsCard", () => {
    it("renders a single date in the trend caption when the previous period is one day", () => {
        const stats: StatsResponse = {
            ...baseStats,
            previous: {
                startDate: "2026-07-09",
                finishDate: "2026-07-09",
                totalRevenue: 90,
                totalOrders: 4,
                totalPickUpRevenue: 90,
                totalPickUpOrderCount: 4,
                totalTalabatRevenue: 0,
                totalTalabatOrders: 0,
                totalKeetaRevenue: 0,
                totalKeetaOrders: 0,
            },
        };

        render(
            <DateRangeStatsCard
                stats={stats}
                channelTotals={NO_EXTRA_CHANNELS}
                sellStats={[]}
            />
        );

        expect(screen.getByText("trend vs Jul 9, 2026")).toBeTruthy();
    });

    it("renders a start — finish range in the trend caption when the previous period spans multiple days", () => {
        const stats: StatsResponse = {
            ...baseStats,
            previous: {
                startDate: "2026-07-03",
                finishDate: "2026-07-09",
                totalRevenue: 90,
                totalOrders: 4,
                totalPickUpRevenue: 90,
                totalPickUpOrderCount: 4,
                totalTalabatRevenue: 0,
                totalTalabatOrders: 0,
                totalKeetaRevenue: 0,
                totalKeetaOrders: 0,
            },
        };

        render(
            <DateRangeStatsCard
                stats={stats}
                channelTotals={NO_EXTRA_CHANNELS}
                sellStats={[]}
            />
        );

        expect(screen.getByText("trend vs Jul 3, 2026 — Jul 9, 2026")).toBeTruthy();
    });

    it("shows the range's average order value from the same revenue and order tiles", () => {
        render(
            <DateRangeStatsCard
                stats={baseStats}
                channelTotals={NO_EXTRA_CHANNELS}
                sellStats={[]}
            />
        );

        // (100 + 40 + 10) BD over (5 + 2 + 1) orders.
        expect(screen.getByText("Average Order Value")).toBeTruthy();
        expect(screen.getByText("18.75")).toBeTruthy();
    });

    it("trends the average order value against the comparison period's own AOV", () => {
        const stats: StatsResponse = {
            ...baseStats,
            previous: {
                startDate: "2026-07-03",
                finishDate: "2026-07-09",
                totalRevenue: 90,
                totalOrders: 4,
                totalPickUpRevenue: 60,
                totalPickUpOrderCount: 2,
                totalTalabatRevenue: 30,
                totalTalabatOrders: 2,
                totalKeetaRevenue: 0,
                totalKeetaOrders: 0,
            },
        };

        render(
            <DateRangeStatsCard
                stats={stats}
                channelTotals={NO_EXTRA_CHANNELS}
                sellStats={[]}
            />
        );

        // 18.75 now vs 90 / 4 = 22.50 before: down 16.7%, shown rounded.
        const aovTile = screen.getByText("Average Order Value").closest(".MuiCard-root");
        expect(aovTile?.textContent).toContain("18.75");
        expect(aovTile?.textContent).toContain("17%");
    });

    it("marks the AOV trend as new when the comparison period had no orders", () => {
        const stats: StatsResponse = {
            ...baseStats,
            previous: {
                startDate: "2026-07-03",
                finishDate: "2026-07-09",
                totalRevenue: 0,
                totalOrders: 0,
                totalPickUpRevenue: 0,
                totalPickUpOrderCount: 0,
                totalTalabatRevenue: 0,
                totalTalabatOrders: 0,
                totalKeetaRevenue: 0,
                totalKeetaOrders: 0,
            },
        };

        render(
            <DateRangeStatsCard
                stats={stats}
                channelTotals={NO_EXTRA_CHANNELS}
                sellStats={[]}
            />
        );

        const aovTile = screen.getByText("Average Order Value").closest(".MuiCard-root");
        expect(aovTile?.textContent).toContain("new");
    });

    it("shows no AOV trend when the response carries no comparison period", () => {
        render(
            <DateRangeStatsCard
                stats={baseStats}
                channelTotals={NO_EXTRA_CHANNELS}
                sellStats={[]}
            />
        );

        const aovTile = screen.getByText("Average Order Value").closest(".MuiCard-root");
        expect(aovTile?.textContent).not.toMatch(/%|new/);
    });

    it("titles the items table as all items sold rather than a top 10", () => {
        render(
            <DateRangeStatsCard
                stats={baseStats}
                channelTotals={NO_EXTRA_CHANNELS}
                sellStats={[]}
            />
        );

        expect(screen.getByText("Items Sold")).toBeTruthy();
        expect(screen.queryByText("Top 10 Products")).toBeNull();
    });
});
