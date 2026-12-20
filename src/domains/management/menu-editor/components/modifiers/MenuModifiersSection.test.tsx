import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";
import { fetchExtras, fetchToppings } from "../../../../../shared/api/menuAdmin";
import { fetchKeetaCategories, fetchKeetaGroups, fetchKeetaProducts, fetchKeetaStatuses } from "../../../../../shared/api/keeta";
import { makeGroup, makeKeetaCategory, makeProductStatus, makeProductSummary, makeStatuses } from "../../../keeta/keetaCatalogFixtures.testutil";
import { makeExtraGroup, makeTopping } from "../../menuEditorFixtures.testutil";
import { useAddons } from "../../hooks/useAddons";
import { MenuModifiersSection } from "./MenuModifiersSection";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);

function Harness(): React.JSX.Element {
    const addons = useAddons();
    return <MenuModifiersSection addons={addons} />;
}

function renderSection(strict = false): void {
    render(strict ? <React.StrictMode><Harness /></React.StrictMode> : <Harness />);
}

beforeEach(() => {
    window.localStorage.clear();
    jest.mocked(fetchExtras).mockResolvedValue([makeExtraGroup({ groupId: 20, name: "Extra Cheese" })]);
    jest.mocked(fetchToppings).mockResolvedValue([makeTopping({ id: 30, name: "Ranch Drizzle" })]);
    mockGroups.mockResolvedValue([makeGroup({ id: 41, role: "CUSTOM", displayName: "Sauce choice" }), makeGroup({ id: 3, role: "EXTRAS_M" })]);
    jest.mocked(fetchKeetaProducts).mockResolvedValue([
        makeProductSummary({ id: 12, categoryId: 1, displayName: "Margherita Medium" }),
        makeProductSummary({ id: 30, categoryId: 1, displayName: "Cola" }),
    ]);
    jest.mocked(fetchKeetaCategories).mockResolvedValue([makeKeetaCategory({ id: 1 })]);
    jest.mocked(fetchKeetaStatuses).mockResolvedValue(makeStatuses({ products: [makeProductStatus({ productId: 12 })] }));
});

describe("MenuModifiersSection", () => {
    it("offers Extras & drizzles, Choice groups and Items, with Extras & drizzles chosen and the hint behind an ⓘ", async () => {
        renderSection();

        const tabs = screen.getByTestId("menu-modifiers-tabs");
        expect(tabs.getAttribute("aria-label")).toBe("Kind of modifier");
        expect(screen.getByTestId("menu-modifiers-tab-addons").textContent).toBe("Extras & drizzles");
        expect(screen.getByTestId("menu-modifiers-tab-groups").textContent).toBe("Choice groups");
        expect(screen.getByTestId("menu-modifiers-tab-products").textContent).toBe("Items");
        expect(screen.getByTestId("menu-modifiers-tab-addons").getAttribute("aria-pressed")).toBe("true");
        const hint = "Extras, drizzles, removals and combos are offered on every channel. Choice groups you add yourself are on Keeta only for now. Changes reach the delivery channels at the next Sync to channels.";
        expect(screen.queryByText(hint)).toBeNull();
        fireEvent.mouseOver(within(screen.getByTestId("menu-modifiers-hint")).getByRole("img", { name: "About Modifiers" }));
        expect(await screen.findByText(hint)).toBeTruthy();
        expect(await screen.findByTestId("menu-extra-row-20")).toBeTruthy();
    });

    it("reads no Keeta group, product or status until a Keeta panel is chosen", async () => {
        renderSection();

        await screen.findByTestId("menu-extra-row-20");
        expect(screen.queryByTestId("menu-modifiers-panel-groups")).toBeNull();
        expect(screen.queryByTestId("menu-modifiers-panel-products")).toBeNull();
        expect(mockGroups).not.toHaveBeenCalled();
        expect(fetchKeetaProducts).not.toHaveBeenCalled();
        expect(fetchKeetaStatuses).not.toHaveBeenCalled();
    });

    it("shows the choice groups once chosen, StrictMode too, reading them once, and marks the owner's own as Keeta only", async () => {
        renderSection(true);

        fireEvent.click(screen.getByTestId("menu-modifiers-tab-groups"));

        expect(await screen.findByTestId("keeta-group-row-41")).toBeTruthy();
        expect(mockGroups).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("keeta-group-keeta-only-41").textContent).toBe("Keeta only");
        expect(screen.queryByTestId("keeta-group-keeta-only-3")).toBeNull();
        expect(screen.getByTestId("menu-modifiers-panel-addons").hidden).toBe(true);
    });

    it("shows the items with their groups once chosen, reading products, categories, statuses and the groups once each", async () => {
        renderSection(true);

        fireEvent.click(screen.getByTestId("menu-modifiers-tab-products"));

        expect(await screen.findByTestId("keeta-product-row-12")).toBeTruthy();
        await screen.findByTestId("keeta-product-status-12");
        await waitFor(() => expect(mockGroups).toHaveBeenCalledTimes(1));
        expect(fetchKeetaProducts).toHaveBeenCalledTimes(1);
        expect(fetchKeetaCategories).toHaveBeenCalledTimes(1);
        expect(fetchKeetaStatuses).toHaveBeenCalledTimes(1);
    });

    it("keeps a panel mounted while another is shown, reading nothing again on the way back", async () => {
        renderSection();
        fireEvent.click(screen.getByTestId("menu-modifiers-tab-groups"));
        await screen.findByTestId("keeta-group-row-41");

        fireEvent.click(screen.getByTestId("menu-modifiers-tab-addons"));
        expect(screen.getByTestId("menu-modifiers-panel-groups").hidden).toBe(true);
        expect(screen.getByTestId("menu-modifiers-panel-addons").hidden).toBe(false);
        fireEvent.click(screen.getByTestId("menu-modifiers-tab-groups"));

        expect(screen.getByTestId("menu-modifiers-panel-groups").hidden).toBe(false);
        expect(mockGroups).toHaveBeenCalledTimes(1);
        expect(fetchExtras).toHaveBeenCalledTimes(1);
    });
});
