import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";
import {
    compareKeetaHours,
    createKeetaGroup,
    createKeetaOption,
    deleteKeetaGroup,
    deleteKeetaOption,
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaGroupUsage,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaStatus,
    fetchKeetaStatuses,
    fetchKeetaSyncs,
    mapKeetaShopToBranch,
    pushKeetaHours,
    reorderKeetaOptions,
    replaceKeetaOptionGroups,
    replaceKeetaProductGroups,
    runKeetaConnectionTest,
    setKeetaOptionRelatedProduct,
    syncKeetaMenu,
    updateKeetaGroup,
    updateKeetaOption,
} from "../../../../../shared/api/keeta";
import { makeGroup, makeKeetaCategory, makeProductStatus, makeProductSummary, makeStatuses } from "../../keetaCatalogFixtures.testutil";
import { KeetaModifiersTab } from "./KeetaModifiersTab";

jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);

const EVERY_KEETA_CALL = {
    compareKeetaHours,
    createKeetaGroup,
    createKeetaOption,
    deleteKeetaGroup,
    deleteKeetaOption,
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaGroupUsage,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaStatus,
    fetchKeetaStatuses,
    fetchKeetaSyncs,
    mapKeetaShopToBranch,
    pushKeetaHours,
    reorderKeetaOptions,
    replaceKeetaOptionGroups,
    replaceKeetaProductGroups,
    runKeetaConnectionTest,
    setKeetaOptionRelatedProduct,
    syncKeetaMenu,
    updateKeetaGroup,
    updateKeetaOption,
};

beforeEach(() => {
    window.localStorage.clear();
    mockGroups.mockResolvedValue([makeGroup({ id: 41, role: "CUSTOM" }), makeGroup({ id: 3, role: "EXTRAS_M" })]);
});

describe("KeetaModifiersTab", () => {
    it("renders the hint, word for word", async () => {
        render(<KeetaModifiersTab />);

        expect(screen.getByTestId("keeta-modifiers")).toBeTruthy();
        expect(screen.getByTestId("keeta-modifiers-hint").textContent).toBe(
            "Choice groups and their options, as Keeta shows them. Changes reach Keeta when you press Send to Keeta on the Menu tab; the Sell on Keeta switches reach Keeta at once."
        );
        await screen.findByTestId("keeta-group-row-41");
    });

    it("opens the Choice groups card, which reads the groups once, StrictMode too, and nothing else", async () => {
        render(
            <React.StrictMode>
                <KeetaModifiersTab />
            </React.StrictMode>
        );

        await screen.findByTestId("keeta-group-row-41");
        expect(screen.getByTestId("keeta-modifiers-groups-toggle").textContent).toContain("Choice groups");
        expect(screen.getByTestId("keeta-modifiers-groups-count").textContent).toBe("(2)");
        const called = Object.entries(EVERY_KEETA_CALL)
            .filter(([, fn]) => jest.mocked(fn).mock.calls.length > 0)
            .map(([name]) => name);
        expect(called).toEqual(["fetchKeetaGroups"]);
        expect(mockGroups).toHaveBeenCalledTimes(1);
    });

    it("shows no count while the groups are being read", () => {
        mockGroups.mockImplementation(() => new Promise(() => undefined));
        render(<KeetaModifiersTab />);

        expect(screen.queryByTestId("keeta-modifiers-groups-count")).toBeNull();
        expect(screen.getByTestId("keeta-groups-loading")).toBeTruthy();
    });

    it("reads nothing while the Choice groups card is folded", () => {
        window.localStorage.setItem("keetaAdmin.modifiers.groups", "collapsed");
        render(<KeetaModifiersTab />);

        expect(screen.getByTestId("keeta-modifiers-groups-body").hidden).toBe(true);
        expect(mockGroups).not.toHaveBeenCalled();
    });
});

describe("KeetaModifiersTab: the Products card", () => {
    beforeEach(() => {
        jest.mocked(fetchKeetaProducts).mockResolvedValue([
            makeProductSummary({ id: 12, categoryId: 1, displayName: "Margherita Medium" }),
            makeProductSummary({ id: 30, categoryId: 1, displayName: "Cola" }),
        ]);
        jest.mocked(fetchKeetaCategories).mockResolvedValue([makeKeetaCategory({ id: 1 })]);
        jest.mocked(fetchKeetaStatuses).mockResolvedValue(makeStatuses({ products: [makeProductStatus({ productId: 12 })] }));
    });

    it("reads the Keeta statuses only once the Products card opens", async () => {
        render(
            <React.StrictMode>
                <KeetaModifiersTab />
            </React.StrictMode>
        );
        await screen.findByTestId("keeta-group-row-41");
        expect(fetchKeetaStatuses).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("keeta-modifiers-products-toggle"));

        await screen.findByTestId("keeta-product-status-12");
        expect(fetchKeetaStatuses).toHaveBeenCalledTimes(1);
    });

    it("starts folded and reads no product or category", async () => {
        render(<KeetaModifiersTab />);

        await screen.findByTestId("keeta-group-row-41");
        expect(screen.getByTestId("keeta-modifiers-products-toggle").textContent).toContain("Products");
        expect(screen.getByTestId("keeta-modifiers-products-body").hidden).toBe(true);
        expect(fetchKeetaProducts).not.toHaveBeenCalled();
        expect(fetchKeetaCategories).not.toHaveBeenCalled();
        expect(screen.queryByTestId("keeta-modifiers-products-count")).toBeNull();
    });

    it("reads the products and categories once when opened, StrictMode too, and the groups no second time", async () => {
        render(
            <React.StrictMode>
                <KeetaModifiersTab />
            </React.StrictMode>
        );
        await screen.findByTestId("keeta-group-row-41");

        fireEvent.click(screen.getByTestId("keeta-modifiers-products-toggle"));

        await screen.findByTestId("keeta-product-row-12");
        expect(fetchKeetaProducts).toHaveBeenCalledTimes(1);
        expect(fetchKeetaCategories).toHaveBeenCalledTimes(1);
        expect(mockGroups).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("keeta-modifiers-products-count").textContent).toBe("(2)");
    });

    it("reads the groups for the product sheet when only the Products card is open", async () => {
        window.localStorage.setItem("keetaAdmin.modifiers.groups", "collapsed");
        window.localStorage.setItem("keetaAdmin.modifiers.products", "expanded");
        render(<KeetaModifiersTab />);

        await screen.findByTestId("keeta-product-row-12");
        await waitFor(() => expect(mockGroups).toHaveBeenCalledTimes(1));
    });
});
