import {jest, describe, it, expect, beforeEach, afterEach} from "@jest/globals";
import React from "react";
import {fireEvent, render, screen, waitFor, within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {ConsumptionStatistics} from "./ConsumptionStatistics";
import {fetchLatestConsumptionReport, fetchSpendHistory} from "../../../../shared/api/management";
import {ConsumptionReportTO, SpendHistoryTO} from "../types";

// The card starts collapsed and unmounts its body, so open it before looking inside.
function renderExpanded(ui: React.ReactElement): ReturnType<typeof render> {
    const view = render(ui);
    fireEvent.click(screen.getByRole("button", {name: /^Expand /}));
    return view;
}

jest.mock("../../../../shared/api/management");
// The grid itself needs TextEncoder (absent in jsdom) and is not what is under test: rows are
// filtered before they reach it, so the stub only exposes how many rows it was handed.
jest.mock("@mui/x-data-grid", () => ({
    DataGrid: ({rows}: {rows: unknown[]}) => <div data-testid="grid-rows">{rows.length}</div>,
}));

const report: ConsumptionReportTO = {
    id: 1,
    title: "oct-26-consumption",
    branchNo: 1,
    userId: 1,
    finalPrice: 165.5,
    consumptionProducts: [
        {productName: "Mozzarella", spent: 100, quantity: 10, finalPrice: 100, vendorName: "Gulf Dairy"},
        {productName: "Mozzarella Light", spent: 20.5, quantity: 4, finalPrice: 20.5, vendorName: "Gulf Dairy"},
        {productName: "Flour", spent: 40, quantity: 8, finalPrice: 40, vendorName: "Mill Co"},
        {productName: "Napkins", spent: 5, quantity: 2, finalPrice: 5, vendorName: null},
    ],
};

const total = () => screen.getByTestId("table-total").textContent;
const count = () => screen.getByTestId("table-filter-count").textContent;

async function renderLoaded() {
    jest.mocked(fetchLatestConsumptionReport).mockResolvedValue(report);
    renderExpanded(<ConsumptionStatistics branchId="b1"/>);
    await waitFor(() => expect(total()).toContain("165.500"));
}

async function pickVendor(option: string) {
    await userEvent.click(screen.getByRole("button", {name: "Filter by Vendor"}));
    await userEvent.click(await screen.findByRole("menuitem", {name: option}));
}

describe("ConsumptionStatistics header total and filters", () => {
    it("totals every product in the header while nothing is filtered", async () => {
        await renderLoaded();

        expect(count()).toBe("4 of 4");
        expect(screen.getByTestId("grid-rows").textContent).toBe("4");
        expect(screen.queryByRole("button", {name: "Clear"})).toBeNull();
    });

    it("totals only the chosen vendor's products and marks the pill", async () => {
        await renderLoaded();

        await pickVendor("Gulf Dairy");

        expect(total()).toContain("120.500");
        expect(count()).toBe("2 of 4");
        expect(screen.getByRole("button", {name: "Vendor: Gulf Dairy"})).toBeTruthy();
        expect(screen.getByTestId("grid-rows").textContent).toBe("2");
    });

    it("totals the products that have no vendor", async () => {
        await renderLoaded();

        await pickVendor("No vendor");

        expect(total()).toContain("5.000");
        expect(count()).toBe("1 of 4");
    });

    it("narrows the total further when the name search is also used", async () => {
        await renderLoaded();

        await pickVendor("Gulf Dairy");
        await userEvent.type(screen.getByPlaceholderText("Search product"), "light");

        expect(total()).toContain("20.500");
        expect(count()).toBe("1 of 4");
    });

    it("clears the search and the vendor with Clear", async () => {
        await renderLoaded();
        await pickVendor("Gulf Dairy");
        await userEvent.type(screen.getByPlaceholderText("Search product"), "light");

        await userEvent.click(screen.getByRole("button", {name: "Clear"}));

        expect(total()).toContain("165.500");
        expect(count()).toBe("4 of 4");
        expect(screen.getByRole("button", {name: "Filter by Vendor"})).toBeTruthy();
    });
});

describe("ConsumptionStatistics on a phone", () => {
    const realMatchMedia = window.matchMedia;
    beforeEach(() => {
        // The theme's "down sm" query answers true: a phone-width window.
        Object.defineProperty(window, "matchMedia", {
            writable: true, configurable: true,
            value: (query: string) => ({
                matches: true, media: query, onchange: null,
                addListener: () => undefined, removeListener: () => undefined,
                addEventListener: () => undefined, removeEventListener: () => undefined,
                dispatchEvent: () => false,
            }),
        });
    });
    afterEach(() => {
        Object.defineProperty(window, "matchMedia", {writable: true, configurable: true, value: realMatchMedia});
    });

    it("lists the products instead of the grid, sorted from the Filter & sort sheet", async () => {
        await renderLoaded();

        const names = () => within(screen.getByTestId("consumption-list")).getAllByText(/^(Mozzarella|Mozzarella Light|Flour|Napkins)$/)
            .map(n => n.textContent);
        expect(screen.queryByTestId("grid-rows")).toBeNull();
        expect(names()).toEqual(["Mozzarella", "Flour", "Mozzarella Light", "Napkins"]);

        await userEvent.click(screen.getByRole("button", {name: "Filter & sort"}));
        await userEvent.click(await screen.findByRole("button", {name: /^Sort by:/}));
        await userEvent.click(screen.getByRole("menuitemradio", {name: "Name, A → Z"}));

        expect(names()).toEqual(["Flour", "Mozzarella", "Mozzarella Light", "Napkins"]);
    });

    it("shows only the title, download and expand while shut; the total once inside when open", async () => {
        jest.mocked(fetchLatestConsumptionReport).mockResolvedValue(report);
        render(<ConsumptionStatistics branchId="b1"/>);

        await screen.findByRole("button", {name: "Expand oct-26-consumption"});
        expect(screen.queryByTestId("table-total")).toBeNull();
        expect(screen.queryByText(/165\.500/)).toBeNull();

        await userEvent.click(screen.getByRole("button", {name: /^Expand /}));
        expect(screen.getAllByText(/165\.500/)).toHaveLength(1);
        expect(screen.getByRole("button", {name: "Show 6 month purchase history"})).toBeTruthy();
    });

    it("shows a chosen vendor as a chip that clears it", async () => {
        await renderLoaded();
        await userEvent.click(screen.getByRole("button", {name: "Filter & sort"}));
        await userEvent.click(await screen.findByRole("button", {name: "Vendor: All"}));
        await userEvent.click(screen.getByRole("menuitemradio", {name: "Mill Co"}));
        await userEvent.click(screen.getByRole("button", {name: "Show 1 row"}));

        expect(count()).toBe("1 of 4");
        await userEvent.click(screen.getByTestId("CancelIcon"));

        expect(count()).toBe("4 of 4");
    });
});

describe("ConsumptionStatistics spend history popup", () => {
    const history: SpendHistoryTO = {
        months: ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]
            .map((month, i) => ({month, spent: i === 5 ? 120 : 0})),
        products: [{
            productName: "Mozzarella",
            spent: 120,
            changePercent: 20,
            prices: ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]
                .map((month, i) => ({month, unitPrice: i === 0 ? 10 : i === 5 ? 12 : null})),
        }],
    };

    it("asks for the filtered vendor's history when the header total is pressed", async () => {
        jest.mocked(fetchSpendHistory).mockResolvedValue(history);
        await renderLoaded();
        await pickVendor("Gulf Dairy");

        await userEvent.click(screen.getByRole("button", {name: "Show 6 month purchase history"}));

        expect(fetchSpendHistory).toHaveBeenCalledWith("b1", "Gulf Dairy", "");
        const dialog = await screen.findByRole("dialog");
        expect(await within(dialog).findByTestId("price-card")).toBeTruthy();
        expect(within(dialog).getByText("+20.0%")).toBeTruthy();
        expect(within(dialog).getAllByTestId("spend-bar")).toHaveLength(6);
    });
});
