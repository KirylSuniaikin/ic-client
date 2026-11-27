import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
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
import { makeGroup } from "../../keetaCatalogFixtures.testutil";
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
            "Choice groups and their options, as Keeta shows them. Changes reach Keeta when you Check and Send on the Menu tab."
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
