import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaMenuTab } from "./KeetaMenuTab";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import {
    fetchKeetaCategories,
    fetchKeetaGroups,
    fetchKeetaProducts,
    fetchKeetaSyncs,
    reorderKeetaProducts,
} from "../../../../../shared/api/keeta";
import { makeCategory, makeProductSummary } from "../../keetaCatalogFixtures.testutil";
import { BRANCHES, makeStatus } from "../../keetaFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockCategories = jest.mocked(fetchKeetaCategories);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockGroups = jest.mocked(fetchKeetaGroups);
const mockHistory = jest.mocked(fetchKeetaSyncs);
const mockReorderProducts = jest.mocked(reorderKeetaProducts);

const PIZZA = makeCategory({ id: 1, displayName: "Pizza", productCount: 2 });
const DRINKS = makeCategory({ id: 2, code: "cat-2", name: "Drinks", displayName: "Drinks", displayNameAr: null, productCount: 1, sequence: 20 });
const PEPPERONI = makeProductSummary({ id: 11, categoryId: 1, displayName: "Pepperoni Medium" });
const MARGHERITA = makeProductSummary({ id: 12, code: "spu-12", categoryId: 1, displayName: "Margherita Medium", sequence: 20 });
const COLA = makeProductSummary({ id: 21, code: "spu-21", categoryId: 2, displayName: "Cola", sequence: 10 });
const WATER = makeProductSummary({ id: 22, code: "spu-22", categoryId: 2, displayName: "Water", sequence: 20 });

function renderTab(): void {
    render(
        <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
            <KeetaMenuTab status={makeStatus()} />
        </ManagementBranchScopeProvider>
    );
}

function productNames(): string[] {
    return screen.getAllByTestId(/^keeta-product-open-/).map(row => row.textContent ?? "");
}

beforeEach(() => {
    // The cards fold and remember it in localStorage, which outlives a test.
    window.localStorage.clear();
    mockCategories.mockResolvedValue([PIZZA, DRINKS]);
    mockGroups.mockResolvedValue([]);
    mockHistory.mockResolvedValue([]);
    mockProducts.mockImplementation(async categoryId => (categoryId === 2 ? [COLA, WATER] : [PEPPERONI, MARGHERITA]));
});

describe("KeetaMenuTab: the catalog editors and the sync panel on one screen", () => {
    it("lists the categories, the products of the first one, and the sync panel", async () => {
        renderTab();

        await screen.findByTestId("keeta-product-row-11");

        expect(screen.getByTestId("keeta-category-row-1")).toBeTruthy();
        expect(screen.getByTestId("keeta-category-row-2")).toBeTruthy();
        expect(productNames()).toEqual([
            expect.stringContaining("Pepperoni Medium"),
            expect.stringContaining("Margherita Medium"),
        ]);
        expect(screen.getByTestId("keeta-sync-panel")).toBeTruthy();
    });

    it("shows the products of the category picked in the category list", async () => {
        renderTab();
        await screen.findByTestId("keeta-product-row-11");

        fireEvent.click(screen.getByTestId("keeta-category-select-2"));

        await screen.findByTestId("keeta-product-row-21");
        expect(screen.queryByTestId("keeta-product-row-11")).toBeNull();
        expect(screen.getByTestId("keeta-product-list").textContent).toContain("Products in Drinks");
        expect(mockProducts).toHaveBeenLastCalledWith(2);
    });

    it("reorders the products of the category that is open, not of the first one", async () => {
        mockReorderProducts.mockResolvedValue([{ ...WATER, sequence: 10 }, { ...COLA, sequence: 20 }]);
        renderTab();
        await screen.findByTestId("keeta-product-row-11");
        fireEvent.click(screen.getByTestId("keeta-category-select-2"));
        await screen.findByTestId("keeta-product-row-21");

        fireEvent.keyDown(screen.getByTestId("keeta-product-21-handle"), { key: "ArrowDown" });

        await waitFor(() => expect(mockReorderProducts).toHaveBeenCalledWith(2, [22, 21]));
        await waitFor(() => expect(productNames()[0]).toContain("Water"));
    });

    it("keeps the category list when the products of one category cannot be read", async () => {
        mockProducts.mockRejectedValue(new Error("boom"));
        renderTab();

        const alert = await screen.findByTestId("keeta-products-error");

        expect(alert.textContent).toContain("boom");
        expect(within(screen.getByTestId("keeta-category-list")).queryAllByTestId(/^keeta-category-row-/)).toHaveLength(2);
    });
});
