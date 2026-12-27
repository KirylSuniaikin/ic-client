import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { RecipesSection } from "./RecipesSection";
import { IngredientStoreProvider } from "../../context/IngredientStoreContext";
import { MenuNoticeContext } from "../../context/MenuNoticeContext";
import type { MenuNotice } from "../../context/MenuNoticeContext";
import { createIngredient, fetchIngredients, previewMenuCost } from "../../../../../shared/api/menuAdmin";
import { fetchRecipeItem, fetchRecipeItems, saveRecipeItem } from "../../../../../shared/api/recipes";
import { MenuAdminApiError } from "../../types";
import type { RecipeItemSummaryTO, RecipeItemTO } from "../../types";
import { makeCostPreview, makeCostSummary, makeIngredient, makeRecipeLine } from "../../menuEditorFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/recipes");

const mockFetchItems = jest.mocked(fetchRecipeItems);
const mockFetchItem = jest.mocked(fetchRecipeItem);
const mockSave = jest.mocked(saveRecipeItem);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockPreview = jest.mocked(previewMenuCost);

const PHONE = 360;
const DESKTOP = 1280;

function setWidth(width: number): void {
    window.matchMedia = (query: string): MediaQueryList => {
        const min = query.match(/min-width:\s*([\d.]+)px/);
        const max = query.match(/max-width:\s*([\d.]+)px/);
        const matches = (min === null || width >= Number(min[1])) && (max === null || width <= Number(max[1]));
        return {
            matches,
            media: query,
            onchange: null,
            addListener: () => undefined,
            removeListener: () => undefined,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            dispatchEvent: () => false,
        };
    };
}

function summary(overrides: Partial<RecipeItemSummaryTO>): RecipeItemSummaryTO {
    return { groupId: 10, category: "Pizzas", name: "Pepperoni", nameAr: "بيبروني", hasRecipe: true, sizes: ["S", "M"], lineCount: 2, ...overrides };
}

const ITEMS = [
    summary({}),
    summary({ groupId: 30, category: "Sides", name: "Fries", nameAr: null, sizes: [null], lineCount: 0 }),
    summary({ groupId: 14, category: "Combo Deals", name: "Pizza Combo", nameAr: null, hasRecipe: false, sizes: [null], lineCount: 0 }),
];

// M comes first, as nothing promises the server's order of sizes.
const PEPPERONI: RecipeItemTO = {
    groupId: 10,
    category: "Pizzas",
    name: "Pepperoni",
    nameAr: "بيبروني",
    photo: null,
    hasRecipe: true,
    removableShown: true,
    sizes: [
        { menuItemId: 102, size: "M", price: 4.5, keetaPrice: 4.95, recipe: [makeRecipeLine({ amount: 120 })] },
        { menuItemId: 101, size: "S", price: 3.5, keetaPrice: null, recipe: [makeRecipeLine({ amount: 90 })] },
    ],
};

const COMBO: RecipeItemTO = {
    groupId: 14,
    category: "Combo Deals",
    name: "Pizza Combo",
    nameAr: null,
    photo: null,
    hasRecipe: false,
    removableShown: false,
    sizes: [{ menuItemId: 141, size: null, price: 6, keetaPrice: null, recipe: [] }],
};

const INGREDIENTS = [makeIngredient({ id: 7, name: "Mozzarella" }), makeIngredient({ id: 9, name: "Olives", unit: "PIECES" })];

const notify = jest.fn<void, [MenuNotice]>();

function renderSection(): void {
    render(
        <MenuNoticeContext.Provider value={notify}>
            <IngredientStoreProvider>
                <RecipesSection />
            </IngredientStoreProvider>
        </MenuNoticeContext.Provider>
    );
}

async function openItem(groupId = 10): Promise<void> {
    renderSection();
    fireEvent.click(await screen.findByTestId(`menu-recipe-item-${groupId}`));
    await screen.findByTestId("menu-recipe");
}

function amountInput(componentId: number, key: string): HTMLInputElement {
    return screen.getByTestId(`menu-recipe-amount-${componentId}-${key}`) as HTMLInputElement;
}

function commit(componentId: number, key: string, value: string): void {
    const input = amountInput(componentId, key);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
}

function typeInPicker(typed: string): void {
    const picker = screen.getByTestId("menu-recipe-add");
    fireEvent.focus(picker);
    fireEvent.mouseDown(picker);
    fireEvent.change(picker, { target: { value: typed } });
}

function save(): void {
    fireEvent.click(screen.getByTestId("menu-recipe-submit"));
}

beforeEach(() => {
    setWidth(DESKTOP);
    notify.mockClear();
    mockFetchItems.mockResolvedValue(ITEMS);
    mockFetchItem.mockImplementation(async groupId => (groupId === 14 ? COMBO : PEPPERONI));
    mockFetchIngredients.mockResolvedValue(INGREDIENTS);
    mockPreview.mockResolvedValue(makeCostPreview());
    mockSave.mockResolvedValue(PEPPERONI);
});

describe("RecipesSection: the list", () => {
    it("lists the items under their categories, saying which have no recipe yet", async () => {
        renderSection();

        await screen.findByTestId("menu-recipe-item-10");
        expect(screen.getAllByRole("heading", { level: 3 }).map(heading => heading.textContent)).toEqual(["Pizzas", "Sides", "Combo Deals"]);
        expect(screen.getByTestId("menu-recipe-item-10").textContent).toBe("Pepperoniبيبروني");
        expect(screen.getByTestId("menu-recipe-item-30").textContent).toContain("No recipe yet");
        expect(screen.getByTestId("menu-recipe-item-14").textContent).not.toContain("No recipe yet");
    });

    it("puts the items without a recipe first in their category and marks them, but not a combo, which never has one", async () => {
        mockFetchItems.mockResolvedValue([...ITEMS, summary({ groupId: 11, name: "Margherita", nameAr: null, lineCount: 0 })]);
        renderSection();
        await screen.findByTestId("menu-recipe-item-10");

        const rows = within(screen.getByTestId("menu-recipes-list")).getAllByRole("button");
        expect(rows.map(row => row.getAttribute("data-testid"))).toEqual([
            "menu-recipe-item-11",
            "menu-recipe-item-10",
            "menu-recipe-item-30",
            "menu-recipe-item-14",
        ]);
        expect(screen.getAllByTestId(/-missing$/).map(mark => mark.getAttribute("data-testid"))).toEqual([
            "menu-recipe-item-11-missing",
            "menu-recipe-item-30-missing",
        ]);
    });

    it("searches both names and says when nothing matches", async () => {
        renderSection();
        await screen.findByTestId("menu-recipe-item-10");
        const search = screen.getByTestId("menu-recipes-search");

        fireEvent.change(search, { target: { value: "بيبر" } });
        expect(screen.getByTestId("menu-recipe-item-10")).toBeTruthy();
        expect(screen.queryByTestId("menu-recipe-item-30")).toBeNull();

        fireEvent.change(search, { target: { value: "zzz" } });
        expect(screen.getByTestId("menu-recipes-empty").textContent).toBe("No item matches your search.");
    });

    it("shows a failed read with a retry", async () => {
        mockFetchItems.mockRejectedValueOnce(new Error("Server is down"));
        renderSection();

        expect((await screen.findByTestId("menu-recipes-error")).textContent).toContain("Server is down");
        fireEvent.click(screen.getByTestId("menu-recipes-retry"));

        expect(await screen.findByTestId("menu-recipe-item-10")).toBeTruthy();
        expect(screen.queryByTestId("menu-recipes-error")).toBeNull();
    });
});

describe("ItemRecipeEditor", () => {
    it.each([PHONE, DESKTOP])("loads, edits and saves every size's lines at %i px", async width => {
        setWidth(width);
        mockSave.mockResolvedValue({
            ...PEPPERONI,
            sizes: PEPPERONI.sizes.map(size => ({ ...size, recipe: [makeRecipeLine(), makeRecipeLine({ componentId: 9 })] })),
        });
        await openItem();

        expect(screen.getByRole("heading", { name: "Pepperoni", level: 1 })).toBeTruthy();
        expect(mockFetchItem).toHaveBeenCalledWith(10);
        expect(amountInput(7, "S").value).toBe("90");
        expect(amountInput(7, "M").value).toBe("120");

        commit(7, "S", "95");
        typeInPicker("Oli");
        fireEvent.click(await screen.findByRole("option", { name: "Olives" }));
        commit(9, "M", "6");
        save();

        await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
        expect(mockSave).toHaveBeenCalledWith(10, {
            sizes: [
                { menuItemId: 101, recipe: [{ componentId: 7, amount: 95, deletable: false, showToCustomer: true }] },
                {
                    menuItemId: 102,
                    recipe: [
                        { componentId: 7, amount: 120, deletable: false, showToCustomer: true },
                        { componentId: 9, amount: 6, deletable: false, showToCustomer: true },
                    ],
                },
            ],
            photoId: null,
            clearPhoto: false,
        });
        await waitFor(() => expect(screen.queryByTestId("menu-recipe-editor")).toBeNull());
        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Pepperoni", warnings: [] });
    });

    it("sends an empty recipe for every size when the last line is removed, and the list then marks the item", async () => {
        mockSave.mockResolvedValue({ ...PEPPERONI, sizes: PEPPERONI.sizes.map(size => ({ ...size, recipe: [] })) });
        await openItem();

        fireEvent.click(screen.getByTestId("menu-recipe-more-7"));
        fireEvent.click(screen.getByTestId("menu-recipe-remove-7"));
        save();

        await waitFor(() =>
            expect(mockSave).toHaveBeenCalledWith(10, { sizes: [{ menuItemId: 101, recipe: [] }, { menuItemId: 102, recipe: [] }], photoId: null, clearPhoto: false })
        );
        await waitFor(() => expect(screen.getByTestId("menu-recipe-item-10").textContent).toContain("No recipe yet"));
    });

    it("costs the recipe with the stored prices, with no way into an ingredient", async () => {
        const summaryWithWarning = makeCostSummary({ warnings: [{ code: "COMPONENT_COST_MISSING", componentId: 7, message: "No cost" }] });
        mockPreview.mockResolvedValue(makeCostPreview({ sizes: [{ key: "S", lines: [], summary: summaryWithWarning }] }));
        await openItem();

        expect((await screen.findByTestId("menu-cost-warnings", undefined, { timeout: 3000 })).textContent).toContain("Mozzarella");
        expect(screen.queryByTestId("menu-cost-warning-0-open")).toBeNull();
        expect(mockPreview).toHaveBeenCalledWith({
            sizes: [
                { key: "S", price: 3.5, keetaPrice: null, lines: [{ componentId: 7, amount: 90 }] },
                { key: "M", price: 4.5, keetaPrice: 4.95, lines: [{ componentId: 7, amount: 120 }] },
            ],
        });
    });

    it("offers no creation of an ingredient", async () => {
        await openItem();

        typeInPicker("Truffle oil");

        expect(await screen.findByText("No ingredient matches.")).toBeTruthy();
        expect(screen.queryByText("Create “Truffle oil”…")).toBeNull();
        expect(createIngredient).not.toHaveBeenCalled();
    });

    it("sends nothing while a figure is wrong", async () => {
        await openItem();

        commit(7, "S", "0");
        save();

        expect(screen.getByTestId("menu-recipe-fix")).toBeTruthy();
        expect(screen.getByTestId("menu-recipe-row-error-7").textContent).toBe("Must be more than 0.");
        expect(mockSave).not.toHaveBeenCalled();
    });

    it("keeps the draft and shows the server's message when the save fails", async () => {
        mockSave.mockRejectedValue(new MenuAdminApiError(409, "ARCHIVED", "This item is archived."));
        await openItem();

        commit(7, "S", "95");
        save();

        expect((await screen.findByTestId("menu-recipe-save-error")).textContent).toBe("This item is archived.");
        expect(amountInput(7, "S").value).toBe("95");
        expect((screen.getByTestId("menu-recipe-submit") as HTMLButtonElement).disabled).toBe(false);
    });

    it("shows a failed read with a retry", async () => {
        mockFetchItem.mockRejectedValueOnce(new Error("Not found"));
        renderSection();
        fireEvent.click(await screen.findByTestId("menu-recipe-item-10"));

        expect((await screen.findByTestId("menu-recipe-load-error")).textContent).toContain("Not found");
        expect(screen.queryByTestId("menu-recipe-submit")).toBeNull();
        fireEvent.click(screen.getByTestId("menu-recipe-load-retry"));

        expect(await screen.findByTestId("menu-recipe")).toBeTruthy();
    });

    it("closes at once when nothing changed, and asks before discarding a change", async () => {
        await openItem();
        fireEvent.click(screen.getByTestId("menu-recipe-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-recipe-editor")).toBeNull());

        fireEvent.click(screen.getByTestId("menu-recipe-item-10"));
        await screen.findByTestId("menu-recipe");
        commit(7, "S", "95");
        fireEvent.click(screen.getByRole("button", { name: "back" }));
        const sheet = await screen.findByTestId("menu-recipe-discard-sheet");
        fireEvent.click(within(sheet).getByTestId("menu-recipe-discard-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("menu-recipe-editor")).toBeNull());
        expect(mockSave).not.toHaveBeenCalled();
    });

    it("shows the no-recipe state for a category without one, with a Save for its photo and no cost", async () => {
        await openItem(14);

        expect(screen.getByTestId("menu-recipe-combo-note")).toBeTruthy();
        expect(screen.queryByTestId("menu-cost-line")).toBeNull();
        expect(screen.getByTestId("menu-recipe-submit")).toBeTruthy();
    });
});
