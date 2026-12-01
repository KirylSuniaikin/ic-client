import { describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProfitAndLossCard from "./ProfitAndLossCard";
import type { ProfitAndLoss } from "../../types";

// Phase 2's JSON example month: 100 BHD written off, split 40 / 30 / 20 / 10 across the four groups.
// 800 left stock, so COGS is 800 − 30 − 20 − 10 = 740 = recipe 300 + spoilage 40 + variance 400.
function pnlMonth(overrides: Partial<ProfitAndLoss> = {}): ProfitAndLoss {
    return {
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
        ...overrides,
    };
}

const FIELDS_OLD_SERVERS_LACK = new Set(["waste", "staffMeals", "compsMarketing", "ownerWithdrawalsInKind", "recordedWriteOffs", "cogs"]);

// Round-trips through JSON as the wire would, dropping the fields a server older than Phase 2 never sent.
function fromOldServer(month: ProfitAndLoss): ProfitAndLoss {
    return JSON.parse(JSON.stringify(month, (key: string, value: unknown) => FIELDS_OLD_SERVERS_LACK.has(key) ? undefined : value));
}

// A month with no stock count: COGS is the estimate recipe 300 + spoilage 40, and no variance exists.
function uncountedMonth(period: string): ProfitAndLoss {
    const base = pnlMonth({ period });
    return {
        ...base,
        cogs: 340, grossProfit: 660,
        reconciliation: { ...base.reconciliation, movementCogs: null, unexplainedVariance: null, complete: false },
        flags: ["RECONCILIATION_INCOMPLETE", "COGS_ESTIMATED_NO_STOCK_COUNT"],
    };
}

function labelsOf(table: HTMLElement): (string | null)[] {
    return within(table).getAllByRole("row").slice(1).map(row => row.querySelector("td, th")?.textContent ?? null);
}

// Found by its text rather than by role name: the hinted labels sit in a Tooltip, which overrides
// the row's accessible name with the hint.
function cellsOfRow(label: string): (string | null)[] {
    const row = screen.getByText(label).closest("tr");
    if (row === null) throw new Error(`No row for ${label}`);
    return within(row).getAllByRole("cell").map(cell => cell.textContent);
}

describe("ProfitAndLossCard write-off rows", () => {
    it("puts the COGS parts and the other 'of which' rows under the line that already holds them", () => {
        render(<ProfitAndLossCard months={[pnlMonth()]}/>);

        const statement = screen.getAllByRole("table")[0];

        expect(labelsOf(statement)).toEqual([
            "Gross revenue",
            "App fees",
            "Net revenue",
            "Cost of goods sold",
            "of which recipe COGS",
            "of which spoilage (write-offs)",
            "of which unexplained variance",
            "Gross profit",
            "Operating expenses",
            "of which staff meals (write-offs)",
            "of which comps / marketing (write-offs)",
            "N/A",
            "Operating profit (EBITDA)",
            "Capital expenditure",
            "Financing & interest",
            "Owner withdrawals",
            "of which in kind (write-offs)",
            "Adjustments",
            "Net profit",
            "Unclassified (in no total above)",
        ]);
    });

    it("prints each write-off figure negative, like the line it belongs to", () => {
        render(<ProfitAndLossCard months={[pnlMonth()]}/>);

        expect(cellsOfRow("of which spoilage (write-offs)")).toEqual(["of which spoilage (write-offs)", "-40.000"]);
        expect(cellsOfRow("of which staff meals (write-offs)")).toEqual(["of which staff meals (write-offs)", "-30.000"]);
        expect(cellsOfRow("of which comps / marketing (write-offs)"))
            .toEqual(["of which comps / marketing (write-offs)", "-20.000"]);
        expect(cellsOfRow("of which in kind (write-offs)")).toEqual(["of which in kind (write-offs)", "-10.000"]);
    });

    it("prints a zero, never an em dash, when nothing was written off", () => {
        // An em dash means "cannot tell"; a month with no write-offs is a known zero. The sign is
        // whatever the other negated cost rows print at zero.
        render(<ProfitAndLossCard months={[pnlMonth({ waste: 0 })]}/>);

        expect(cellsOfRow("of which spoilage (write-offs)")[1]).toMatch(/^-?0\.000$/);
    });

    it("shows recorded write-offs in the memo directly before net cash movement, so the memo adds up", () => {
        render(<ProfitAndLossCard months={[pnlMonth()]}/>);

        const memo = screen.getAllByRole("table")[1];
        const labels = within(memo).getAllByRole("row").map(row => row.querySelector("td, th")?.textContent ?? null);

        expect(labels.indexOf("Recorded write-offs (at cost)")).toBe(labels.indexOf("Net cash movement") - 1);
        expect(labels.indexOf("Recorded write-offs (at cost)"))
            .toBe(labels.indexOf("COGS from recipes (part of COGS above)") + 1);
        expect(cellsOfRow("Recorded write-offs (at cost)")).toEqual(["Recorded write-offs (at cost)", "100.000"]);
    });

    it("says net cash movement adds the write-offs back", async () => {
        render(<ProfitAndLossCard months={[pnlMonth()]}/>);

        await userEvent.hover(screen.getByText("Net cash movement"));

        expect(await screen.findByText(/\+ recorded write-offs/)).toBeTruthy();
    });

    describe("uncosted caption", () => {
        it("appears when a month carries WRITE_OFFS_UNCOSTED and explains which rows are understated", async () => {
            render(<ProfitAndLossCard months={[pnlMonth(), pnlMonth({ period: "2026-12", flags: ["WRITE_OFFS_UNCOSTED"] })]}/>);

            expect(screen.getByText("Some write-offs could not be costed")).toBeTruthy();

            await userEvent.hover(screen.getByRole("img", { name: "About uncosted write-offs" }));

            expect(await screen.findByText(
                "Some write-off lines in these months could not be costed. They add nothing to the spoilage, staff meals, comps / marketing and in-kind rows, so those rows are understated. See the Write-offs card."
            )).toBeTruthy();
        });

        it("is absent when every write-off was costed", () => {
            render(<ProfitAndLossCard months={[pnlMonth({ flags: ["UNCLASSIFIED_SPEND"] })]}/>);

            expect(screen.queryByText("Some write-offs could not be costed")).toBeNull();
            expect(screen.queryByRole("img", { name: "About uncosted write-offs" })).toBeNull();
        });

        it("comes after the incomplete-months caption when both apply", () => {
            const both = pnlMonth({
                flags: ["WRITE_OFFS_UNCOSTED"],
                reconciliation: { ...pnlMonth().reconciliation, complete: false },
            });
            render(<ProfitAndLossCard months={[both]}/>);

            const incomplete = screen.getByText("Some months are incomplete");
            const uncosted = screen.getByText("Some write-offs could not be costed");
            expect(incomplete.compareDocumentPosition(uncosted) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        });
    });

    it("prints the memo's recorded write-offs as a real zero when nothing was written off", () => {
        // A month with no write-offs is a known zero; an em dash would claim the figure is missing.
        render(<ProfitAndLossCard months={[pnlMonth({ reconciliation: { ...pnlMonth().reconciliation, recordedWriteOffs: 0 } })]}/>);

        expect(cellsOfRow("Recorded write-offs (at cost)")).toEqual(["Recorded write-offs (at cost)", "0.000"]);
    });

    it("styles the 'of which' rows as a breakdown, deeper and greyed, and COGS as an ordinary cost row", () => {
        // A full-strength row at the same indent would read as a second deduction from the line above.
        render(<ProfitAndLossCard months={[pnlMonth()]}/>);

        ["of which recipe COGS", "of which spoilage (write-offs)", "of which unexplained variance",
            "of which staff meals (write-offs)", "of which comps / marketing (write-offs)", "of which in kind (write-offs)"]
            .forEach(label => {
                const [labelCell, valueCell] = within(screen.getByText(label).closest("tr") as HTMLElement).getAllByRole("cell");
                expect(getComputedStyle(labelCell).paddingLeft).toBe("48px");
                expect(getComputedStyle(labelCell).color).toBe("rgb(138, 128, 122)");
                expect(getComputedStyle(valueCell).color).toBe("rgb(138, 128, 122)");
            });
        const [cogsLabel] = within(screen.getByText("Cost of goods sold").closest("tr") as HTMLElement).getAllByRole("cell");
        expect(getComputedStyle(cogsLabel).paddingLeft).toBe("32px");
        expect(getComputedStyle(cogsLabel).color).not.toBe("rgb(138, 128, 122)");
    });

    describe("hints", () => {
        it.each([
            ["Cost of goods sold", "The actual cost of goods consumed: stock movement (opening + purchases − closing) less the staff meals, comps / marketing and in-kind write-offs, which have lines of their own below. Not cash. Without a stock count it is an estimate: recipe COGS + spoilage, with no variance."],
            ["of which spoilage (write-offs)", "Spoilage, cancelled orders and testing recorded on POS, valued at cost."],
            ["of which unexplained variance", "Stock that left beyond the recipes and every recorded write-off: unrecorded waste, over-portioning, theft or a miscount. Negative when stock was found. An em dash when the month has no stock count — it is never guessed."],
            ["Operating expenses", "Operating-expense ledger spend plus the staff meals and comps / marketing write-offs below, so it is higher than the Monthly expenses OPEX total by exactly those two rows."],
            ["of which staff meals (write-offs)", "Staff food recorded on POS, valued at cost. Already inside operating expenses, and also counted as labour in the Labour cost and Prime cost metrics."],
            ["of which comps / marketing (write-offs)", "Business expenses, marketing and kitchen-manual items recorded on POS, valued at cost. Already inside operating expenses."],
            ["of which in kind (write-offs)", "Personal, family and friends use recorded on POS, valued at cost. Already inside owner withdrawals."],
            ["Recorded write-offs (at cost)", "Everything written off on POS this month, valued at cost. Not cash, so it is added back in net cash movement."],
            ["Net cash movement", "Net profit + stock-movement COGS − purchases (without a stock count: + recipe COGS + recorded write-offs). What the bank balance actually moved by, since neither COGS nor write-offs here are cash."],
        ])("explains %s", async (label, hint) => {
            render(<ProfitAndLossCard months={[pnlMonth()]}/>);

            await userEvent.hover(screen.getByText(label));

            expect(await screen.findByText(hint)).toBeTruthy();
        });
    });

    it("renders an em dash in the write-off and COGS rows, without throwing, against a server that predates them", () => {
        render(<ProfitAndLossCard months={[fromOldServer(pnlMonth())]}/>);

        expect(cellsOfRow("Cost of goods sold")).toEqual(["Cost of goods sold", "—"]);
        expect(cellsOfRow("of which spoilage (write-offs)")).toEqual(["of which spoilage (write-offs)", "—"]);
        expect(cellsOfRow("of which staff meals (write-offs)")).toEqual(["of which staff meals (write-offs)", "—"]);
        expect(cellsOfRow("of which comps / marketing (write-offs)"))
            .toEqual(["of which comps / marketing (write-offs)", "—"]);
        expect(cellsOfRow("of which in kind (write-offs)")).toEqual(["of which in kind (write-offs)", "—"]);
        expect(cellsOfRow("Recorded write-offs (at cost)")).toEqual(["Recorded write-offs (at cost)", "—"]);
    });

    describe("actual COGS", () => {
        it("prints the COGS line and its three parts, which add up to it", () => {
            render(<ProfitAndLossCard months={[pnlMonth()]}/>);

            expect(cellsOfRow("Cost of goods sold")).toEqual(["Cost of goods sold", "-740.000"]);
            expect(cellsOfRow("of which recipe COGS")).toEqual(["of which recipe COGS", "-300.000"]);
            expect(cellsOfRow("of which spoilage (write-offs)")).toEqual(["of which spoilage (write-offs)", "-40.000"]);
            expect(cellsOfRow("of which unexplained variance")).toEqual(["of which unexplained variance", "-400.000"]);
        });

        it("prints a negative variance as a positive figure when stock was found", () => {
            const found = pnlMonth({
                cogs: 290,
                reconciliation: { ...pnlMonth().reconciliation, unexplainedVariance: -50 },
            });
            render(<ProfitAndLossCard months={[found]}/>);

            expect(cellsOfRow("of which unexplained variance")).toEqual(["of which unexplained variance", "50.000"]);
        });

        it("marks only the estimated month and shows an em dash, never a guess, for its variance", () => {
            render(<ProfitAndLossCard months={[pnlMonth({ period: "2026-10" }), uncountedMonth("2026-11")]}/>);

            expect(cellsOfRow("Cost of goods sold")).toEqual(["Cost of goods sold", "-740.000", "-340.000est."]);
            expect(cellsOfRow("of which unexplained variance"))
                .toEqual(["of which unexplained variance", "-400.000", "—"]);
        });

        it("names the estimated months in a note below the statement", async () => {
            render(<ProfitAndLossCard months={[pnlMonth({ period: "2026-10" }), uncountedMonth("2026-11")]}/>);

            expect(screen.getByText("COGS is an estimate for Nov 26 — no stock count, variance not included")).toBeTruthy();

            await userEvent.hover(screen.getByRole("img", { name: "About estimated COGS" }));

            expect(await screen.findByText(/recipe COGS \+ spoilage only/)).toBeTruthy();
        });

        it("shows no estimate note or marker when every month has a stock count", () => {
            render(<ProfitAndLossCard months={[pnlMonth()]}/>);

            expect(screen.queryByText(/COGS is an estimate/)).toBeNull();
            expect(screen.queryByText("est.")).toBeNull();
        });
    });
});
