import { jest, describe, it, expect } from "@jest/globals";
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
import { KeetaModifiersTab } from "./KeetaModifiersTab";

jest.mock("../../../../../shared/api/keeta");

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

describe("KeetaModifiersTab", () => {
    it("renders the hint, word for word", () => {
        render(<KeetaModifiersTab />);

        expect(screen.getByTestId("keeta-modifiers")).toBeTruthy();
        expect(screen.getByTestId("keeta-modifiers-hint").textContent).toBe(
            "Choice groups and their options, as Keeta shows them. Changes reach Keeta when you Check and Send on the Menu tab."
        );
    });

    it("makes no keeta call", () => {
        render(
            <React.StrictMode>
                <KeetaModifiersTab />
            </React.StrictMode>
        );

        const called = Object.entries(EVERY_KEETA_CALL)
            .filter(([, fn]) => jest.mocked(fn).mock.calls.length > 0)
            .map(([name]) => name);
        expect(called).toEqual([]);
    });
});
