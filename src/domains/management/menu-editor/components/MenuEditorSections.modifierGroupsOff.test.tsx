import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { MenuEditorSections } from "./MenuEditorSections";
import { StaffRoles } from "../../../auth/types";
import { resetModifierGroupsFeature } from "../../_shared/hooks/useModifierGroupsFeature";
import {
    fetchExtras,
    fetchIngredients,
    fetchMenuCategories,
    fetchMenuItem,
    fetchMenuItems,
    fetchToppings,
} from "../../../../shared/api/menuAdmin";
import { fetchProducts } from "../../../../shared/api/management";
import * as modifierGroupsApi from "../../../../shared/api/modifierGroups";
import * as staffModifiersApi from "../../../../shared/api/staffModifiers";
import { fetchKeetaGroups, fetchKeetaItemAvailableTime, fetchKeetaProduct } from "../../../../shared/api/keeta";
import { makeItemAvailableTime, makeProduct } from "../../keeta/keetaCatalogFixtures.testutil";
import { KeetaApiError } from "../../keeta/types";
import { CONVERTED_GROUPS } from "../modifierGroupFixtures.testutil";
import {
    BUILT_IN_CATEGORIES,
    makeExtraGroup,
    makeGroup,
    makeGroupSummary,
    makeIngredient,
    makeTopping,
} from "../menuEditorFixtures.testutil";

// The flag hook is the real one here: only the network is mocked, so what the screens request is what is seen.
jest.mock("../../../../shared/api/menuAdmin");
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/modifierGroups");
jest.mock("../../../../shared/api/staffModifiers");
jest.mock("../../../../shared/api/keeta");

const mockFeature = jest.mocked(staffModifiersApi.fetchModifierGroupsFeature);

/** Names of the mocked functions of a module that were called. */
function calledIn(module: object): string[] {
    return Object.entries(module).flatMap(([name, member]) => (jest.isMockFunction(member) && member.mock.calls.length > 0 ? [name] : []));
}

async function openModifiersThenAnItem(firstRowTestId: string): Promise<void> {
    render(<MenuEditorSections role={StaffRoles.OWNER} />);
    fireEvent.click(screen.getByTestId("menu-section-modifiers-toggle"));
    await screen.findByTestId(firstRowTestId);
    fireEvent.click(screen.getByTestId("menu-section-items-toggle"));
    fireEvent.click(await screen.findByTestId("menu-item-open-10"));
    await screen.findByTestId("menu-item-modifiers");
}

beforeEach(() => {
    resetModifierGroupsFeature();
    window.localStorage.clear();
    // The failure path logs a warning on purpose.
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.mocked(fetchIngredients).mockResolvedValue([makeIngredient({ id: 7, name: "Mozzarella" })]);
    jest.mocked(fetchExtras).mockResolvedValue([makeExtraGroup({ groupId: 20, name: "Extra Cheese" })]);
    jest.mocked(fetchToppings).mockResolvedValue([makeTopping({ id: 30, name: "Ranch Drizzle" })]);
    jest.mocked(fetchMenuCategories).mockResolvedValue([...BUILT_IN_CATEGORIES]);
    jest.mocked(fetchMenuItems).mockResolvedValue([makeGroupSummary({ groupId: 10, category: "Pizzas", name: "Margherita", position: 1 })]);
    jest.mocked(fetchMenuItem).mockResolvedValue(makeGroup({ groupId: 10, name: "Margherita" }));
    jest.mocked(fetchProducts).mockResolvedValue([]);
    jest.mocked(modifierGroupsApi.fetchModifierGroups).mockResolvedValue([...CONVERTED_GROUPS]);
    jest.mocked(fetchKeetaItemAvailableTime).mockResolvedValue(makeItemAvailableTime());
    jest.mocked(fetchKeetaProduct).mockImplementation(async id => makeProduct({ id, menuItemId: null, groups: [] }));
    jest.mocked(fetchKeetaGroups).mockResolvedValue([]);
});

describe("MenuEditorSections with the real modifier groups flag", () => {
    it.each([
        ["answers off", null],
        ["answers 404", new KeetaApiError("Not Found", 404, null, null)],
        ["cannot be reached", new TypeError("Failed to fetch")],
    ])("shows the old screens and calls no new endpoint when /feature %s", async (_label, failure) => {
        if (failure) mockFeature.mockRejectedValue(failure);
        else mockFeature.mockResolvedValue({ enabled: false });

        await openModifiersThenAnItem("menu-extra-row-20");

        expect(screen.queryByTestId("menu-item-modifiers-ours")).toBeNull();
        expect(calledIn(modifierGroupsApi)).toEqual([]);
        // /options and /addons live here too: the feature question is the only one asked.
        expect(calledIn(staffModifiersApi)).toEqual(["fetchModifierGroupsFeature"]);
    });

    it("keeps the Modifiers card's panel when a later reader succeeds after a failed first read", async () => {
        mockFeature.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue({ enabled: true });

        await openModifiersThenAnItem("menu-extra-row-20");
        expect(await screen.findByTestId("menu-item-modifiers-ours")).toBeTruthy();
        fireEvent.click(screen.getByTestId("menu-section-ingredients-toggle"));
        // The count is read by the sections themselves, so its arrival means they have rendered again.
        await waitFor(() => expect(screen.getByTestId("menu-section-ingredients-count").textContent).toBe("(1)"));

        const pressed = screen.getByTestId("menu-modifiers-tabs").querySelectorAll('[aria-pressed="true"]');
        expect(Array.from(pressed, tab => tab.getAttribute("data-testid"))).toEqual(["menu-modifiers-tab-addons"]);
        expect(screen.getByTestId("menu-modifiers-panel-addons").hidden).toBe(false);
    });

    it("shows the Groups panel and the Our channels row, without reading the old lists, when /feature answers on", async () => {
        mockFeature.mockResolvedValue({ enabled: true });

        await openModifiersThenAnItem("modifier-group-row-1");

        expect(await screen.findByTestId("menu-item-modifiers-ours")).toBeTruthy();
        expect(jest.mocked(fetchExtras)).not.toHaveBeenCalled();
        expect(jest.mocked(fetchToppings)).not.toHaveBeenCalled();
        expect(mockFeature).toHaveBeenCalledTimes(1);
    });
});
