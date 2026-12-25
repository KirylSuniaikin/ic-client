import React from "react";
import { describe, it, expect, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import ChannelPerformanceCard from "./ChannelPerformanceCard";
import type { ChannelPerformanceMonth, ChannelPerformanceRow } from "../../types";

function row(period: string, orders: number, gross: number, fees: number | null): ChannelPerformanceRow {
    return {
        id: 1, period, channelKey: "talabat", channelLabel: "Talabat",
        generatedOrders: orders, generatedGrossRevenue: gross,
        overrideOrders: null, overrideGrossRevenue: null, overrideAppFees: fees,
        effectiveOrders: orders, effectiveGrossRevenue: gross, effectiveAppFees: fees,
        appFeesEntered: fees !== null, netRevenue: fees === null ? gross : gross - fees,
        appCommissionPercent: fees === null ? null : (fees / gross) * 100,
        note: null, generatedAt: null, updatedAt: null, updatedByName: null, version: 1,
    };
}

function month(r: ChannelPerformanceRow): ChannelPerformanceMonth {
    return {
        period: r.period, rows: [r], totalOrders: r.effectiveOrders ?? 0, totalGrossRevenue: r.effectiveGrossRevenue ?? 0,
        totalAppFees: r.effectiveAppFees, totalNetRevenue: r.netRevenue, appFeesMissing: false,
    };
}

function renderCard(months: ChannelPerformanceMonth[]): void {
    render(<ChannelPerformanceCard months={months} saving={new Set()} errors={new Map()}
                                   onSaveCell={jest.fn()} onRevertRow={jest.fn()}/>);
}

describe("channel table growth", () => {
    const months = [month(row("2026-08", 200, 1000, 100)), month(row("2026-09", 250, 900, 150))];

    it("shows each month's change against the month before in every block, none for the first month", () => {
        renderCard(months);

        expect(screen.getByTestId("growth-orders-talabat-2026-08").textContent).toBe("—");
        expect(screen.getByTestId("growth-orders-talabat-2026-09").textContent).toBe("+25.0%");
        expect(screen.getByTestId("growth-grossRevenue-talabat-2026-09").textContent).toBe("−10.0%");
        expect(screen.getByTestId("growth-appFees-talabat-2026-09").textContent).toBe("+50.0%");
        expect(screen.getByTestId("growth-netRevenue-talabat-2026-09").textContent).toBe("−16.7%");
    });

    it("reads the commission in percentage points, not as a percentage of a percentage", () => {
        renderCard(months);

        // 10.0% -> 16.7%
        expect(screen.getByTestId("growth-commission-talabat-2026-09").textContent).toBe("+6.7 pp");
    });

    it("shows the growth of the month totals too", () => {
        renderCard(months);

        expect(screen.getByTestId("growth-orders-total-2026-09").textContent).toBe("+25.0%");
    });

    it("shows a dash, not a number, when the previous month has no figure", () => {
        renderCard([month(row("2026-08", 200, 1000, null)), month(row("2026-09", 250, 900, 150))]);

        expect(screen.getByTestId("growth-appFees-talabat-2026-09").textContent).toBe("—");
    });
});
