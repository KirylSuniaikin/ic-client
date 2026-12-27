import {describe, it, expect} from "@jest/globals";
import React from "react";
import {render, screen, within} from "@testing-library/react";
import KpiOverviewCard from "./KpiOverviewCard";
import type {Kpi, KpiBlock} from "../../types";

function kpi(key: string, value: number | null, unit: Kpi["unit"], extra: Partial<Kpi> = {}): Kpi {
    return {key, label: key, value, unit, previousValue: null, unavailableReason: null, detail: null, ...extra};
}

function renderLatest(...kpis: Kpi[]): void {
    const blocks: KpiBlock[] = [
        {period: "2026-11", kpis: [kpi("tradingDays", 30, "days")]},
        {period: "2026-12", kpis},
    ];
    render(<KpiOverviewCard blocks={blocks}/>);
}

function block(key: string): HTMLElement {
    return screen.getByTestId(`overview-kpi-${key}`);
}

describe("KpiOverviewCard", () => {
    it("shows the newest month only, named above the blocks", () => {
        renderLatest(kpi("tradingDays", 27, "days", {detail: "days with a shift opening or orders"}));

        expect(screen.getByText("December 2026")).toBeTruthy();
        expect(block("tradingDays").textContent).toContain("27");
        expect(block("tradingDays").textContent).toContain("days with a shift opening or orders");
        expect(screen.queryByText("30")).toBeNull();
    });

    it("prints each figure in its own unit", () => {
        renderLatest(kpi("averageBasket", 5.4, "BD"), kpi("mer", 12.5, "x"), kpi("labourCost", 21.3, "%"));

        expect(block("averageBasket").textContent).toContain("5.400 BHD");
        expect(block("mer").textContent).toContain("12.50x");
        expect(block("labourCost").textContent).toContain("21.30%");
    });

    it("moves a margin in points, green when it rises", () => {
        renderLatest(kpi("netProfitMargin", 12.5, "%", {previousValue: 10}));

        const chip = within(block("netProfitMargin")).getByLabelText("up 2.5 pts");
        expect(chip.getAttribute("data-tone")).toBe("good");
    });

    it("paints a rise in food cost red", () => {
        renderLatest(
            kpi("foodCost", 31, "%", {previousValue: 29}),
            kpi("foodCostRecipe", 24, "%", {previousValue: 23}),
        );

        expect(within(block("foodCost")).getByLabelText("up 2.0 pts").getAttribute("data-tone")).toBe("bad");
        expect(within(block("foodCostRecipe")).getByLabelText("up 1.0 pts").getAttribute("data-tone")).toBe("bad");
    });

    it("shows a dash with the reason and no trend when a KPI is unavailable", () => {
        renderLatest(kpi("foodCost", null, "%", {previousValue: 29, unavailableReason: "A stock count is missing."}));

        expect(within(block("foodCost")).getByLabelText("A stock count is missing.").textContent).toBe("—");
        expect(within(block("foodCost")).queryByLabelText(/^(up|down)/)).toBeNull();
    });

    it("says so when the range has no months", () => {
        render(<KpiOverviewCard blocks={[]}/>);

        expect(screen.getByText("No months in this range.")).toBeTruthy();
    });
});
