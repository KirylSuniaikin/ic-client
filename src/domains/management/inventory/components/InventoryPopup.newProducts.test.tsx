import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import InventoryPopup from "./InventoryPopup";
import { fetchProducts, getReport } from "../../../../shared/api/management";
import type { IBranch, IUser, ProductTO, ReportTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

const mockFetchProducts = jest.mocked(fetchProducts);
const mockGetReport = jest.mocked(getReport);

const branch: IBranch = {
    id: "branch-uuid",
    externalId: "ext-1",
    branchNo: 1,
    branchName: "Main",
    locale: "en",
    latitude: null,
    longitude: null,
};
const author: IUser = { id: 1, userName: "admin" };

function product(id: number, name: string, isInventory: boolean): ProductTO {
    return { id, name, targetPrice: 10, price: 5, isInventory, isPurchasable: true, isBundle: false, topVendor: "" };
}

const mozzarella = product(1, "Mozzarella", true);
const savedReport: ReportTO = {
    id: 7,
    title: "Dec-26-EN-MAIN-admin",
    branchNo: 1,
    userId: 1,
    finalPrice: 10,
    inventoryProducts: [{ product: mozzarella, kitchenQuantity: 1, storageQuantity: 1, finalPrice: 10 }],
};

function renderSavedReport(): void {
    render(
        <InventoryPopup open={true} mode="edit" reportId={7} branch={branch} author={author}
                        onClose={jest.fn<void, []>()} onSaved={jest.fn<void, []>()} />,
    );
}

describe("InventoryPopup: products added after the report was created", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetReport.mockResolvedValue(savedReport);
    });

    it("adds a row for an inventory product the saved report has none for", async () => {
        mockFetchProducts.mockResolvedValue([mozzarella, product(2, "Truffle oil", true), product(3, "Napkins", false)]);
        renderSavedReport();

        expect(await screen.findByText("Truffle oil")).toBeTruthy();
        expect(screen.getAllByText("Mozzarella")).toHaveLength(1);
        expect(screen.queryByText("Napkins")).toBeNull();
    });

    it("still opens the saved report when the product catalog fails to load", async () => {
        mockFetchProducts.mockRejectedValue(new Error("offline"));
        renderSavedReport();

        expect(await screen.findByText("Mozzarella")).toBeTruthy();
        expect(screen.queryByText("offline")).toBeNull();
    });
});
