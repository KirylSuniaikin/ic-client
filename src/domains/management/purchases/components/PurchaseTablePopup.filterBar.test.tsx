import { jest, describe, it, expect, beforeEach, beforeAll, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { PurchaseTablePopup } from "./PurchaseTablePopup";
import {
    fetchProducts,
    fetchVendors,
    getPurchaseReport,
    getUser,
} from "../../../../shared/api/management";
import type { IBranch, ProductTO } from "../../inventory/types";
import { closeSheetList, openSheetList, pickSheetOption, sheetOverviewShown } from "../../_shared/components/filterSheetTestHelpers";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

// jsdom's test environment lacks crypto.randomUUID (used by mkEmptyInvoice/mkEmptyLine).
let uuidCounter = 0;
beforeAll(() => {
    if (typeof globalThis.crypto === "undefined" || typeof globalThis.crypto.randomUUID !== "function") {
        Object.defineProperty(globalThis, "crypto", {
            value: { randomUUID: () => { uuidCounter += 1; return `test-uuid-${uuidCounter}`; } },
            configurable: true,
        });
    }
});

const branch: IBranch = {
    id: "branch-uuid", externalId: "ext-1", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null,
};

const flour: ProductTO = {
    id: 1, name: "Flour", targetPrice: 7, price: 7, isInventory: true, isPurchasable: true, isBundle: false, topVendor: "Acme",
};
const milk: ProductTO = {
    id: 2, name: "Milk", targetPrice: 1, price: 1, isInventory: true, isPurchasable: true, isBundle: false, topVendor: "Gulf",
};

function stubMatchMedia(isPhone: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: isPhone, media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

// One DatePicker per invoice header, so DD.MM.YYYY inputs in DOM order are the invoices shown.
function dateCellValues(): string[] {
    return screen.queryAllByDisplayValue(/^\d{2}\.\d{2}\.\d{4}$/).map(i => (i as HTMLInputElement).value);
}

/** Acme's flour on the 10th (10 BD), Gulf's milk on the 20th (20 BD). */
async function openReport(): Promise<void> {
    jest.mocked(fetchProducts).mockResolvedValue([flour, milk]);
    jest.mocked(fetchVendors).mockResolvedValue([{ id: 1, vendorName: "Acme" }, { id: 2, vendorName: "Gulf" }]);
    jest.mocked(getUser).mockResolvedValue({ id: 1, userName: "admin" });
    jest.mocked(getPurchaseReport).mockResolvedValue({
        id: 7,
        title: "jul-26-bh-admin",
        finalPrice: 30,
        userId: 1,
        purchaseDate: "2026-07-14",
        invoices: [
            {
                id: 1, invoiceDate: "2026-07-10", vendorName: "Acme", paid: true, finalPrice: 10, hasImage: false,
                products: [{ product: flour, quantity: 1, finalPrice: 10, price: 10 }],
            },
            {
                id: 2, invoiceDate: "2026-07-20", vendorName: "Gulf", paid: false, finalPrice: 20, hasImage: false,
                products: [{ product: milk, quantity: 1, finalPrice: 20, price: 20 }],
            },
        ],
    });
    render(<PurchaseTablePopup open mode="edit" purchaseId={7} userId={1} branch={branch} onClose={jest.fn<void, []>()} />);
    await waitFor(() => expect(dateCellValues()).toEqual(["20.07.2026", "10.07.2026"]));
}

const count = (): string => screen.getByTestId("table-filter-count").textContent ?? "";

describe("PurchaseTablePopup filter bar", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    describe("on a PC", () => {
        it("shows the report total once, in the top bar, with no caption line above it", async () => {
            await openReport();

            expect(screen.getAllByTestId("table-total").map(t => t.textContent)).toEqual(["30.000 BD"]);
            expect(within(screen.getByRole("banner")).getByTestId("table-total")).toBeTruthy();
            expect(screen.getAllByText("Total")).toHaveLength(1);
        });

        it("adds an invoice from an Add button in the top bar, with Collapse and Expand beside the sort", async () => {
            await openReport();

            const add = within(screen.getByRole("banner")).getByRole("button", { name: "Add invoice" });
            expect(add.textContent).toBe("Add");
            expect(add.classList.contains("MuiFab-root")).toBe(false);
            expect(document.querySelector(".MuiFab-root")).toBeNull();
            expect(screen.getByTestId("collapse-all").textContent).toBe("Collapse");
            expect(screen.getByTestId("expand-all").textContent).toBe("Expand");
        });

        it("offers a search, a Vendor pill of the report's vendors and the invoice count", async () => {
            await openReport();

            expect(screen.getByRole("textbox", { name: "Search product or vendor" })).toBeTruthy();
            expect(count()).toBe("2 of 2");
            fireEvent.click(screen.getByRole("button", { name: "Filter by Vendor" }));
            expect(screen.getAllByRole("menuitemcheckbox").map(i => i.textContent)).toEqual(["Acme", "Gulf"]);
            expect(screen.queryByRole("button", { name: "Filter & sort" })).toBeNull();
        });

        it("narrows to the ticked vendors, and Clear shows every invoice again", async () => {
            await openReport();

            fireEvent.click(screen.getByRole("button", { name: "Filter by Vendor" }));
            fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Gulf" }));
            fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

            await waitFor(() => expect(dateCellValues()).toEqual(["20.07.2026"]));
            expect(count()).toBe("1 of 2");
            expect(screen.getByRole("button", { name: "Vendor: Gulf" })).toBeTruthy();
            // The total is still the whole report's: it is what saves.
            expect(screen.getByTestId("table-total").textContent).toBe("30.000 BD");

            fireEvent.click(screen.getByRole("button", { name: "Clear" }));
            await waitFor(() => expect(dateCellValues()).toEqual(["20.07.2026", "10.07.2026"]));
            expect(count()).toBe("2 of 2");
        });

        it("finds an invoice by a product on it and says when nothing matches", async () => {
            await openReport();

            fireEvent.change(screen.getByRole("textbox", { name: "Search product or vendor" }), { target: { value: "flo" } });
            await waitFor(() => expect(dateCellValues()).toEqual(["10.07.2026"]));

            fireEvent.change(screen.getByRole("textbox", { name: "Search product or vendor" }), { target: { value: "sugar" } });
            await waitFor(() => expect(dateCellValues()).toEqual([]));
            expect(screen.getByTestId("purchase-no-match").textContent).toBe("No invoices match the filters");
        });

        it("keeps an invoice added while filtered in view", async () => {
            await openReport();
            fireEvent.click(screen.getByRole("button", { name: "Filter by Vendor" }));
            fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Gulf" }));
            fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
            await waitFor(() => expect(count()).toBe("1 of 2"));

            fireEvent.click(screen.getByTestId("add-invoice"));
            fireEvent.click(await screen.findByTestId("chooser-manual"));

            await waitFor(() => expect(count()).toBe("2 of 3"));
        });

        it("keeps sorting on the Date and Unpaid buttons", async () => {
            await openReport();

            fireEvent.click(screen.getByTestId("sort-invoiceDate"));
            await waitFor(() => expect(dateCellValues()).toEqual(["10.07.2026", "20.07.2026"]));
            expect(screen.getByTestId("sort-unpaid")).toBeTruthy();
        });
    });

    describe("on a phone", () => {
        beforeEach(() => {
            stubMatchMedia(true);
        });

        it("shows the bare total in the top bar, the title on one line, and one expand toggle on the filter row", async () => {
            await openReport();

            const bar = screen.getByRole("banner");
            expect(within(bar).getByTestId("table-total").textContent).toBe("30.000 BD");
            expect(within(bar).queryByText("Total")).toBeNull();
            expect(within(bar).getByRole("heading").classList.contains("MuiTypography-noWrap")).toBe(true);
            expect(screen.queryByTestId("purchase-toolbar")).toBeNull();
            expect(screen.queryByTestId("collapse-all")).toBeNull();
            const toggle = screen.getByTestId("toggle-all");
            expect(toggle.parentElement?.contains(screen.getByRole("button", { name: "Filter & sort" }))).toBe(true);
            expect(toggle.parentElement?.contains(screen.getByTestId("table-filter-count"))).toBe(true);
            // The report opens with every invoice shut, so the toggle opens them; then it shuts them.
            expect(toggle.getAttribute("aria-label")).toBe("Expand all invoices");
            fireEvent.click(toggle);
            expect(toggle.getAttribute("aria-label")).toBe("Collapse all invoices");
            fireEvent.click(toggle);
            expect(toggle.getAttribute("aria-label")).toBe("Expand all invoices");
            expect(screen.getByRole("button", { name: "Add invoice" }).classList.contains("MuiFab-root")).toBe(true);
        });

        it("sorts from the Filter & sort sheet instead of the Date and Unpaid buttons", async () => {
            await openReport();
            expect(screen.queryByTestId("sort-invoiceDate")).toBeNull();
            expect(screen.getByTestId("toggle-all")).toBeTruthy();

            fireEvent.click(screen.getByRole("button", { name: "Filter & sort" }));
            expect(openSheetList("Sort by"))
                .toEqual(["Newest first", "Oldest first", "Unpaid first", "Paid first"]);
            pickSheetOption("Oldest first");

            await waitFor(() => expect(dateCellValues()).toEqual(["10.07.2026", "20.07.2026"]));
        });

        it("filters by vendor from the sheet, shows it as a chip, and Clear all drops it", async () => {
            await openReport();

            fireEvent.click(screen.getByRole("button", { name: "Filter & sort" }));
            openSheetList("Vendor");
            pickSheetOption("Acme");
            closeSheetList();
            fireEvent.click(screen.getByRole("button", { name: /^Show \d+ rows?$/ }));
            await waitFor(() => expect(sheetOverviewShown()).toBe(false));

            await waitFor(() => expect(dateCellValues()).toEqual(["10.07.2026"]));
            expect(screen.getByRole("button", { name: "Filter & sort · 1" })).toBeTruthy();
            expect(screen.getByRole("button", { name: "Acme" })).toBeTruthy();

            fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
            await waitFor(() => expect(dateCellValues()).toEqual(["20.07.2026", "10.07.2026"]));
        });
    });
});
