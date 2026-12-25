import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";
import { fetchModifierGroups } from "../../../../../shared/api/modifierGroups";
import { fetchKeetaCategories, fetchKeetaGroups, fetchKeetaProducts, fetchKeetaStatuses } from "../../../../../shared/api/keeta";
import { makeGroup, makeKeetaCategory, makeProductStatus, makeProductSummary, makeStatuses } from "../../../keeta/keetaCatalogFixtures.testutil";
import { CONVERTED_GROUPS } from "../../modifierGroupFixtures.testutil";
import { MenuModifiersSection } from "./MenuModifiersSection";
import { fetchExtras, fetchToppings } from "../../../../../shared/api/menuAdmin";
import { makeExtraGroup, makeTopping } from "../../menuEditorFixtures.testutil";
import { useAddons } from "../../hooks/useAddons";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/modifierGroups");
jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);
const mockModifierGroups = jest.mocked(fetchModifierGroups);

function renderSection(strict = false): void {
    render(strict ? <React.StrictMode><MenuModifiersSection /></React.StrictMode> : <MenuModifiersSection />);
}

beforeEach(() => {
    window.localStorage.clear();
    mockModifierGroups.mockResolvedValue([...CONVERTED_GROUPS]);
    mockGroups.mockResolvedValue([makeGroup({ id: 41, role: "CUSTOM", displayName: "Sauce choice" }), makeGroup({ id: 3, role: "EXTRAS_M" })]);
    jest.mocked(fetchKeetaProducts).mockResolvedValue([
        makeProductSummary({ id: 12, categoryId: 1, displayName: "Margherita Medium" }),
        makeProductSummary({ id: 30, categoryId: 1, displayName: "Cola" }),
    ]);
    jest.mocked(fetchKeetaCategories).mockResolvedValue([makeKeetaCategory({ id: 1 })]);
    jest.mocked(fetchKeetaStatuses).mockResolvedValue(makeStatuses({ products: [makeProductStatus({ productId: 12 })] }));
});

describe("MenuModifiersSection", () => {
    it("offers Groups, Choice groups and Items, with Groups chosen and the hint behind an ⓘ", async () => {
        renderSection();

        const tabs = screen.getByTestId("menu-modifiers-tabs");
        expect(tabs.getAttribute("aria-label")).toBe("Kind of modifier");
        expect(within(tabs).getAllByRole("button").map(tab => tab.textContent)).toEqual(["Groups", "Choice groups", "Items"]);
        expect(screen.getByTestId("menu-modifiers-tab-modifierGroups").getAttribute("aria-pressed")).toBe("true");
        expect(screen.queryByTestId("menu-modifiers-tab-addons")).toBeNull();
        expect(screen.queryByTestId("menu-modifiers-panel-addons")).toBeNull();
        const hint = "Extras, drizzles, removals and combos are offered on every channel. Choice groups you add yourself are on Keeta only for now. Changes reach the delivery channels at the next Sync to channels.";
        expect(screen.queryByText(hint)).toBeNull();
        fireEvent.mouseOver(within(screen.getByTestId("menu-modifiers-hint")).getByRole("img", { name: "About Modifiers" }));
        expect(await screen.findByText(hint)).toBeTruthy();
        expect(await screen.findByTestId("modifier-group-row-1")).toBeTruthy();
    });

    it("reads the groups once on open, StrictMode included", async () => {
        renderSection(true);

        await screen.findByTestId("modifier-group-row-1");

        expect(mockModifierGroups).toHaveBeenCalledTimes(1);
        expect(mockModifierGroups).toHaveBeenCalledWith(false);
    });

    it("reads no Keeta group, product or status until a Keeta panel is chosen", async () => {
        renderSection();

        await screen.findByTestId("modifier-group-row-1");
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
        expect(screen.getByTestId("menu-modifiers-panel-modifierGroups").hidden).toBe(true);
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

        fireEvent.click(screen.getByTestId("menu-modifiers-tab-modifierGroups"));
        expect(screen.getByTestId("menu-modifiers-panel-groups").hidden).toBe(true);
        expect(screen.getByTestId("menu-modifiers-panel-modifierGroups").hidden).toBe(false);
        fireEvent.click(screen.getByTestId("menu-modifiers-tab-groups"));

        expect(screen.getByTestId("menu-modifiers-panel-groups").hidden).toBe(false);
        expect(mockGroups).toHaveBeenCalledTimes(1);
        expect(mockModifierGroups).toHaveBeenCalledTimes(1);
    });
});

// Modifier groups off: the parent hands over the extras and drizzles, and the groups are never read.
describe("MenuModifiersSection with modifier groups off", () => {
    function Harness(): React.JSX.Element {
        const addons = useAddons();
        return <MenuModifiersSection addons={addons} />;
    }

    beforeEach(() => {
        jest.mocked(fetchExtras).mockResolvedValue([makeExtraGroup({ groupId: 20, name: "Extra Cheese" })]);
        jest.mocked(fetchToppings).mockResolvedValue([makeTopping({ id: 30, name: "Ranch Drizzle" })]);
    });

    it("offers Extras & drizzles, Choice groups and Items, with Extras & drizzles chosen", async () => {
        render(<Harness />);

        const tabs = screen.getByTestId("menu-modifiers-tabs");
        expect(within(tabs).getAllByRole("button").map(tab => tab.textContent)).toEqual(["Extras & drizzles", "Choice groups", "Items"]);
        expect(screen.getByTestId("menu-modifiers-tab-addons").getAttribute("aria-pressed")).toBe("true");
        expect(await screen.findByTestId("menu-extra-row-20")).toBeTruthy();
        expect(screen.queryByTestId("menu-modifiers-panel-modifierGroups")).toBeNull();
        expect(mockModifierGroups).not.toHaveBeenCalled();
        expect(mockGroups).not.toHaveBeenCalled();
    });

    it("keeps the hint behind the ⓘ, worded as before", async () => {
        render(<Harness />);

        const hint = "Extras, drizzles, removals and combos are offered on every channel. Choice groups you add yourself are on Keeta only for now. Changes reach the delivery channels at the next Sync to channels.";
        expect(screen.queryByText(hint)).toBeNull();
        fireEvent.mouseOver(within(screen.getByTestId("menu-modifiers-hint")).getByRole("img", { name: "About Modifiers" }));

        expect(await screen.findByText(hint)).toBeTruthy();
    });

    it("reads no Keeta group, product or status until a Keeta panel is chosen", async () => {
        render(<Harness />);

        await screen.findByTestId("menu-extra-row-20");
        expect(screen.queryByTestId("menu-modifiers-panel-groups")).toBeNull();
        expect(screen.queryByTestId("menu-modifiers-panel-products")).toBeNull();
        expect(mockGroups).not.toHaveBeenCalled();
        expect(fetchKeetaProducts).not.toHaveBeenCalled();
        expect(fetchKeetaStatuses).not.toHaveBeenCalled();
    });

    it("shows the choice groups and the items once chosen, StrictMode too, reading each once", async () => {
        render(<React.StrictMode><Harness /></React.StrictMode>);

        fireEvent.click(screen.getByTestId("menu-modifiers-tab-groups"));
        expect(await screen.findByTestId("keeta-group-row-41")).toBeTruthy();
        fireEvent.click(screen.getByTestId("menu-modifiers-tab-products"));
        expect(await screen.findByTestId("keeta-product-row-12")).toBeTruthy();

        expect(mockGroups).toHaveBeenCalledTimes(1);
        expect(fetchKeetaProducts).toHaveBeenCalledTimes(1);
        expect(fetchKeetaStatuses).toHaveBeenCalledTimes(1);
        expect(mockModifierGroups).not.toHaveBeenCalled();
    });

    it("keeps the extras mounted while a Keeta panel is shown, reading nothing again on the way back", async () => {
        render(<Harness />);
        await screen.findByTestId("menu-extra-row-20");
        fireEvent.click(screen.getByTestId("menu-modifiers-tab-groups"));
        await screen.findByTestId("keeta-group-row-41");
        expect(screen.getByTestId("menu-modifiers-panel-addons").hidden).toBe(true);

        fireEvent.click(screen.getByTestId("menu-modifiers-tab-addons"));

        expect(screen.getByTestId("menu-modifiers-panel-addons").hidden).toBe(false);
        expect(fetchExtras).toHaveBeenCalledTimes(1);
        expect(mockModifierGroups).not.toHaveBeenCalled();
    });
});
