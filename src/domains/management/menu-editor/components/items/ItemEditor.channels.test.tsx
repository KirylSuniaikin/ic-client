import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";
import { useModifierGroupsFeature } from "../../../_shared/hooks/useModifierGroupsFeature";

import { ItemEditor } from "./ItemEditor";
import type { ItemWriteKind } from "../../hooks/useItemForm";
import { IngredientStoreProvider } from "../../context/IngredientStoreContext";
import { MenuNoticeProvider } from "../../context/MenuNoticeContext";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import { fetchIngredients, fetchMenuItem, previewMenuCost } from "../../../../../shared/api/menuAdmin";
import { fetchKeetaGroups, fetchKeetaItemAvailableTime, fetchKeetaProduct, replaceKeetaProductGroups } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../../keeta/types";
import type { KeetaProductTO } from "../../../keeta/types";
import { makeGroup as makeKeetaGroup, makeItemAvailableTime, makeProduct } from "../../../keeta/keetaCatalogFixtures.testutil";
import type { MenuItemGroupTO } from "../../types";
import type { IBranch } from "../../../inventory/types";
import { BUILT_IN_CATEGORIES, makeCostLine, makeCostSummary, makeGroup } from "../../menuEditorFixtures.testutil";
import { clearMatchMedia, stubMatchMedia } from "../../../../../shared/hooks/stubMatchMedia.testutil";
import { smallInputPaddingTop } from "../menuFieldSx.testutil";
import { hintTextOf } from "../menuHint.testutil";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/management");
jest.mock("../../../../../shared/api/keeta");
jest.mock("../../../_shared/hooks/useModifierGroupsFeature");

beforeEach(() => {
    jest.mocked(useModifierGroupsFeature).mockReturnValue({ loading: false, enabled: false });
});

const mockFetchProduct = jest.mocked(fetchKeetaProduct);
const mockFetchGroups = jest.mocked(fetchKeetaGroups);
const mockReplaceGroups = jest.mocked(replaceKeetaProductGroups);

const PEPPERONI = makeGroup({ groupId: 10, name: "Pepperoni" });
const SAUCE = makeKeetaGroup({ id: 41, code: "grp-41", role: "CUSTOM", displayName: "Sauce choice" });
const EXTRAS = makeKeetaGroup({ id: 3, code: "grp-3", role: "EXTRAS_M", displayName: "Extras" });

function product(id: number, menuItemId: number, spec: string, specAr: string | null): KeetaProductTO {
    return makeProduct({
        id,
        menuItemId,
        categoryId: 1,
        displaySpec: spec,
        displaySpecAr: specAr,
        groups: [
            { groupId: 41, code: "grp-41", displayName: "Sauce choice", sequence: 2 },
            { groupId: 3, code: "grp-3", displayName: "Extras", sequence: 1 },
        ],
    });
}
const PRODUCTS: Record<number, KeetaProductTO> = {
    41: product(41, 101, "Small", "صغير"),
    42: product(42, 102, "Medium", null),
    43: product(43, 103, "Large", "كبير"),
};

function branch(id: string, name: string): IBranch {
    return { id, externalId: id, branchNo: 1, branchName: name, locale: "en", latitude: null, longitude: null };
}
const SCOPE_BRANCHES = [branch("branch-a", "Al Hidd")];

function renderEditor(groupId: number | null): void {
    render(
        <ManagementBranchScopeProvider branches={SCOPE_BRANCHES} homeBranch={SCOPE_BRANCHES[0]}>
            <IngredientStoreProvider>
                <MenuNoticeProvider>
                    <ItemEditor
                        open
                        groupId={groupId}
                        initialCategory="Pizzas"
                        categories={BUILT_IN_CATEGORIES}
                        onSaved={jest.fn<void, [MenuItemGroupTO, ItemWriteKind]>()}
                        onClose={jest.fn<void, []>()}
                    />
                </MenuNoticeProvider>
            </IngredientStoreProvider>
        </ManagementBranchScopeProvider>
    );
}

async function renderLoaded(): Promise<void> {
    renderEditor(10);
    await screen.findByTestId("menu-item-modifiers-size-43");
    await waitFor(() => expect(mockFetchGroups).toHaveBeenCalledTimes(1));
}

beforeEach(() => {
    window.localStorage.clear();
    jest.mocked(fetchMenuItem).mockResolvedValue(PEPPERONI);
    jest.mocked(fetchIngredients).mockReturnValue(new Promise(() => undefined));
    jest.mocked(previewMenuCost).mockResolvedValue({ sizes: [{ key: "S", lines: [makeCostLine()], summary: makeCostSummary() }] });
    jest.mocked(fetchKeetaItemAvailableTime).mockResolvedValue(makeItemAvailableTime());
    mockFetchProduct.mockImplementation(async id => PRODUCTS[id]);
    mockFetchGroups.mockResolvedValue([SAUCE, EXTRAS]);
    mockReplaceGroups.mockImplementation(async id => ({ ...PRODUCTS[id], groups: [] }));
});

afterEach(() => {
    clearMatchMedia();
});

describe("ItemEditor: Channels & prices", () => {
    it("holds our price and a Keeta price per size, then the Keeta block with On Keeta, the selling time and the size names", async () => {
        await renderLoaded();

        const card = screen.getByTestId("menu-item-channels");
        expect(within(card).getByRole("heading", { level: 2 }).textContent).toBe("Channels & prices");
        for (const key of ["S", "M", "L"]) {
            expect(within(card).getByTestId(`menu-item-price-${key}`)).toBeTruthy();
            expect(within(card).getByTestId(`menu-item-keeta-${key}`)).toBeTruthy();
        }
        expect(within(card).queryByText("Our price is what the website, app, POS and kiosk charge.")).toBeNull();
        const keeta = within(card).getByTestId("menu-item-channel-keeta");
        expect(within(keeta).getByRole("heading", { level: 3, name: "Keeta" })).toBeTruthy();
        expect(within(keeta).getByTestId("menu-item-on-keeta")).toBeTruthy();
        expect(within(keeta).getByTestId("menu-item-keeta-time")).toBeTruthy();
        expect(within(keeta).getByTestId("menu-item-keeta-size-names")).toBeTruthy();
    });

    // MUI 7.3.4 emits the small input's 1px top padding after the outlined 8.5px, which floated the figures to the
    // top of the pill: every price field puts the 8.5px back.
    it("pads every price field's figure 8.5px from the top, our price and each channel's", async () => {
        await renderLoaded();

        for (const key of ["S", "M", "L"]) {
            for (const testId of [`menu-item-price-${key}`, `menu-item-keeta-${key}`]) {
                expect(smallInputPaddingTop(screen.getByTestId(testId))).toBe("8.5px");
            }
        }
    });

    it("lists each size's Keeta size name, reading each Keeta product of the item once", async () => {
        await renderLoaded();

        expect(screen.getByTestId("menu-item-keeta-size-name-41").textContent).toContain("Small / صغير");
        expect(screen.getByTestId("menu-item-keeta-size-name-42").textContent).toContain("Medium");
        expect(screen.getByTestId("menu-item-keeta-size-name-42").textContent).not.toContain("/");
        expect(mockFetchProduct.mock.calls.map(([id]) => id).sort()).toEqual([41, 42, 43]);
    });

    it("reads no Keeta product or group for a new item, and says why both cards are empty", async () => {
        renderEditor(null);

        for (const id of ["menu-item-keeta-size-names-no-product", "menu-item-modifiers-no-product"]) {
            expect(screen.getByTestId(id).textContent).toContain("No Keeta product yet");
        }
        expect(await hintTextOf("menu-item-keeta-size-names-no-product")).toBe(
            "Not on Keeta yet: the Keeta products are made from the saved item."
        );
        expect(await hintTextOf("menu-item-modifiers-no-product")).toBe(
            "Choice groups can be set once the item has a Keeta product, which is made from the saved item."
        );
        expect(await hintTextOf("menu-item-modifiers-info")).toContain("The choice groups this item offers on Keeta, per size.");
        expect(mockFetchProduct).not.toHaveBeenCalled();
        expect(mockFetchGroups).not.toHaveBeenCalled();
    });

    it("shows a failed product read with Retry, which reads again", async () => {
        mockFetchProduct.mockRejectedValueOnce(new KeetaApiError("Access Denied", 403));
        renderEditor(10);

        const error = await screen.findByTestId("menu-item-keeta-products-error");
        expect(error.textContent).toContain("Could not read the Keeta products");
        fireEvent.click(within(error).getByRole("button", { name: "Retry" }));

        expect(await screen.findByTestId("menu-item-keeta-size-name-41")).toBeTruthy();
    });
});

describe("ItemEditor: Modifiers", () => {
    it("lists the groups each size offers in the customer's order, marking the owner's own as Keeta only", async () => {
        await renderLoaded();

        const small = screen.getByTestId("menu-item-modifiers-size-41");
        const chips = within(small).getAllByTestId(/^menu-item-modifiers-group-41-/);
        expect(chips.map(chip => chip.textContent)).toEqual(["Extras", "Sauce choice · Keeta only"]);
    });

    it("opens the size's product sheet from Edit, saves a link change through the product's groups, and reads the products again", async () => {
        await renderLoaded();
        const readsBefore = mockFetchProduct.mock.calls.length;

        fireEvent.click(screen.getByTestId("menu-item-modifiers-edit-41"));
        const sheet = await screen.findByTestId("keeta-product-links-sheet");
        fireEvent.click(await within(sheet).findByTestId("keeta-product-groups-remove-41"));
        fireEvent.click(within(sheet).getByTestId("keeta-product-links-save"));

        await waitFor(() => expect(mockReplaceGroups).toHaveBeenCalledWith(41, [3]));
        await waitFor(() => expect(screen.queryByTestId("keeta-product-links-sheet")).toBeNull());
        // Closing re-reads all three sizes' products, so the size names and the groups show what was saved.
        await waitFor(() => expect(mockFetchProduct.mock.calls.length).toBeGreaterThanOrEqual(readsBefore + 3));
        expect(mockFetchProduct.mock.calls.slice(-3).map(([id]) => id).sort()).toEqual([41, 42, 43]);
    });

    it("opens the same sheet from a size name's Edit", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-item-keeta-size-name-edit-43"));

        const sheet = await screen.findByTestId("keeta-product-links-sheet");
        expect(await within(sheet).findByTestId("keeta-product-spec")).toBeTruthy();
    });

    it("opens the sheet as a bottom sheet on a phone", async () => {
        stubMatchMedia(true);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-item-modifiers-edit-41"));

        const sheet = await screen.findByTestId("keeta-product-links-sheet");
        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(sheet.closest(".MuiDrawer-root")).toBeTruthy();
    });

    it("opens the sheet as a centred dialog on a PC", async () => {
        stubMatchMedia(false);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-item-modifiers-edit-41"));

        const sheet = await screen.findByTestId("keeta-product-links-sheet");
        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(sheet.closest(".MuiDialog-root")).toBeTruthy();
        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(sheet.closest(".MuiDrawer-root")).toBeNull();
    });
});
