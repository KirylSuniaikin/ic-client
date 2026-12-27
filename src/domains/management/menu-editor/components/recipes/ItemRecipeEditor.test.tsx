import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { RecipesSection } from "./RecipesSection";
import { IngredientStoreProvider } from "../../context/IngredientStoreContext";
import { MenuNoticeContext } from "../../context/MenuNoticeContext";
import type { MenuNotice } from "../../context/MenuNoticeContext";
import { fetchIngredients, previewMenuCost, uploadRecipePhoto } from "../../../../../shared/api/menuAdmin";
import { fetchRecipeItem, fetchRecipeItems, saveRecipeItem } from "../../../../../shared/api/recipes";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { MenuAdminApiError } from "../../types";
import type { RecipeItemSummaryTO, RecipeItemTO } from "../../types";
import { makeCostPreview, makeIngredient, makeMenuPhoto, makeRecipeLine } from "../../menuEditorFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/recipes");

const mockFetchItems = jest.mocked(fetchRecipeItems);
const mockFetchItem = jest.mocked(fetchRecipeItem);
const mockSave = jest.mocked(saveRecipeItem);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockPreview = jest.mocked(previewMenuCost);
const mockUploadPhoto = jest.mocked(uploadRecipePhoto);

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
    return { groupId: 10, category: "Pizzas", name: "Pepperoni", nameAr: null, hasRecipe: true, sizes: ["S", "M", "L"], lineCount: 2, ...overrides };
}

const ITEMS = [
    summary({}),
    summary({ groupId: 30, category: "Sides", name: "Fries", sizes: [null], lineCount: 0 }),
    summary({ groupId: 14, category: "Combo Deals", name: "Pizza Combo", hasRecipe: false, sizes: [null], lineCount: 0 }),
];

const PEPPERONI: RecipeItemTO = {
    groupId: 10,
    category: "Pizzas",
    name: "Pepperoni",
    nameAr: null,
    photo: null,
    hasRecipe: true,
    removableShown: true,
    sizes: [
        { menuItemId: 101, size: "S", price: 3.5, keetaPrice: null, recipe: [makeRecipeLine({ amount: 90 })] },
        { menuItemId: 102, size: "M", price: 4.5, keetaPrice: null, recipe: [makeRecipeLine({ amount: 120 })] },
        { menuItemId: 103, size: "L", price: 5.5, keetaPrice: null, recipe: [] },
    ],
};

const FRIES: RecipeItemTO = {
    groupId: 30,
    category: "Sides",
    name: "Fries",
    nameAr: null,
    photo: null,
    hasRecipe: true,
    removableShown: false,
    sizes: [{ menuItemId: 301, size: null, price: 1.2, keetaPrice: null, recipe: [] }],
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

const ITEMS_BY_ID: Record<number, RecipeItemTO> = { 10: PEPPERONI, 30: FRIES, 14: COMBO };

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

/** Opens a row's "⋯", where its switches and its removal are. */
function openMenu(componentId: number): void {
    fireEvent.click(screen.getByTestId(`menu-recipe-more-${componentId}`));
}

function openPicker(typed: string): void {
    const picker = screen.getByTestId("menu-recipe-add");
    fireEvent.focus(picker);
    fireEvent.mouseDown(picker);
    fireEvent.change(picker, { target: { value: typed } });
}

async function addOlives(): Promise<void> {
    openPicker("Oli");
    fireEvent.click(await screen.findByRole("option", { name: "Olives" }));
}

function button(testId: string): HTMLButtonElement {
    return screen.getByTestId(testId) as HTMLButtonElement;
}

function pressEscape(): void {
    fireEvent.keyDown(screen.getByRole("heading", { level: 1 }), { key: "Escape", code: "Escape" });
}

async function editorClosed(): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId("menu-recipe-editor")).toBeNull());
}

beforeEach(() => {
    setWidth(DESKTOP);
    notify.mockClear();
    mockFetchItems.mockResolvedValue(ITEMS);
    mockFetchItem.mockImplementation(async groupId => ITEMS_BY_ID[groupId]);
    mockFetchIngredients.mockResolvedValue(INGREDIENTS);
    mockPreview.mockResolvedValue(makeCostPreview());
    mockSave.mockImplementation(async groupId => ITEMS_BY_ID[groupId]);
});

describe("ItemRecipeEditor: the save payload", () => {
    it("sends the switches of a line the same way in every size that uses it", async () => {
        await openItem();

        openMenu(7);
        fireEvent.click(screen.getByTestId("menu-recipe-removable-7"));
        fireEvent.click(screen.getByTestId("menu-recipe-submit"));

        await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
        expect(mockSave).toHaveBeenCalledWith(10, {
            sizes: [
                { menuItemId: 101, recipe: [{ componentId: 7, amount: 90, deletable: true, showToCustomer: true }] },
                { menuItemId: 102, recipe: [{ componentId: 7, amount: 120, deletable: true, showToCustomer: true }] },
                { menuItemId: 103, recipe: [] },
            ],
            photoId: null,
            clearPhoto: false,
        });
    });

    it("takes away removability when a line is hidden from customers", async () => {
        await openItem();

        openMenu(7);
        fireEvent.click(screen.getByTestId("menu-recipe-removable-7"));
        fireEvent.click(screen.getByTestId("menu-recipe-shown-7"));
        fireEvent.click(screen.getByTestId("menu-recipe-submit"));

        await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
        expect(mockSave.mock.calls[0][1].sizes[0].recipe).toEqual([{ componentId: 7, amount: 90, deletable: false, showToCustomer: false }]);
    });

    it("writes the first recipe of a single-size item", async () => {
        await openItem(30);

        await addOlives();
        commit(9, "single", "2.5");
        fireEvent.click(screen.getByTestId("menu-recipe-submit"));

        await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
        expect(mockSave).toHaveBeenCalledWith(30, {
            sizes: [{ menuItemId: 301, recipe: [{ componentId: 9, amount: 2.5, deletable: false, showToCustomer: true }] }],
            photoId: null,
            clearPhoto: false,
        });
    });

    it("sends nothing while an added ingredient has no amount in any size", async () => {
        await openItem();

        await addOlives();
        fireEvent.click(screen.getByTestId("menu-recipe-submit"));

        expect(screen.getByTestId("menu-recipe-row-error-9")).toBeTruthy();
        expect(mockSave).not.toHaveBeenCalled();
    });
});

describe("ItemRecipeEditor: the photo", () => {
    const uploaded = makeMenuPhoto({ id: 77, url: "https://api.example.com/api/public/menu-photos/77.jpg" });

    function choosePhoto(): void {
        fireEvent.change(screen.getByTestId("menu-recipe-photo-input"), {
            target: { files: [new File(["bytes"], "new.jpg", { type: "image/jpeg" })] },
        });
    }

    async function uploadNewPhoto(): Promise<void> {
        mockUploadPhoto.mockResolvedValue(uploaded);
        choosePhoto();
        await waitFor(() => expect(screen.getByTestId("menu-recipe-photo-thumb").getAttribute("src")).toBe(uploaded.url));
    }

    it("stands above the recipe", async () => {
        await openItem();

        const photo = screen.getByTestId("menu-recipe-photo");
        expect(photo.compareDocumentPosition(screen.getByTestId("menu-recipe")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("is saved together with the recipe", async () => {
        await openItem();
        await uploadNewPhoto();

        fireEvent.click(screen.getByTestId("menu-recipe-submit"));

        await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
        expect(mockSave.mock.calls[0][1]).toMatchObject({ photoId: 77, clearPhoto: false });
        expect(mockSave.mock.calls[0][1].sizes).toHaveLength(3);
    });

    it("is saved alone for an item without a recipe", async () => {
        await openItem(14);
        await uploadNewPhoto();

        fireEvent.click(screen.getByTestId("menu-recipe-submit"));

        await waitFor(() => expect(mockSave).toHaveBeenCalledWith(14, { sizes: [], photoId: 77, clearPhoto: false }));
        await editorClosed();
    });

    it("asks before a new photo is thrown away", async () => {
        await openItem(14);
        await uploadNewPhoto();

        pressEscape();

        expect(await screen.findByTestId("menu-recipe-discard-sheet")).toBeTruthy();
        expect(mockSave).not.toHaveBeenCalled();
    });

    it("keeps the page and shows the reason when the upload is refused", async () => {
        await openItem();
        const before = screen.getByTestId("menu-recipe-photo-thumb").getAttribute("src");
        mockUploadPhoto.mockRejectedValue(new Error("The photo could not be read"));

        choosePhoto();

        await waitFor(() => expect(screen.getByTestId("menu-recipe-photo").textContent).toContain("The photo could not be read"));
        expect(screen.getByTestId("menu-recipe-photo-thumb").getAttribute("src")).toBe(before);
    });
});

describe("ItemRecipeEditor: discarding", () => {
    it.each([PHONE, DESKTOP])("asks on Cancel and keeps the draft on Keep editing at %i px", async width => {
        setWidth(width);
        await openItem();
        commit(7, "S", "95");

        fireEvent.click(screen.getByTestId("menu-recipe-cancel"));
        const sheet = await screen.findByTestId("menu-recipe-discard-sheet");
        fireEvent.click(within(sheet).getByTestId("menu-recipe-discard-sheet-cancel"));

        await waitFor(() => expect(screen.queryByTestId("menu-recipe-discard-sheet")).toBeNull());
        expect(amountInput(7, "S").value).toBe("95");
        expect(mockSave).not.toHaveBeenCalled();
    });

    it("asks on Escape when something changed", async () => {
        await openItem();
        commit(7, "S", "95");

        pressEscape();

        expect(await screen.findByTestId("menu-recipe-discard-sheet")).toBeTruthy();
        expect(amountInput(7, "S").value).toBe("95");
    });

    it("asks on Escape pressed in an amount cell that still holds typed text", async () => {
        await openItem();
        const input = amountInput(7, "S");
        act(() => input.focus());
        fireEvent.change(input, { target: { value: "95" } });

        fireEvent.keyDown(input, { key: "Escape", code: "Escape" });

        expect(await screen.findByTestId("menu-recipe-discard-sheet")).toBeTruthy();
        fireEvent.click(screen.getByTestId("menu-recipe-discard-sheet-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-recipe-discard-sheet")).toBeNull());
        expect(amountInput(7, "S").value).toBe("95");
    });

    it("closes on Escape in an amount cell nobody typed into", async () => {
        await openItem();
        const input = amountInput(7, "S");
        act(() => input.focus());

        fireEvent.keyDown(input, { key: "Escape", code: "Escape" });

        await editorClosed();
    });

    it("closes on Escape when nothing changed", async () => {
        await openItem();

        pressEscape();

        await editorClosed();
    });

    it("reads the stored recipe again after a discard", async () => {
        await openItem();
        commit(7, "S", "95");
        fireEvent.click(screen.getByTestId("menu-recipe-cancel"));
        fireEvent.click(await screen.findByTestId("menu-recipe-discard-sheet-confirm"));
        await editorClosed();

        fireEvent.click(screen.getByTestId("menu-recipe-item-10"));
        await screen.findByTestId("menu-recipe");

        expect(amountInput(7, "S").value).toBe("90");
        expect(mockFetchItem).toHaveBeenCalledTimes(2);
    });

    it("does not ask when a change was undone", async () => {
        await openItem();
        commit(7, "S", "95");
        commit(7, "S", "90");

        fireEvent.click(screen.getByTestId("menu-recipe-cancel"));

        await editorClosed();
        expect(screen.queryByTestId("menu-recipe-discard-sheet")).toBeNull();
    });
});

describe("ItemRecipeEditor: saving", () => {
    it("sends once and cannot be left while the save is in flight", async () => {
        let finish: (saved: RecipeItemTO) => void = () => undefined;
        mockSave.mockImplementation(() => new Promise<RecipeItemTO>(resolve => (finish = resolve)));
        await openItem();
        commit(7, "S", "95");

        fireEvent.click(screen.getByTestId("menu-recipe-submit"));
        fireEvent.click(screen.getByTestId("menu-recipe-submit"));
        fireEvent.click(screen.getByRole("button", { name: "back" }));
        pressEscape();

        expect(mockSave).toHaveBeenCalledTimes(1);
        expect(button("menu-recipe-submit").disabled).toBe(true);
        expect(button("menu-recipe-cancel").disabled).toBe(true);
        expect(amountInput(7, "S").disabled).toBe(true);
        expect(screen.queryByTestId("menu-recipe-discard-sheet")).toBeNull();
        expect(screen.getByTestId("menu-recipe-editor")).toBeTruthy();

        finish(PEPPERONI);
        await editorClosed();
    });

    it.each([PHONE, DESKTOP])("saves the kept draft on a second try and drops the message at %i px", async width => {
        setWidth(width);
        mockSave.mockRejectedValueOnce(new MenuAdminApiError(422, "INVALID", "Unknown ingredient."));
        await openItem();
        commit(7, "S", "95");

        fireEvent.click(screen.getByTestId("menu-recipe-submit"));
        expect((await screen.findByTestId("menu-recipe-save-error")).textContent).toBe("Unknown ingredient.");
        expect(notify).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("menu-recipe-submit"));

        await editorClosed();
        expect(mockSave).toHaveBeenCalledTimes(2);
        expect(mockSave.mock.calls[1]).toEqual(mockSave.mock.calls[0]);
        expect(notify).toHaveBeenCalledTimes(1);
    });
});

describe("ItemRecipeEditor: the pinned cost", () => {
    it("shows each size's cost beside Save, and keeps the figures folded until the line is pressed", async () => {
        await openItem();

        const footer = within(screen.getByTestId("menu-recipe-footer"));
        await waitFor(() => expect(footer.getByTestId("menu-cost-line-S").textContent).toBe("S 0.900"), { timeout: 3000 });
        expect(footer.getByTestId("menu-recipe-submit")).toBeTruthy();
        expect(screen.queryByTestId("menu-cost-S-margin")).toBeNull();

        fireEvent.click(screen.getByTestId("menu-cost-line"));
        expect(screen.getByTestId("menu-cost-S-margin").textContent).toBe("2.600");
    });

    it("says when the cost could not be worked out without the line being opened, and asks again", async () => {
        mockPreview.mockRejectedValueOnce(new Error("Costing is down"));
        await openItem();

        expect((await screen.findByTestId("menu-cost-error", undefined, { timeout: 3000 })).textContent).toContain("Costing is down");
        fireEvent.click(screen.getByTestId("menu-cost-retry"));

        await waitFor(() => expect(screen.queryByTestId("menu-cost-error")).toBeNull());
    });
});

describe("ItemRecipeEditor: loading and errors", () => {
    it("can be left while the recipe is still being read", async () => {
        mockFetchItem.mockImplementation(() => new Promise<RecipeItemTO>(() => undefined));
        renderSection();
        fireEvent.click(await screen.findByTestId("menu-recipe-item-10"));
        expect(screen.getByTestId("menu-recipe-editor-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-recipe-submit")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        await editorClosed();
    });

    it("keeps the recipe on screen when the ingredient list fails, and retries it", async () => {
        mockFetchIngredients.mockRejectedValueOnce(new Error("Ingredients are down"));
        await openItem();

        expect((await screen.findByTestId("menu-recipe-ingredients-error")).textContent).toContain("Ingredients are down");
        expect(amountInput(7, "S").value).toBe("90");
        fireEvent.click(screen.getByTestId("menu-recipe-ingredients-retry"));

        await waitFor(() => expect(screen.queryByTestId("menu-recipe-ingredients-error")).toBeNull());
        await addOlives();
        expect(screen.getByTestId("menu-recipe-row-9")).toBeTruthy();
    });

    it("asks for neither ingredients nor a cost for a category without a recipe", async () => {
        await openItem(14);

        pressEscape();

        await editorClosed();
        expect(mockFetchIngredients).not.toHaveBeenCalled();
        expect(mockPreview).not.toHaveBeenCalled();
    });
});

describe("ItemRecipeEditor: layout", () => {
    it("explains in the top bar why an item of a category without removal has no switches, and nothing for a pizza", async () => {
        await openItem(30);

        expect(screen.getByRole("img", { name: "About Fries" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "back" }));
        await editorClosed();
        fireEvent.click(screen.getByTestId("menu-recipe-item-10"));
        await screen.findByTestId("menu-recipe");
        expect(screen.queryByRole("img", { name: "About Pepperoni" })).toBeNull();
    });

    it.each([PHONE, DESKTOP])("opens the ingredient list above the full-screen editor at %i px", async width => {
        setWidth(width);
        await openItem();

        openPicker("Oli");
        const option = await screen.findByRole("option", { name: "Olives" });

        const popper = option.closest(".MuiAutocomplete-popper") as HTMLElement;
        expect(window.getComputedStyle(popper).zIndex).toBe(String(SHEET_Z_INDEX + 10));
    });
});
