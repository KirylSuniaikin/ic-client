import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../shared/i18n";

import { MenuEditorSections } from "./MenuEditorSections";
import { useModifierGroupsFeature } from "../../_shared/hooks/useModifierGroupsFeature";
import { StaffRoles } from "../../../auth/types";
import * as menuAdminApi from "../../../../shared/api/menuAdmin";
import {
    createIngredient,
    createMenuCategory,
    createMenuItem,
    createTopping,
    deleteMenuCategory,
    fetchExtras,
    fetchIngredients,
    fetchMenuCategories,
    fetchMenuItem,
    fetchMenuItems,
    fetchToppings,
    previewMenuCost,
    renameMenuCategory,
    updateIngredient,
    updateMenuItem,
} from "../../../../shared/api/menuAdmin";
import { fetchProducts } from "../../../../shared/api/management";
import { fetchModifierGroups } from "../../../../shared/api/modifierGroups";
import { CONVERTED_GROUPS } from "../modifierGroupFixtures.testutil";
import { fetchRecipeItems } from "../../../../shared/api/recipes";
import { MenuAdminApiError } from "../types";
import type { IngredientRequest } from "../types";
import {
    BUILT_IN_CATEGORIES,
    makeCategory,
    makeCostLine,
    makeCostSummary,
    makeExtraGroup,
    makeGroup,
    makeGroupSummary,
    makeIngredient,
    makeSize,
    makeSizeDetail,
    makeTopping,
} from "../menuEditorFixtures.testutil";
import { fetchKeetaItemAvailableTime, fetchKeetaGroups, fetchKeetaProduct } from "../../../../shared/api/keeta";
import { makeItemAvailableTime, makeProduct } from "../../keeta/keetaCatalogFixtures.testutil";
import { hintTextOf } from "./menuHint.testutil";

jest.mock("../../../../shared/api/menuAdmin");
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/modifierGroups");
jest.mock("../../../../shared/api/keeta");
jest.mock("../../_shared/hooks/useModifierGroupsFeature");
jest.mock("../../../../shared/api/recipes");

const mockFeature = jest.mocked(useModifierGroupsFeature);
const mockCreateTopping = jest.mocked(createTopping);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockCreateIngredient = jest.mocked(createIngredient);
const mockUpdateIngredient = jest.mocked(updateIngredient);
const mockPreview = jest.mocked(previewMenuCost);
const mockFetchMenuItems = jest.mocked(fetchMenuItems);
const mockFetchMenuItem = jest.mocked(fetchMenuItem);
const mockCreateMenuItem = jest.mocked(createMenuItem);
const mockUpdateMenuItem = jest.mocked(updateMenuItem);
const mockFetchExtras = jest.mocked(fetchExtras);
const mockFetchToppings = jest.mocked(fetchToppings);
const mockFetchProducts = jest.mocked(fetchProducts);
const mockFetchModifierGroups = jest.mocked(fetchModifierGroups);
const mockFetchCategories = jest.mocked(fetchMenuCategories);
const mockCreateCategory = jest.mocked(createMenuCategory);
const mockRenameCategory = jest.mocked(renameMenuCategory);
const mockDeleteCategory = jest.mocked(deleteMenuCategory);

const INGREDIENTS = [
    makeIngredient({ id: 7, name: "Mozzarella" }),
    makeIngredient({ id: 8, name: "Pepperoni" }),
    makeIngredient({ id: 9, name: "Basil" }),
];
const EXTRAS = [
    makeExtraGroup({ groupId: 20, name: "Extra Cheese", position: 1 }),
    makeExtraGroup({ groupId: 21, name: "Bacon", position: 2 }),
];
const TOPPINGS = [makeTopping({ id: 30, name: "Ranch Drizzle", position: 1 })];
const ITEMS = [
    makeGroupSummary({ groupId: 10, category: "Pizzas", name: "Margherita", position: 1 }),
    makeGroupSummary({ groupId: 11, category: "Pizzas", name: "Pepperoni", position: 2 }),
    makeGroupSummary({ groupId: 30, category: "Sides", name: "Fries", position: 1, sizes: [makeSize({ menuItemId: 301, size: null })] }),
];

function renderSections(): void {
    render(<MenuEditorSections role={StaffRoles.OWNER} />);
}

/** Every call made to any function of the (automocked) menuAdmin module. */
function menuAdminCalls(): number {
    return Object.values(menuAdminApi).reduce(
        (total, member) => (jest.isMockFunction(member) ? total + member.mock.calls.length : total),
        0
    );
}

function toggleOf(cardTestId: string): HTMLElement {
    return screen.getByTestId(`${cardTestId}-toggle`);
}

function expandedOf(cardTestId: string): string | null {
    return toggleOf(cardTestId).getAttribute("aria-expanded");
}

beforeEach(() => {
    mockFeature.mockReturnValue({ loading: false, enabled: false });
    window.localStorage.clear();
    mockFetchIngredients.mockResolvedValue(INGREDIENTS);
    mockFetchExtras.mockResolvedValue(EXTRAS);
    mockFetchToppings.mockResolvedValue(TOPPINGS);
    mockFetchModifierGroups.mockResolvedValue([...CONVERTED_GROUPS]);
    mockFetchMenuItems.mockResolvedValue(ITEMS);
    mockFetchProducts.mockResolvedValue([]);
    jest.mocked(fetchRecipeItems).mockResolvedValue([]);
    mockFetchCategories.mockResolvedValue([...BUILT_IN_CATEGORIES, makeCategory()]);
    mockCreateIngredient.mockImplementation(async (request: IngredientRequest) => makeIngredient({ id: 20, ...request, productName: null, usedByLines: 0 }));
    jest.mocked(fetchKeetaItemAvailableTime).mockResolvedValue(makeItemAvailableTime());
    // The editor reads the item's Keeta products (one per size) and the choice groups for its Channels and Modifiers cards.
    jest.mocked(fetchKeetaProduct).mockImplementation(async id => makeProduct({ id, menuItemId: null, groups: [] }));
    jest.mocked(fetchKeetaGroups).mockResolvedValue([]);
});

describe("MenuEditorSections: the cards", () => {
    it("lists the owner's sections in a grid: Categories, Items, Modifiers, Ingredients, Prep products", () => {
        renderSections();

        const grid = screen.getByTestId("menu-editor-sections");
        const cards = within(grid).getAllByTestId(/^menu-section-[a-z]+$/);
        expect(cards.map(card => card.getAttribute("data-testid"))).toEqual([
            "menu-section-categories",
            "menu-section-items",
            "menu-section-modifiers",
            "menu-section-ingredients",
            "menu-section-preps",
        ]);
        expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual([
            "Categories",
            "Items",
            "Modifiers",
            "Ingredients",
            "Prep products",
        ]);
    });

    it("starts Ingredients folded, with nothing of it mounted", () => {
        renderSections();

        expect(expandedOf("menu-section-ingredients")).toBe("false");
        expect(screen.queryByTestId("menu-ingredients")).toBeNull();
    });
});

describe("MenuEditorSections: nothing is requested until a card is opened", () => {
    it("calls no menuAdmin function and reads no product at mount", async () => {
        renderSections();

        await screen.findByTestId("menu-editor-sections");
        expect(menuAdminCalls()).toBe(0);
        expect(mockFetchProducts).not.toHaveBeenCalled();
    });

    it("reads the ingredients once when Ingredients is first opened, and counts them", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-ingredients"));

        expect(await screen.findByRole("heading", { level: 2, name: "Ingredients (3)" })).toBeTruthy();
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-ingredient-row-7")).toBeTruthy();
    });

    it("shows no count while the first read is out", async () => {
        mockFetchIngredients.mockReturnValue(new Promise(() => undefined));
        renderSections();

        fireEvent.click(toggleOf("menu-section-ingredients"));

        await waitFor(() => expect(mockFetchIngredients).toHaveBeenCalledTimes(1));
        expect(screen.getByRole("heading", { level: 2, name: "Ingredients" })).toBeTruthy();
        expect(screen.queryByTestId("menu-section-ingredients-count")).toBeNull();
    });

    it("reads nothing more when Ingredients is folded and opened again", async () => {
        renderSections();
        fireEvent.click(toggleOf("menu-section-ingredients"));
        await screen.findByRole("heading", { level: 2, name: "Ingredients (3)" });

        fireEvent.click(toggleOf("menu-section-ingredients"));
        fireEvent.click(toggleOf("menu-section-ingredients"));

        expect(expandedOf("menu-section-ingredients")).toBe("true");
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-ingredient-row-7")).toBeTruthy();
    });

    it("remembers the fold under menuAdmin.section.ingredients", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-ingredients"));
        expect(window.localStorage.getItem("menuAdmin.section.ingredients")).toBe("expanded");
        await screen.findByRole("heading", { level: 2, name: "Ingredients (3)" });
        fireEvent.click(toggleOf("menu-section-ingredients"));

        expect(window.localStorage.getItem("menuAdmin.section.ingredients")).toBe("collapsed");
    });

    it("loads Ingredients at mount when the owner left it open", async () => {
        window.localStorage.setItem("menuAdmin.section.ingredients", "expanded");

        renderSections();

        expect(expandedOf("menu-section-ingredients")).toBe("true");
        expect(await screen.findByRole("heading", { level: 2, name: "Ingredients (3)" })).toBeTruthy();
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
    });

    it("reads the ingredients once when the app mounts under StrictMode, which runs every effect twice", async () => {
        window.localStorage.setItem("menuAdmin.section.ingredients", "expanded");

        render(
            <React.StrictMode>
                <MenuEditorSections role={StaffRoles.OWNER} />
            </React.StrictMode>
        );

        expect(await screen.findByRole("heading", { level: 2, name: "Ingredients (3)" })).toBeTruthy();
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
    });

    it("stays folded for good when the owner left Ingredients folded", () => {
        window.localStorage.setItem("menuAdmin.section.ingredients", "collapsed");

        renderSections();

        expect(expandedOf("menu-section-ingredients")).toBe("false");
        expect(menuAdminCalls()).toBe(0);
    });

    it("shows no count, only the error, when the read fails", async () => {
        mockFetchIngredients.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        renderSections();

        fireEvent.click(toggleOf("menu-section-ingredients"));

        expect((await screen.findByTestId("menu-ingredients-error")).textContent).toContain("Request failed (HTTP 500)");
        expect(screen.getByRole("heading", { level: 2, name: "Ingredients" })).toBeTruthy();
        expect(screen.queryByTestId("menu-section-ingredients-count")).toBeNull();
    });
});

describe("MenuEditorSections: Categories", () => {
    it("starts folded, with nothing of it mounted and nothing requested", () => {
        renderSections();

        expect(expandedOf("menu-section-categories")).toBe("false");
        expect(screen.queryByTestId("menu-categories")).toBeNull();
        expect(mockFetchCategories).not.toHaveBeenCalled();
        expect(menuAdminCalls()).toBe(0);
    });

    it("reads the categories once when first opened, and counts them", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-categories"));

        expect(await screen.findByRole("heading", { level: 2, name: "Categories (9)" })).toBeTruthy();
        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-category-row-9")).toBeTruthy();
    });

    it("keeps what a built-in category allows behind an icon beside the title", async () => {
        renderSections();

        expect(await hintTextOf("menu-section-categories-info")).toBe("Built-in categories can be moved but not renamed or deleted.");
    });

    it("shows no count while the first read is out", async () => {
        mockFetchCategories.mockReturnValue(new Promise(() => undefined));
        renderSections();

        fireEvent.click(toggleOf("menu-section-categories"));

        await waitFor(() => expect(mockFetchCategories).toHaveBeenCalledTimes(1));
        expect(screen.getByRole("heading", { level: 2, name: "Categories" })).toBeTruthy();
        expect(screen.queryByTestId("menu-section-categories-count")).toBeNull();
    });

    it("shows no count, only the error, when the read fails", async () => {
        mockFetchCategories.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        renderSections();

        fireEvent.click(toggleOf("menu-section-categories"));

        expect((await screen.findByTestId("menu-categories-error")).textContent).toContain("Request failed (HTTP 500)");
        expect(screen.getByRole("heading", { level: 2, name: "Categories" })).toBeTruthy();
        expect(screen.queryByTestId("menu-section-categories-count")).toBeNull();
    });

    it("reads nothing more when folded and opened again, and keeps the rows mounted", async () => {
        renderSections();
        fireEvent.click(toggleOf("menu-section-categories"));
        await screen.findByRole("heading", { level: 2, name: "Categories (9)" });

        fireEvent.click(toggleOf("menu-section-categories"));
        fireEvent.click(toggleOf("menu-section-categories"));

        expect(expandedOf("menu-section-categories")).toBe("true");
        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-category-row-9")).toBeTruthy();
    });

    it("remembers the fold under menuAdmin.section.categories", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-categories"));
        expect(window.localStorage.getItem("menuAdmin.section.categories")).toBe("expanded");
        await screen.findByRole("heading", { level: 2, name: "Categories (9)" });
        fireEvent.click(toggleOf("menu-section-categories"));

        expect(window.localStorage.getItem("menuAdmin.section.categories")).toBe("collapsed");
    });

    it("loads at mount when the owner left it open", async () => {
        window.localStorage.setItem("menuAdmin.section.categories", "expanded");

        renderSections();

        expect(expandedOf("menu-section-categories")).toBe("true");
        expect(await screen.findByRole("heading", { level: 2, name: "Categories (9)" })).toBeTruthy();
        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
    });

    it("reads once when the app mounts under StrictMode, which runs every effect twice", async () => {
        window.localStorage.setItem("menuAdmin.section.categories", "expanded");

        render(
            <React.StrictMode>
                <MenuEditorSections role={StaffRoles.OWNER} />
            </React.StrictMode>
        );

        expect(await screen.findByRole("heading", { level: 2, name: "Categories (9)" })).toBeTruthy();
        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
    });

    it("keeps the sections independent: opening Categories reads nothing of the others", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-categories"));
        await screen.findByRole("heading", { level: 2, name: "Categories (9)" });

        expect(menuAdminCalls()).toBe(1);
        expect(mockFetchMenuItems).not.toHaveBeenCalled();
        expect(mockFetchExtras).not.toHaveBeenCalled();
        expect(mockFetchToppings).not.toHaveBeenCalled();
        expect(mockFetchIngredients).not.toHaveBeenCalled();
    });

    it("counts a category created in the card's own sheet as soon as it is saved, without reading again", async () => {
        mockCreateCategory.mockResolvedValue(makeCategory({ id: 10, category: "Desserts", position: 100 }));
        renderSections();
        fireEvent.click(toggleOf("menu-section-categories"));
        await screen.findByRole("heading", { level: 2, name: "Categories (9)" });

        fireEvent.click(screen.getByTestId("menu-categories-add"));
        fireEvent.change(await screen.findByTestId("menu-category-name"), { target: { value: "Desserts" } });
        fireEvent.click(screen.getByTestId("menu-category-save"));

        // The sheet is still fading out and hides the page from assistive technology: read the count by its id.
        await waitFor(() => expect(screen.getByTestId("menu-section-categories-count").textContent).toBe("(10)"));
        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
    });
});

describe("MenuEditorSections: Items", () => {
    it("starts folded, with nothing of it mounted and nothing requested", () => {
        renderSections();

        expect(expandedOf("menu-section-items")).toBe("false");
        expect(screen.queryByTestId("menu-items")).toBeNull();
        expect(mockFetchMenuItems).not.toHaveBeenCalled();
        expect(menuAdminCalls()).toBe(0);
    });

    it("reads the items of every category once when first opened, and counts them", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-items"));

        expect(await screen.findByRole("heading", { level: 2, name: "Items (3)" })).toBeTruthy();
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
        expect(mockFetchMenuItems).toHaveBeenCalledWith({ includeArchived: false });
        expect(screen.getByTestId("menu-item-row-10")).toBeTruthy();
    });

    it("shows no count while the first read is out", async () => {
        mockFetchMenuItems.mockReturnValue(new Promise(() => undefined));
        renderSections();

        fireEvent.click(toggleOf("menu-section-items"));

        await waitFor(() => expect(mockFetchMenuItems).toHaveBeenCalledTimes(1));
        expect(screen.getByRole("heading", { level: 2, name: "Items" })).toBeTruthy();
        expect(screen.queryByTestId("menu-section-items-count")).toBeNull();
    });

    it("shows no count, only the error, when the read fails", async () => {
        mockFetchMenuItems.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        renderSections();

        fireEvent.click(toggleOf("menu-section-items"));

        expect((await screen.findByTestId("menu-items-error")).textContent).toContain("Request failed (HTTP 500)");
        expect(screen.getByRole("heading", { level: 2, name: "Items" })).toBeTruthy();
        expect(screen.queryByTestId("menu-section-items-count")).toBeNull();
    });

    it("counts zero once the read has answered with no items", async () => {
        mockFetchMenuItems.mockResolvedValue([]);
        renderSections();

        fireEvent.click(toggleOf("menu-section-items"));

        expect(await screen.findByRole("heading", { level: 2, name: "Items (0)" })).toBeTruthy();
        expect(screen.getByTestId("menu-items-empty")).toBeTruthy();
    });

    it("reads nothing more when folded and opened again, and keeps the rows mounted", async () => {
        renderSections();
        fireEvent.click(toggleOf("menu-section-items"));
        await screen.findByRole("heading", { level: 2, name: "Items (3)" });

        fireEvent.click(toggleOf("menu-section-items"));
        fireEvent.click(toggleOf("menu-section-items"));

        expect(expandedOf("menu-section-items")).toBe("true");
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-item-row-10")).toBeTruthy();
    });

    it("remembers the fold under menuAdmin.section.items", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-items"));
        expect(window.localStorage.getItem("menuAdmin.section.items")).toBe("expanded");
        await screen.findByRole("heading", { level: 2, name: "Items (3)" });
        fireEvent.click(toggleOf("menu-section-items"));

        expect(window.localStorage.getItem("menuAdmin.section.items")).toBe("collapsed");
    });

    it("loads at mount when the owner left it open", async () => {
        window.localStorage.setItem("menuAdmin.section.items", "expanded");

        renderSections();

        expect(expandedOf("menu-section-items")).toBe("true");
        expect(await screen.findByRole("heading", { level: 2, name: "Items (3)" })).toBeTruthy();
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("reads once when the app mounts under StrictMode, which runs every effect twice", async () => {
        window.localStorage.setItem("menuAdmin.section.items", "expanded");

        render(
            <React.StrictMode>
                <MenuEditorSections role={StaffRoles.OWNER} />
            </React.StrictMode>
        );

        expect(await screen.findByRole("heading", { level: 2, name: "Items (3)" })).toBeTruthy();
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("stays folded for good, and requests nothing, when the owner left it folded", () => {
        window.localStorage.setItem("menuAdmin.section.items", "collapsed");

        renderSections();

        expect(expandedOf("menu-section-items")).toBe("false");
        expect(menuAdminCalls()).toBe(0);
    });

    it("keeps the sections independent: opening Items reads nothing of the others but the categories its chips come from", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-items"));
        await screen.findByRole("heading", { level: 2, name: "Items (3)" });

        expect(mockFetchExtras).not.toHaveBeenCalled();
        expect(mockFetchToppings).not.toHaveBeenCalled();
        expect(mockFetchIngredients).not.toHaveBeenCalled();
        await waitFor(() => expect(mockFetchCategories).toHaveBeenCalledTimes(1));
    });

    it("shares one category read between the Categories and Items cards", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-categories"));
        await screen.findByRole("heading", { level: 2, name: "Categories (9)" });
        fireEvent.click(toggleOf("menu-section-items"));
        await screen.findByTestId("menu-item-row-10");

        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-items-chip-custom-9")).toBeTruthy();
    });

    it("reads the items again after a category rename, which moves its items to the new name", async () => {
        mockRenameCategory.mockResolvedValue(makeCategory({ category: "Rolls" }));
        renderSections();
        fireEvent.click(toggleOf("menu-section-items"));
        await screen.findByTestId("menu-item-row-10");
        fireEvent.click(toggleOf("menu-section-categories"));
        fireEvent.click(await screen.findByTestId("menu-category-open-9"));
        fireEvent.change(await screen.findByTestId("menu-category-name"), { target: { value: "Rolls" } });

        fireEvent.click(screen.getByTestId("menu-category-save"));

        await waitFor(() => expect(mockFetchMenuItems).toHaveBeenCalledTimes(2));
        expect(mockRenameCategory).toHaveBeenCalledWith(9, { name: "Rolls", nameAr: "لفائف" });
        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
    });

    it("reads the items again after a category delete", async () => {
        mockDeleteCategory.mockResolvedValue(undefined);
        renderSections();
        fireEvent.click(toggleOf("menu-section-items"));
        await screen.findByTestId("menu-item-row-10");
        fireEvent.click(toggleOf("menu-section-categories"));
        fireEvent.click(await screen.findByTestId("menu-category-open-9"));
        fireEvent.click(await screen.findByTestId("menu-category-delete"));

        fireEvent.click(await screen.findByTestId("menu-category-delete-sheet-confirm"));

        await waitFor(() => expect(mockFetchMenuItems).toHaveBeenCalledTimes(2));
        expect(mockDeleteCategory).toHaveBeenCalledWith(9);
    });

    it("reads nothing of the items after a category rename while Items was never opened", async () => {
        mockRenameCategory.mockResolvedValue(makeCategory({ category: "Rolls" }));
        renderSections();
        fireEvent.click(toggleOf("menu-section-categories"));
        fireEvent.click(await screen.findByTestId("menu-category-open-9"));
        fireEvent.change(await screen.findByTestId("menu-category-name"), { target: { value: "Rolls" } });

        fireEvent.click(screen.getByTestId("menu-category-save"));

        await waitFor(() => expect(mockRenameCategory).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.getByTestId("menu-category-name-9").textContent).toBe("Rolls"));
        expect(mockFetchMenuItems).not.toHaveBeenCalled();
    });

    it("counts an item created in the card's own editor as soon as it is saved, without reading again", async () => {
        mockCreateMenuItem.mockResolvedValue(
            makeGroup({
                groupId: 77,
                category: "Sides",
                name: "Onion Rings",
                position: 5,
                visibleBranchIds: [],
                sizes: [makeSizeDetail({ menuItemId: 771, size: null, price: 1.5, keetaPrice: 1.6, recipe: [] })],
            })
        );
        renderSections();
        fireEvent.click(toggleOf("menu-section-items"));
        await screen.findByRole("heading", { level: 2, name: "Items (3)" });

        fireEvent.click(screen.getByTestId("menu-items-chip-sides"));
        fireEvent.click(screen.getByTestId("menu-items-add"));
        fireEvent.change(await screen.findByTestId("menu-item-name"), { target: { value: "Onion Rings" } });
        fireEvent.change(screen.getByTestId("menu-item-price-single"), { target: { value: "1.5" } });
        fireEvent.change(screen.getByTestId("menu-item-keeta-single"), { target: { value: "1.6" } });
        fireEvent.click(screen.getByTestId("menu-item-submit"));

        // The editor is still fading out and hides the page from assistive technology: read the count by its id.
        await waitFor(() => expect(screen.getByTestId("menu-section-items-count").textContent).toBe("(4)"));
        expect(screen.getByTestId("menu-item-row-77")).toBeTruthy();
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("reads the categories again after an item create, so the Categories card's item counts stay true", async () => {
        mockCreateMenuItem.mockResolvedValue(
            makeGroup({
                groupId: 77,
                category: "Sides",
                name: "Onion Rings",
                position: 5,
                visibleBranchIds: [],
                sizes: [makeSizeDetail({ menuItemId: 771, size: null, price: 1.5, keetaPrice: 1.6, recipe: [] })],
            })
        );
        renderSections();
        fireEvent.click(toggleOf("menu-section-items"));
        await screen.findByTestId("menu-item-row-10");
        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
        mockFetchCategories.mockResolvedValue([...BUILT_IN_CATEGORIES.map(category => (category.category === "Sides" ? { ...category, itemCount: 2 } : category)), makeCategory()]);

        fireEvent.click(screen.getByTestId("menu-items-chip-sides"));
        fireEvent.click(screen.getByTestId("menu-items-add"));
        fireEvent.change(await screen.findByTestId("menu-item-name"), { target: { value: "Onion Rings" } });
        fireEvent.change(screen.getByTestId("menu-item-price-single"), { target: { value: "1.5" } });
        fireEvent.change(screen.getByTestId("menu-item-keeta-single"), { target: { value: "1.6" } });
        fireEvent.click(screen.getByTestId("menu-item-submit"));

        await waitFor(() => expect(mockFetchCategories).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.getByTestId("menu-item-row-77")).toBeTruthy());
    });
});

// The Modifiers card holds the modifier Groups (shown first), the Keeta choice groups and the items' groups. It
// shows no count: the groups are only part of what it holds, and the Keeta panels are read only when chosen.
describe("MenuEditorSections: Modifiers", () => {
    beforeEach(() => {
        mockFeature.mockReturnValue({ loading: false, enabled: true });
    });

    it("starts folded, with nothing of it mounted and nothing requested", () => {
        renderSections();

        expect(expandedOf("menu-section-modifiers")).toBe("false");
        expect(screen.queryByTestId("menu-modifiers")).toBeNull();
        expect(mockFetchModifierGroups).not.toHaveBeenCalled();
        expect(mockFetchExtras).not.toHaveBeenCalled();
        expect(mockFetchToppings).not.toHaveBeenCalled();
        expect(menuAdminCalls()).toBe(0);
    });

    it("reads the groups once when first opened, never the old extras and drizzles, and no Keeta group", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect(await screen.findByTestId("modifier-group-row-1")).toBeTruthy();
        expect(mockFetchModifierGroups).toHaveBeenCalledTimes(1);
        expect(mockFetchModifierGroups).toHaveBeenCalledWith(false);
        expect(mockFetchExtras).not.toHaveBeenCalled();
        expect(mockFetchToppings).not.toHaveBeenCalled();
        expect(jest.mocked(fetchKeetaGroups)).not.toHaveBeenCalled();
        expect(screen.getByRole("heading", { level: 2, name: "Modifiers" })).toBeTruthy();
        expect(screen.queryByTestId("menu-section-modifiers-count")).toBeNull();
    });

    it("shows the error when the read fails", async () => {
        mockFetchModifierGroups.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect((await screen.findByTestId("menu-modifier-groups-error")).textContent).toContain("Request failed (HTTP 500)");
    });

    it("shows the empty text once the list has answered empty", async () => {
        mockFetchModifierGroups.mockResolvedValue([]);
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect(await screen.findByTestId("menu-modifier-groups-empty")).toBeTruthy();
    });

    it("reads nothing more when folded and opened again, and keeps the list mounted", async () => {
        renderSections();
        fireEvent.click(toggleOf("menu-section-modifiers"));
        await screen.findByTestId("modifier-group-row-1");

        fireEvent.click(toggleOf("menu-section-modifiers"));
        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect(expandedOf("menu-section-modifiers")).toBe("true");
        expect(mockFetchModifierGroups).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("modifier-group-row-1")).toBeTruthy();
    });

    it("remembers the fold under menuAdmin.section.modifiers", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));
        expect(window.localStorage.getItem("menuAdmin.section.modifiers")).toBe("expanded");
        await screen.findByTestId("modifier-group-row-1");
        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect(window.localStorage.getItem("menuAdmin.section.modifiers")).toBe("collapsed");
    });

    it("loads at mount when the owner left it open", async () => {
        window.localStorage.setItem("menuAdmin.section.modifiers", "expanded");

        renderSections();

        expect(expandedOf("menu-section-modifiers")).toBe("true");
        expect(await screen.findByTestId("modifier-group-row-1")).toBeTruthy();
        expect(mockFetchModifierGroups).toHaveBeenCalledTimes(1);
    });

    it("reads once when the app mounts under StrictMode, which runs every effect twice", async () => {
        window.localStorage.setItem("menuAdmin.section.modifiers", "expanded");

        render(
            <React.StrictMode>
                <MenuEditorSections role={StaffRoles.OWNER} />
            </React.StrictMode>
        );

        expect(await screen.findByTestId("modifier-group-row-1")).toBeTruthy();
        expect(mockFetchModifierGroups).toHaveBeenCalledTimes(1);
    });

    it("stays folded for good, and requests nothing, when the owner left it folded", () => {
        window.localStorage.setItem("menuAdmin.section.modifiers", "collapsed");

        renderSections();

        expect(expandedOf("menu-section-modifiers")).toBe("false");
        expect(menuAdminCalls()).toBe(0);
    });

    it("keeps Ingredients and Modifiers independent: opening one reads nothing of the other", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));
        await screen.findByTestId("modifier-group-row-1");

        expect(expandedOf("menu-section-ingredients")).toBe("false");
        expect(mockFetchIngredients).not.toHaveBeenCalled();
    });
});

// Modifier groups off: the card holds Extras & drizzles as before, and the new endpoints are never read.
describe("MenuEditorSections: Modifiers with modifier groups off", () => {
    it("starts folded, with nothing of it mounted and nothing requested", () => {
        renderSections();

        expect(expandedOf("menu-section-modifiers")).toBe("false");
        expect(screen.queryByTestId("menu-modifiers")).toBeNull();
        expect(mockFetchExtras).not.toHaveBeenCalled();
        expect(mockFetchToppings).not.toHaveBeenCalled();
        expect(menuAdminCalls()).toBe(0);
    });

    it("reads the extras and the drizzles once, together, when first opened, no Keeta group and no modifier group", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect(await screen.findByTestId("menu-extra-row-20")).toBeTruthy();
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        expect(mockFetchExtras).toHaveBeenCalledWith(false);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
        expect(mockFetchToppings).toHaveBeenCalledWith(false);
        expect(mockFetchModifierGroups).not.toHaveBeenCalled();
        expect(screen.queryByTestId("menu-modifier-groups")).toBeNull();
        expect(screen.getByTestId("menu-modifiers-tab-addons").getAttribute("aria-pressed")).toBe("true");
        expect(jest.mocked(fetchKeetaGroups)).not.toHaveBeenCalled();
        expect(screen.getByRole("heading", { level: 2, name: "Modifiers" })).toBeTruthy();
        expect(screen.queryByTestId("menu-section-modifiers-count")).toBeNull();
    });

    it("shows the error when the read fails", async () => {
        mockFetchExtras.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect((await screen.findByTestId("menu-addons-error")).textContent).toContain("Request failed (HTTP 500)");
    });

    it("shows the empty text once both lists have answered empty", async () => {
        mockFetchExtras.mockResolvedValue([]);
        mockFetchToppings.mockResolvedValue([]);
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect(await screen.findByTestId("menu-addons-empty")).toBeTruthy();
    });

    it("reads nothing more when folded and opened again, and keeps the lists mounted", async () => {
        renderSections();
        fireEvent.click(toggleOf("menu-section-modifiers"));
        await screen.findByTestId("menu-extra-row-20");

        fireEvent.click(toggleOf("menu-section-modifiers"));
        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect(expandedOf("menu-section-modifiers")).toBe("true");
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-extra-row-20")).toBeTruthy();
    });

    it("reads once when the app mounts under StrictMode, which runs every effect twice", async () => {
        window.localStorage.setItem("menuAdmin.section.modifiers", "expanded");

        render(
            <React.StrictMode>
                <MenuEditorSections role={StaffRoles.OWNER} />
            </React.StrictMode>
        );

        expect(await screen.findByTestId("menu-extra-row-20")).toBeTruthy();
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
    });

    it("shows a drizzle created in the card's own sheet as soon as it is saved, without reading again", async () => {
        const created = makeTopping({ id: 31, name: "Pesto Drizzle", position: 2 });
        mockCreateTopping.mockResolvedValue(created);
        renderSections();
        fireEvent.click(toggleOf("menu-section-modifiers"));
        await screen.findByTestId("menu-extra-row-20");

        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
        fireEvent.click(screen.getByTestId("menu-addons-add"));
        await screen.findByTestId("menu-drizzle-sheet");
        fireEvent.change(screen.getByTestId("menu-drizzle-name"), { target: { value: "Pesto Drizzle" } });
        fireEvent.change(screen.getByTestId("menu-drizzle-price"), { target: { value: "0.3" } });
        fireEvent.change(screen.getByTestId("menu-drizzle-keeta"), { target: { value: "0.35" } });
        fireEvent.click(screen.getByTestId("menu-drizzle-save"));

        expect(await screen.findByTestId("menu-drizzle-row-31")).toBeTruthy();
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
    });

    it("remembers the fold under menuAdmin.section.modifiers", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));
        expect(window.localStorage.getItem("menuAdmin.section.modifiers")).toBe("expanded");
        await screen.findByTestId("menu-extra-row-20");
        fireEvent.click(toggleOf("menu-section-modifiers"));

        expect(window.localStorage.getItem("menuAdmin.section.modifiers")).toBe("collapsed");
    });

    it("loads at mount when the owner left it open", async () => {
        window.localStorage.setItem("menuAdmin.section.modifiers", "expanded");

        renderSections();

        expect(expandedOf("menu-section-modifiers")).toBe("true");
        expect(await screen.findByTestId("menu-extra-row-20")).toBeTruthy();
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
    });

    it("stays folded for good, and requests nothing, when the owner left it folded", () => {
        window.localStorage.setItem("menuAdmin.section.modifiers", "collapsed");

        renderSections();

        expect(expandedOf("menu-section-modifiers")).toBe("false");
        expect(menuAdminCalls()).toBe(0);
    });

    it("keeps Ingredients and Modifiers independent: opening one reads nothing of the other", async () => {
        renderSections();

        fireEvent.click(toggleOf("menu-section-modifiers"));
        await screen.findByTestId("menu-extra-row-20");

        expect(expandedOf("menu-section-ingredients")).toBe("false");
        expect(mockFetchIngredients).not.toHaveBeenCalled();
    });

    it("shows a spinner and reads neither list while the flag is loading", () => {
        mockFeature.mockReturnValue({ loading: true, enabled: false });
        window.localStorage.setItem("menuAdmin.section.modifiers", "expanded");

        renderSections();

        expect(screen.getByTestId("menu-modifiers-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-modifiers")).toBeNull();
        expect(mockFetchExtras).not.toHaveBeenCalled();
        expect(mockFetchModifierGroups).not.toHaveBeenCalled();
    });
});

describe("MenuEditorSections: what the Ingredients card shows of its own list", () => {
    it("counts zero once the read has answered with no ingredients", async () => {
        mockFetchIngredients.mockResolvedValue([]);
        renderSections();

        fireEvent.click(toggleOf("menu-section-ingredients"));

        expect(await screen.findByRole("heading", { level: 2, name: "Ingredients (0)" })).toBeTruthy();
        expect(screen.getByTestId("menu-ingredients-empty")).toBeTruthy();
    });

    it("counts an ingredient created in the card's own sheet as soon as it is saved, without reading again", async () => {
        renderSections();
        fireEvent.click(toggleOf("menu-section-ingredients"));
        await screen.findByRole("heading", { level: 2, name: "Ingredients (3)" });

        fireEvent.click(screen.getByTestId("menu-ingredients-add"));
        await screen.findByTestId("menu-ingredient-sheet");
        fireEvent.change(screen.getByTestId("menu-ingredient-name"), { target: { value: "Garlic" } });
        fireEvent.click(screen.getByTestId("menu-ingredient-save"));

        expect(await screen.findByRole("heading", { level: 2, name: "Ingredients (4)" })).toBeTruthy();
        expect(screen.getByTestId("menu-ingredient-row-20")).toBeTruthy();
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
    });

    it("reads no inventory product when the card opens, only when an ingredient sheet does", async () => {
        renderSections();
        fireEvent.click(toggleOf("menu-section-ingredients"));
        await screen.findByRole("heading", { level: 2, name: "Ingredients (3)" });
        expect(mockFetchProducts).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("menu-ingredients-add"));

        await waitFor(() => expect(mockFetchProducts).toHaveBeenCalledTimes(1));
    });
});

describe("MenuEditorSections: a manager", () => {
    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER])("gives %s only Recipes and Prep products", role => {
        render(<MenuEditorSections role={role} />);

        const cards = within(screen.getByTestId("menu-editor-sections")).getAllByTestId(/^menu-section-[a-z]+$/);
        expect(cards.map(card => card.getAttribute("data-testid"))).toEqual(["menu-section-recipes", "menu-section-preps"]);
        expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual(["Recipes", "Prep products"]);
    });

    it("mounts no section until it is opened, and requests nothing of the owner's even when the owner's cards were left open", async () => {
        for (const section of ["categories", "items", "modifiers", "ingredients"]) {
            window.localStorage.setItem(`menuAdmin.section.${section}`, "expanded");
        }
        render(<MenuEditorSections role={StaffRoles.MANAGER} />);

        expect(screen.queryByTestId("menu-recipes")).toBeNull();
        expect(screen.queryByTestId("menu-preps")).toBeNull();
        fireEvent.click(toggleOf("menu-section-recipes"));
        fireEvent.click(toggleOf("menu-section-preps"));

        expect(await screen.findByTestId("menu-recipes")).toBeTruthy();
        expect(screen.getByTestId("menu-preps")).toBeTruthy();
        expect(menuAdminCalls()).toBe(0);
        expect(jest.mocked(fetchKeetaGroups)).not.toHaveBeenCalled();
    });
});

describe("MenuEditorSections: the item editor's recipe and cost", () => {
    const UNPRICED_MOZZARELLA = makeIngredient({ id: 7, name: "Mozzarella", productId: null, productName: null, productPrice: null, costSource: "MISSING", unitCost: 0 });

    /** The cost of the stored pizza, with the one warning an ingredient without a cost raises. */
    function missingCostFor(componentId: number): void {
        mockPreview.mockResolvedValue({
            sizes: [
                {
                    key: "S",
                    lines: [makeCostLine({ componentId, costSource: "MISSING", unitCost: 0, lineCost: 0 })],
                    summary: makeCostSummary({
                        complete: false,
                        warnings: [{ code: "COMPONENT_COST_MISSING", componentId, message: `No cost for component ${componentId}` }],
                    }),
                },
            ],
        });
    }

    it("lets the owner fix the ingredient a cost warning is about without leaving the editor: the items are read again and so is the cost", async () => {
        mockFetchIngredients.mockResolvedValue([UNPRICED_MOZZARELLA, INGREDIENTS[1], INGREDIENTS[2]]);
        mockFetchMenuItem.mockResolvedValue(makeGroup({ groupId: 10, name: "Margherita" }));
        mockUpdateIngredient.mockResolvedValue(makeIngredient({ id: 7, name: "Mozzarella", manualCost: 4.5, costSource: "MANUAL", unitCost: 0.0045 }));
        missingCostFor(7);
        renderSections();
        fireEvent.click(toggleOf("menu-section-items"));
        fireEvent.click(await screen.findByTestId("menu-item-open-10"));
        fireEvent.click(await screen.findByTestId("menu-cost-warning-0-open", {}, { timeout: 3000 }));
        fireEvent.change(await screen.findByTestId("menu-ingredient-manual-cost"), { target: { value: "4.5" } });

        fireEvent.click(screen.getByTestId("menu-ingredient-save"));

        await waitFor(() => expect(mockUpdateIngredient).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(mockFetchMenuItems).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(mockPreview).toHaveBeenCalledTimes(2), { timeout: 3000 });
        expect(screen.getByTestId("menu-item-editor")).toBeTruthy();
        expect(screen.getByTestId("menu-recipe-row-7")).toBeTruthy();
    });

    it("shares the ingredient list with the Ingredients card: the recipe reads it once, the card counts it, and an ingredient made in the recipe is counted without a second read", async () => {
        mockFetchMenuItem.mockResolvedValue(makeGroup({ groupId: 10, name: "Margherita" }));
        renderSections();
        fireEvent.click(toggleOf("menu-section-items"));
        fireEvent.click(await screen.findByTestId("menu-item-open-10"));
        // The editor hides the page from assistive technology: read the count by its id.
        await waitFor(() => expect(screen.getByTestId("menu-section-ingredients-count").textContent).toBe("(3)"));
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("menu-ingredients")).toBeNull();

        fireEvent.focus(screen.getByTestId("menu-recipe-add"));
        fireEvent.change(screen.getByTestId("menu-recipe-add"), { target: { value: "Truffle oil" } });
        fireEvent.click(await screen.findByRole("option", { name: "Create “Truffle oil”…" }));
        fireEvent.click(await screen.findByTestId("menu-ingredient-save"));

        await waitFor(() => expect(screen.getByTestId("menu-section-ingredients-count").textContent).toBe("(4)"));
        expect(screen.getByTestId("menu-recipe-row-20")).toBeTruthy();
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
    });
});

describe("MenuEditorSections: a manager, with modifier groups on", () => {
    beforeEach(() => {
        window.localStorage.setItem("menuAdmin.section.modifiers", "expanded");
        mockFeature.mockReturnValue({ loading: false, enabled: true });
    });

    it("shows no Modifiers card, and never asks for the groups, while modifier groups are off or loading", async () => {
        for (const loading of [false, true]) {
            mockFeature.mockReturnValue({ loading, enabled: false });
            const view = render(<MenuEditorSections role={StaffRoles.MANAGER} />);

            expect(await screen.findByTestId("menu-section-recipes")).toBeTruthy();
            expect(screen.queryByTestId("menu-section-modifiers")).toBeNull();
            view.unmount();
        }
        expect(mockFetchModifierGroups).not.toHaveBeenCalled();
    });

    it("renders Recipes, Prep products and Modifiers, and no owner section", async () => {
        render(<MenuEditorSections role={StaffRoles.MANAGER} />);

        await screen.findByTestId("menu-modifier-groups");
        expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual(["Recipes", "Prep products", "Modifiers"]);
        expect(screen.getByTestId("menu-section-modifiers")).toBeTruthy();
        expect(screen.queryByTestId("menu-section-categories")).toBeNull();
        expect(screen.queryByTestId("menu-section-items")).toBeNull();
        expect(screen.queryByTestId("menu-section-ingredients")).toBeNull();
    });

    it("mounts none of the owner hooks: no menuAdmin call at all", async () => {
        render(<MenuEditorSections role={StaffRoles.MANAGER} />);

        await screen.findByTestId("menu-modifier-groups");

        expect(menuAdminCalls()).toBe(0);
        expect(mockFetchCategories).not.toHaveBeenCalled();
        expect(mockFetchMenuItems).not.toHaveBeenCalled();
        expect(mockFetchIngredients).not.toHaveBeenCalled();
    });
});
