import { describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WriteOffsCard from "./WriteOffsCard";
import type { WriteOffItemTotal, WriteOffMonth, WriteOffReport, WriteOffStaffTotal } from "../../types";
import type { WriteOffReason, WriteOffReasonOption } from "../../../writeoffs/types";

// The backend's labels and groups, in WriteOffReason declaration order — the order the server sends.
const REASONS: WriteOffReasonOption[] = [
    { reason: "SPOILAGE", label: "Spoilage", group: "WASTE" },
    { reason: "CANCELLED_ORDER", label: "Cancelled Order", group: "WASTE" },
    { reason: "TESTING", label: "Testing", group: "WASTE" },
    { reason: "STAFF_FOOD", label: "Staff Food", group: "STAFF_MEALS" },
    { reason: "BUSINESS_EXPENSE", label: "Business Expenses", group: "COMPS_MARKETING" },
    { reason: "MARKETING", label: "Marketing", group: "COMPS_MARKETING" },
    { reason: "KITCHEN_MANUAL", label: "Kitchen manual", group: "COMPS_MARKETING" },
    { reason: "PERSONAL_USE", label: "Personal Use", group: "OWNER_WITHDRAWAL_IN_KIND" },
    { reason: "FAMILY_USE", label: "Family Use", group: "OWNER_WITHDRAWAL_IN_KIND" },
    { reason: "FRIENDS", label: "Friends", group: "OWNER_WITHDRAWAL_IN_KIND" },
];

type ReasonFigures = [total: number, lines: number, uncostedLines: number];

// Test data, not client logic: builds the server's shape (all ten reasons, group fields filled in)
// from the few reasons a test cares about.
function writeOffMonth(period: string, perReason: Partial<Record<WriteOffReason, ReasonFigures>>): WriteOffMonth {
    const byReason = REASONS.map(r => {
        const [total, lines, uncostedLines] = perReason[r.reason] ?? [0, 0, 0];
        return { ...r, total, lines, uncostedLines };
    });
    const groupTotal = (group: WriteOffReasonOption["group"]): number =>
        byReason.filter(r => r.group === group).reduce((sum, r) => sum + r.total, 0);
    return {
        period,
        waste: groupTotal("WASTE"),
        staffMeals: groupTotal("STAFF_MEALS"),
        compsMarketing: groupTotal("COMPS_MARKETING"),
        ownerWithdrawalsInKind: groupTotal("OWNER_WITHDRAWAL_IN_KIND"),
        total: byReason.reduce((sum, r) => sum + r.total, 0),
        lines: byReason.reduce((sum, r) => sum + r.lines, 0),
        uncostedLines: byReason.reduce((sum, r) => sum + r.uncostedLines, 0),
        importedLines: 0,
        byReason,
    };
}

function writeOffReport(months: WriteOffMonth[], overrides: Partial<WriteOffReport> = {}): WriteOffReport {
    return {
        months,
        total: months.reduce((sum, m) => sum + m.total, 0),
        uncostedLines: months.reduce((sum, m) => sum + m.uncostedLines, 0),
        importedLines: 0,
        topItems: [],
        byStaff: [],
        ...overrides,
    };
}

// Each group's reasons are distinct powers of two, so every group figure and the total are sums
// that only one combination of reasons can produce.
const POWERS_OF_TWO = writeOffMonth("2026-11", {
    SPOILAGE: [1, 1, 0], CANCELLED_ORDER: [2, 1, 0], TESTING: [4, 1, 0],
    STAFF_FOOD: [8, 1, 0],
    BUSINESS_EXPENSE: [16, 1, 0], MARKETING: [32, 1, 0], KITCHEN_MANUAL: [64, 1, 0],
    PERSONAL_USE: [128, 1, 0], FAMILY_USE: [256, 1, 0], FRIENDS: [512, 1, 0],
});

const mozzarella: WriteOffItemTotal = {
    itemType: "PRODUCT", itemId: 41, itemName: "Mozzarella", unit: "GRAMS",
    quantity: 2500, totalCost: 6.25, lines: 3, uncostedLines: 0,
};
const pepperoni: WriteOffItemTotal = {
    itemType: "MENU_ITEM", itemId: 7, itemName: "Pepperoni Pizza Medium", unit: "PIECES",
    quantity: 2, totalCost: 4.5, lines: 3, uncostedLines: 1,
};
const ali: WriteOffStaffTotal = { staffId: 12, name: "Ali", totalCost: 55, lines: 5, uncostedLines: 0 };
const sheetAli: WriteOffStaffTotal = { staffId: null, name: "Ali", totalCost: 3.2, lines: 2, uncostedLines: 1 };

function rowLabels(table: HTMLElement): (string | null)[] {
    return within(table).getAllByRole("row").map(row => row.querySelector("td, th")?.textContent ?? null);
}

function cellsOfRow(label: string): (string | null)[] {
    const row = screen.getByText(label).closest("tr");
    if (row === null) throw new Error(`No row for ${label}`);
    return within(row).getAllByRole("cell").map(cell => cell.textContent);
}

describe("WriteOffsCard", () => {
    describe("monthly totals", () => {
        it("lists each group, then its reasons in server order, then the total", () => {
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO])}/>);

            expect(screen.getByText("Monthly totals")).toBeTruthy();
            expect(rowLabels(screen.getAllByRole("table")[0])).toEqual([
                "Reason",
                "Waste", "Spoilage", "Cancelled Order", "Testing",
                "Staff meals", "Staff Food",
                "Comps / marketing", "Business Expenses", "Marketing", "Kitchen manual",
                "Owner withdrawals in kind", "Personal Use", "Family Use", "Friends",
                "Total",
            ]);
        });

        it("prints each group's figure from the payload, and the month total", () => {
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO])}/>);

            expect(cellsOfRow("Waste")).toEqual(["Waste", "7.000"]);
            expect(cellsOfRow("Staff meals")).toEqual(["Staff meals", "8.000"]);
            expect(cellsOfRow("Comps / marketing")).toEqual(["Comps / marketing", "112.000"]);
            expect(cellsOfRow("Owner withdrawals in kind")).toEqual(["Owner withdrawals in kind", "896.000"]);
            expect(cellsOfRow("Total")).toEqual(["Total", "1,023.000"]);
            expect(cellsOfRow("Kitchen manual")).toEqual(["Kitchen manual", "64.000"]);
        });

        it("reads group figures from the server rather than adding up the reasons", () => {
            // If the client summed, a server rounding difference would make this card disagree
            // with the P&L line the same figure feeds.
            const month = { ...POWERS_OF_TWO, waste: 9.999 };
            render(<WriteOffsCard report={writeOffReport([month])}/>);

            expect(cellsOfRow("Waste")).toEqual(["Waste", "9.999"]);
        });

        it("puts one column per month, labelled short", () => {
            const december = writeOffMonth("2026-12", { SPOILAGE: [3, 1, 0] });
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO, december])}/>);

            const header = within(screen.getAllByRole("table")[0]).getAllByRole("row")[0];
            expect(within(header).getAllByRole("columnheader").map(c => c.textContent))
                .toEqual(["Reason", "Nov 26", "Dec 26"]);
            expect(cellsOfRow("Spoilage")).toEqual(["Spoilage", "1.000", "3.000"]);
        });

        it("prints an em dash, without crashing, for a reason a malformed month left out", () => {
            // The server always sends all ten; a month without one is a payload fault, not a zero.
            const december = writeOffMonth("2026-12", { SPOILAGE: [3, 1, 0] });
            const missingTesting = { ...december, byReason: december.byReason.filter(r => r.reason !== "TESTING") };
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO, missingTesting])}/>);

            expect(cellsOfRow("Testing")).toEqual(["Testing", "4.000", "—"]);
        });

        it("gives a 24-month range one column per month on rows that never wrap", () => {
            const months = Array.from({ length: 24 }, (_, i) => {
                const year = 2025 + Math.floor(i / 12);
                return writeOffMonth(`${year}-${String(i % 12 + 1).padStart(2, "0")}`, { SPOILAGE: [1, 1, 0] });
            });
            render(<WriteOffsCard report={writeOffReport(months)}/>);

            const table = screen.getAllByRole("table")[0];
            const header = within(table).getAllByRole("row")[0];
            expect(within(header).getAllByRole("columnheader")).toHaveLength(25);
            const spoilageCells = within(screen.getByText("Spoilage").closest("tr") as HTMLElement).getAllByRole("cell");
            spoilageCells.forEach(cell => expect(getComputedStyle(cell).whiteSpace).toBe("nowrap"));
            expect(getComputedStyle(table.parentElement as HTMLElement).overflowX).toBe("auto");
        });

        it("prints a zero as 0.000, not an em dash, for a reason nobody used", () => {
            const month = writeOffMonth("2026-11", { SPOILAGE: [5, 2, 0] });
            render(<WriteOffsCard report={writeOffReport([month])}/>);

            expect(cellsOfRow("Friends")).toEqual(["Friends", "0.000"]);
        });
    });

    describe("uncosted markers", () => {
        const withUncosted = writeOffMonth("2026-11", { SPOILAGE: [5, 3, 1], TESTING: [4, 1, 0] });

        it("marks a reason cell and the month total that leave out uncosted lines", () => {
            render(<WriteOffsCard report={writeOffReport([withUncosted])}/>);

            expect(screen.getByTestId("writeoff-uncosted-2026-11-SPOILAGE")).toBeTruthy();
            expect(screen.getByTestId("writeoff-uncosted-2026-11-TOTAL")).toBeTruthy();
            // The figure stays beside the marker: it is understated, not missing.
            expect(cellsOfRow("Spoilage")).toEqual(["Spoilage", "5.000⚠"]);
        });

        it("leaves a fully costed cell unmarked", () => {
            render(<WriteOffsCard report={writeOffReport([withUncosted])}/>);

            expect(screen.queryByTestId("writeoff-uncosted-2026-11-TESTING")).toBeNull();
        });

        it("says how many lines the figure leaves out", async () => {
            render(<WriteOffsCard report={writeOffReport([withUncosted])}/>);

            await userEvent.hover(screen.getByTestId("writeoff-uncosted-2026-11-SPOILAGE"));

            expect(await screen.findByText("1 line could not be costed and is not in this figure")).toBeTruthy();
        });

        it("pluralises the count", async () => {
            const two = writeOffMonth("2026-11", { STAFF_FOOD: [0, 2, 2] });
            render(<WriteOffsCard report={writeOffReport([two])}/>);

            await userEvent.hover(screen.getByTestId("writeoff-uncosted-2026-11-STAFF_FOOD"));

            expect(await screen.findByText("2 lines could not be costed and are not in this figure")).toBeTruthy();
        });

        it("prints 0.000 with the marker, never an em dash, when every line of a cell is uncosted", () => {
            const allUncosted = writeOffMonth("2026-11", { STAFF_FOOD: [0, 2, 2] });
            render(<WriteOffsCard report={writeOffReport([allUncosted])}/>);

            expect(cellsOfRow("Staff Food")).toEqual(["Staff Food", "0.000⚠"]);
            expect(screen.getByTestId("writeoff-uncosted-2026-11-STAFF_FOOD")).toBeTruthy();
        });
    });

    describe("uncosted warning", () => {
        it("says one line could not be costed", () => {
            const month = writeOffMonth("2026-11", { SPOILAGE: [5, 3, 1] });
            render(<WriteOffsCard report={writeOffReport([month])}/>);

            expect(screen.getByRole("alert").textContent).toBe(
                "1 spoilage entry line in this range could not be costed. They are counted but add nothing to any BHD figure, so these totals — and the P&L lines they feed — are understated."
            );
        });

        it("pluralises for several lines", () => {
            const month = writeOffMonth("2026-11", { SPOILAGE: [5, 3, 1], STAFF_FOOD: [0, 2, 2] });
            render(<WriteOffsCard report={writeOffReport([month])}/>);

            expect(screen.getByRole("alert").textContent)
                .toMatch(/^3 spoilage entry lines in this range could not be costed\./);
        });

        it("is absent when every line was costed", () => {
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO])}/>);

            expect(screen.queryByRole("alert")).toBeNull();
        });
    });

    describe("top items", () => {
        it("lists the items in server order with quantity in their own unit, lines and cost", () => {
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO], { topItems: [mozzarella, pepperoni] })}/>);

            expect(screen.getByText("Top items by cost — whole range")).toBeTruthy();
            const table = screen.getAllByRole("table")[1];
            const rows = within(table).getAllByRole("row");
            expect(within(rows[0]).getAllByRole("columnheader").map(c => c.textContent))
                .toEqual(["Item", "Quantity", "Lines", "Cost (BHD)"]);
            expect(within(rows[1]).getAllByRole("cell").map(c => c.textContent))
                .toEqual(["Mozzarella", "2500 g", "3", "6.250"]);
            expect(within(rows[2]).getAllByRole("cell")[0].textContent).toBe("Pepperoni Pizza Medium+1 uncosted");
            expect(within(rows[1]).queryByText(/uncosted/)).toBeNull();
        });

        it("prints an em dash for an item whose quantity is unknown", () => {
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO], { topItems: [{ ...mozzarella, quantity: null }] })}/>);

            const row = within(screen.getAllByRole("table")[1]).getAllByRole("row")[1];
            expect(within(row).getAllByRole("cell")[1].textContent).toBe("—");
        });

        it("shows items that were since deleted by their recorded name", () => {
            // A deleted item has no id any more; the name stored on the entry is all that is left.
            const deletedOnion: WriteOffItemTotal = { ...mozzarella, itemId: null, itemName: "Onion", totalCost: 2 };
            const deletedRanch: WriteOffItemTotal = { ...mozzarella, itemId: null, itemName: "Ranch Sauce", totalCost: 1 };
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO], { topItems: [deletedOnion, deletedRanch] })}/>);

            const rows = within(screen.getAllByRole("table")[1]).getAllByRole("row").slice(1);
            expect(rows.map(row => within(row).getAllByRole("cell")[0].textContent)).toEqual(["Onion", "Ranch Sauce"]);
        });

        it("says so when nothing in the range was costed", () => {
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO])}/>);

            expect(screen.getByText("No costed spoilage entries in this range.")).toBeTruthy();
        });
    });

    describe("by staff", () => {
        it("lists each person with lines and cost, and marks a name typed on the sheet", () => {
            // Both are "Ali": one is a staff account, the other a name from the paper sheet.
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO], { byStaff: [ali, sheetAli] })}/>);

            expect(screen.getByText("By staff member — whole range")).toBeTruthy();
            const table = screen.getAllByRole("table")[1];
            const rows = within(table).getAllByRole("row");
            expect(within(rows[0]).getAllByRole("columnheader").map(c => c.textContent))
                .toEqual(["Name", "Lines", "Cost (BHD)"]);
            expect(within(rows[1]).getAllByRole("cell").map(c => c.textContent)).toEqual(["Ali", "5", "55.000"]);
            expect(within(rows[2]).getAllByRole("cell").map(c => c.textContent))
                .toEqual(["Alinot linked to a staff account+1 uncosted", "2", "3.200"]);
        });

        it("says so when nobody recorded anything", () => {
            render(<WriteOffsCard report={writeOffReport([POWERS_OF_TWO])}/>);

            expect(screen.getByText("No spoilage entries in this range.")).toBeTruthy();
        });
    });

    it("shows only an empty message, with no tables and no warning, for a range with no spoilage entries", () => {
        render(<WriteOffsCard report={writeOffReport([writeOffMonth("2026-11", {}), writeOffMonth("2026-12", {})])}/>);

        expect(screen.getByText("No spoilage entries recorded in this range.")).toBeTruthy();
        expect(screen.queryByRole("table")).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.queryByText("Monthly totals")).toBeNull();
    });
});
