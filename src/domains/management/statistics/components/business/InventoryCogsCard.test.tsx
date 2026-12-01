import { describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InventoryCogsCard from "./InventoryCogsCard";
import type { InventoryCogs, ProfitAndLoss } from "../../types";

function inventoryMonth(period: string): InventoryCogs {
    return {
        period, state: "OK", monthInProgress: false,
        openingInventory: 500, purchases: 800, purchaseBreakdown: [], invoicePurchases: 800,
        available: 1300, endingInventory: 500, movementCogs: 800, cogsPercentOfGrossRevenue: 80,
        contributingBranches: ["Adliya"], missingBranches: [], missingReports: [],
    };
}

const november: ProfitAndLoss = {
    period: "2026-11",
    grossRevenue: 1000, appFees: 0, netRevenue: 1000,
    recipeCogs: 300, grossProfit: 260,
    operatingExpenses: 150, notApplicable: 0, operatingProfit: 110,
    capex: 0, financing: 0, ownerWithdrawals: 60, adjustments: 0,
    netProfit: 50, unclassified: 0,
    reconciliation: {
        ledgerCogsPurchases: 800, invoicePurchases: 800, ledgerVsInvoices: 0,
        openingInventory: 500, endingInventory: 500, inventoryDelta: 0,
        movementCogs: 800, recipeCogs: 300, unexplainedVariance: 400,
        variancePercentOfGrossRevenue: 40, netCashMovement: -50, complete: true,
        recordedWriteOffs: 100, spoilage: 40, otherWriteOffs: 60,
    },
    flags: [],
    waste: 40, staffMeals: 30, compsMarketing: 20, ownerWithdrawalsInKind: 10,
    cogs: 740,
};

function renderCard(): void {
    // December has inventory figures but no P&L row.
    render(<InventoryCogsCard months={[inventoryMonth("2026-11"), inventoryMonth("2026-12")]} profitAndLoss={[november]}/>);
}

function labels(): (string | null)[] {
    return screen.getAllByRole("row").map(row => row.querySelector("td, th")?.textContent ?? null);
}

// Found by its text rather than by role name: the hinted labels sit in a Tooltip, which overrides
// the row's accessible name with the hint.
function cellsOfRow(label: string): (string | null)[] {
    const row = screen.getByText(label).closest("tr");
    if (row === null) throw new Error(`No row for ${label}`);
    return within(row).getAllByRole("cell").map(cell => cell.textContent);
}

describe("InventoryCogsCard spoilage entry memo rows", () => {
    it("puts Spoilage immediately above the unexplained variance, with Staff food, comps & personal use above it", () => {
        renderCard();

        const rows = labels();
        const spoilage = rows.indexOf("Spoilage");
        expect(spoilage).toBeGreaterThan(-1);
        expect(rows[spoilage + 1]).toBe("Unexplained variance (waste / yield / theft)");
        expect(rows[spoilage - 1]).toBe("Staff food, comps & personal use");
        expect(rows[spoilage - 2]).toBe("Recipe COGS");
    });

    it("no longer shows a combined recorded spoilage entries row", () => {
        renderCard();

        expect(labels()).not.toContain("Recorded spoilage list");
    });

    it("shows the matching P&L month's figures, and an em dash for a month with no P&L row", () => {
        renderCard();

        expect(cellsOfRow("Spoilage")).toEqual(["Spoilage", "40.000", "—"]);
        expect(cellsOfRow("Staff food, comps & personal use")).toEqual(["Staff food, comps & personal use", "60.000", "—"]);
    });

    it("adds up: movement COGS − recipe COGS − spoilage − staff food, comps & personal use is the unexplained variance", () => {
        renderCard();

        // 800 − 300 − 40 − 60 = 400, exactly what the server sent.
        expect(cellsOfRow("Unexplained variance (waste / yield / theft)"))
            .toEqual(["Unexplained variance (waste / yield / theft)", "400.000", "—"]);
    });

    it("says what spoilage covers and why it leaves the variance", async () => {
        renderCard();

        await userEvent.hover(screen.getByText("Spoilage"));

        expect(await screen.findByText(
            "Spoilage, cancelled orders and testing recorded on POS, at cost. Recorded waste, so it is taken out of the variance below."
        )).toBeTruthy();
    });

    it("says what the staff food, comps & personal use are and why they leave the variance", async () => {
        renderCard();

        await userEvent.hover(screen.getByText("Staff food, comps & personal use"));

        expect(await screen.findByText(
            "Staff meals, comps / marketing and withdrawals in kind recorded on POS, at cost. They left stock for a known reason, so they are taken out of the variance below."
        )).toBeTruthy();
    });

    it("still shows both spoilage entry rows when stock-movement COGS is missing and the variance cannot be computed", () => {
        // The write-offs are known from POS whatever the stock count says; only the variance needs the count.
        const noCount: ProfitAndLoss = {
            ...november,
            reconciliation: { ...november.reconciliation, movementCogs: null, unexplainedVariance: null },
        };
        render(<InventoryCogsCard months={[{ ...inventoryMonth("2026-11"), movementCogs: null }]} profitAndLoss={[noCount]}/>);

        expect(cellsOfRow("Spoilage")).toEqual(["Spoilage", "40.000"]);
        expect(cellsOfRow("Staff food, comps & personal use")).toEqual(["Staff food, comps & personal use", "60.000"]);
        expect(cellsOfRow("Unexplained variance (waste / yield / theft)"))
            .toEqual(["Unexplained variance (waste / yield / theft)", "—"]);
    });

    it("prints em dashes, without throwing, against a server that predates the spoilage split", () => {
        // Round-trips through JSON as the wire would, without the fields an older server never sent.
        const legacy: ProfitAndLoss = JSON.parse(JSON.stringify(november,
            (key: string, value: unknown) => key === "spoilage" || key === "otherWriteOffs" ? undefined : value));
        render(<InventoryCogsCard months={[inventoryMonth("2026-11")]} profitAndLoss={[legacy]}/>);

        expect(cellsOfRow("Spoilage")).toEqual(["Spoilage", "—"]);
        expect(cellsOfRow("Staff food, comps & personal use")).toEqual(["Staff food, comps & personal use", "—"]);
    });

    it("says the variance subtracts spoilage and the staff food, comps & personal use", async () => {
        renderCard();

        await userEvent.hover(screen.getByText("Unexplained variance (waste / yield / theft)"));

        expect(await screen.findByText(/− spoilage − staff food, comps & personal use/)).toBeTruthy();
    });
});
