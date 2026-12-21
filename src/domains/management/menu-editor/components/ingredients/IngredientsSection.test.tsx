import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { IngredientsSection } from "./IngredientsSection";
import { IngredientStoreProvider, useIngredientStore } from "../../context/IngredientStoreContext";
import { createIngredient, deleteIngredient, fetchIngredients, updateIngredient } from "../../../../../shared/api/menuAdmin";
import { fetchProducts } from "../../../../../shared/api/management";
import { MenuAdminApiError } from "../../types";
import type { IngredientRequest, IngredientTO } from "../../types";
import { makeIngredient } from "../../menuEditorFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/management");

const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockCreate = jest.mocked(createIngredient);
const mockUpdate = jest.mocked(updateIngredient);
const mockDelete = jest.mocked(deleteIngredient);
const mockFetchProducts = jest.mocked(fetchProducts);

const MOZZARELLA = makeIngredient({
    id: 7,
    name: "Mozzarella",
    label: "Mozzarella cheese",
    labelAr: "جبنة موزاريلا",
    unit: "GRAMS",
    unitCost: 0.0025,
    costSource: "PRODUCT",
    productName: "Mozzarella block",
    usedByLines: 4,
});
const OIL = makeIngredient({
    id: 8,
    name: "Olive oil",
    label: null,
    labelAr: null,
    unit: "ML",
    unitCost: 0,
    costSource: "MISSING",
    productId: null,
    productName: null,
    productPrice: null,
    productUnit: null,
    usedByLines: 0,
});
const CUPS = makeIngredient({ id: 9, name: "Paper cups", unit: "PIECES", unitCost: 0.05, costSource: "MANUAL", manualCost: 0.05, productName: null, usedByLines: 2 });

function renderSection(): void {
    render(
        <IngredientStoreProvider>
            <IngredientsSection />
        </IngredientStoreProvider>
    );
}

async function renderLoaded(): Promise<void> {
    renderSection();
    await screen.findByTestId("menu-ingredient-row-7");
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function missingFlag(testId: string): string | null {
    return screen.getByTestId(testId).getAttribute("data-missing");
}

beforeEach(() => {
    mockFetchIngredients.mockResolvedValue([MOZZARELLA, OIL, CUPS]);
    mockFetchProducts.mockResolvedValue([]);
    mockCreate.mockImplementation(async (request: IngredientRequest) => makeIngredient({ id: 20, ...request, productName: null, usedByLines: 0 }));
    mockUpdate.mockImplementation(async (id: number, request: IngredientRequest) => makeIngredient({ id, ...request, productName: null, usedByLines: 4 }));
    mockDelete.mockResolvedValue(undefined);
});

function rowIds(): Array<string | null> {
    return screen.getAllByTestId(/^menu-ingredient-row-/).map(row => row.getAttribute("data-testid"));
}

/** A button beside the section that reads the store again, as another screen of the editor can. */
function ReloadButton(): React.JSX.Element {
    const store = useIngredientStore();
    return <button onClick={() => void store.reload()}>Read again</button>;
}

describe("IngredientsSection: the rows", () => {
    it("reads the store when it mounts, and once", async () => {
        await renderLoaded();

        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
    });

    it("lists the ingredients in the store's order, by name", async () => {
        mockFetchIngredients.mockResolvedValue([OIL, CUPS, MOZZARELLA]);
        renderSection();
        await screen.findByTestId("menu-ingredient-row-7");

        const rows = screen.getAllByTestId(/^menu-ingredient-row-/).map(row => row.getAttribute("data-testid"));
        expect(rows).toEqual(["menu-ingredient-row-7", "menu-ingredient-row-8", "menu-ingredient-row-9"]);
    });

    it("shows an ingredient's name, both customer labels and its unit", async () => {
        await renderLoaded();

        const row = screen.getByTestId("menu-ingredient-row-7");
        expect(within(row).getByText("Mozzarella")).toBeTruthy();
        expect(textOf("menu-ingredient-label-7")).toBe("Mozzarella cheese");
        expect(textOf("menu-ingredient-unit-7")).toBe("g");
    });

    it("shows the Arabic label right to left", async () => {
        await renderLoaded();

        const arabic = screen.getByTestId("menu-ingredient-label-ar-7");
        expect(arabic.textContent).toBe("جبنة موزاريلا");
        expect(arabic.getAttribute("dir")).toBe("rtl");
    });

    it("shows no label line for an ingredient without labels", async () => {
        await renderLoaded();

        expect(screen.queryByTestId("menu-ingredient-label-8")).toBeNull();
        expect(screen.queryByTestId("menu-ingredient-label-ar-8")).toBeNull();
    });

    it("shows the cost it resolves to, per gram, millilitre or piece, with six decimals", async () => {
        await renderLoaded();

        expect(textOf("menu-ingredient-cost-7")).toBe("0.002500 BD per g");
        expect(textOf("menu-ingredient-cost-8")).toBe("0.000000 BD per ml");
        expect(textOf("menu-ingredient-cost-9")).toBe("0.050000 BD per pcs");
    });

    it("names where the cost comes from, and flags a missing one without relying on a colour", async () => {
        await renderLoaded();

        expect(textOf("menu-ingredient-source-7")).toBe("Inventory product");
        expect(missingFlag("menu-ingredient-source-7")).toBeNull();
        expect(textOf("menu-ingredient-source-9")).toBe("Manual cost");
        expect(textOf("menu-ingredient-source-8")).toBe("No cost");
        expect(missingFlag("menu-ingredient-source-8")).toBe("true");
    });

    it("shows a cost source it does not know as it came, in a neutral chip", async () => {
        mockFetchIngredients.mockResolvedValue([makeIngredient({ id: 7, costSource: "SPREADSHEET" })]);
        await renderLoaded();

        expect(textOf("menu-ingredient-source-7")).toBe("SPREADSHEET");
        expect(missingFlag("menu-ingredient-source-7")).toBeNull();
    });

    it("shows the linked inventory product, or says there is none", async () => {
        await renderLoaded();

        expect(textOf("menu-ingredient-product-7")).toBe("Mozzarella block");
        expect(textOf("menu-ingredient-product-8")).toBe("No inventory product");
    });

    it("shows how many recipe lines use the ingredient", async () => {
        await renderLoaded();

        expect(textOf("menu-ingredient-used-7")).toBe("Recipe lines: 4");
        expect(textOf("menu-ingredient-used-8")).toBe("Recipe lines: 0");
    });
});

describe("IngredientsSection: loading, empty and failing", () => {
    it("shows a spinner, and no empty note, while the first read is out", async () => {
        mockFetchIngredients.mockReturnValue(new Promise<IngredientTO[]>(() => undefined));
        renderSection();

        expect(await screen.findByTestId("menu-ingredients-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-ingredients-empty")).toBeNull();
    });

    it("says there are no ingredients once the read has answered with none", async () => {
        mockFetchIngredients.mockResolvedValue([]);
        renderSection();

        expect((await screen.findByTestId("menu-ingredients-empty")).textContent).toBe("No ingredients yet.");
        expect(screen.queryByTestId("menu-ingredients-loading")).toBeNull();
    });

    it("shows the error with Retry when the read fails, and no empty note", async () => {
        mockFetchIngredients.mockRejectedValue(new MenuAdminApiError(502, null, "Request failed (HTTP 502)"));
        renderSection();

        const alert = await screen.findByTestId("menu-ingredients-error");

        expect(alert.textContent).toContain("Could not load the ingredients: Request failed (HTTP 502)");
        expect(screen.queryByTestId("menu-ingredients-empty")).toBeNull();
    });

    it("reads again on Retry and shows the rows when it succeeds", async () => {
        mockFetchIngredients.mockRejectedValueOnce(new Error("Failed to fetch"));
        renderSection();
        await screen.findByTestId("menu-ingredients-error");

        fireEvent.click(screen.getByRole("button", { name: "Retry" }));

        expect(await screen.findByTestId("menu-ingredient-row-7")).toBeTruthy();
        expect(screen.queryByTestId("menu-ingredients-error")).toBeNull();
        expect(mockFetchIngredients).toHaveBeenCalledTimes(2);
    });
});

describe("IngredientsSection: the sheet", () => {
    it("opens an empty sheet from Add ingredient", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-ingredients-add"));

        const sheet = await screen.findByTestId("menu-ingredient-sheet");
        expect(within(sheet).getByText("Add ingredient")).toBeTruthy();
        const name = screen.getByTestId("menu-ingredient-name");
        expect(name instanceof HTMLInputElement && name.value).toBe("");
        expect(screen.queryByTestId("menu-ingredient-delete")).toBeNull();
    });

    it("opens a row's own sheet from the row", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-ingredient-open-7"));

        const sheet = await screen.findByTestId("menu-ingredient-sheet");
        expect(within(sheet).getByText("Edit ingredient")).toBeTruthy();
        const name = screen.getByTestId("menu-ingredient-name");
        expect(name instanceof HTMLInputElement && name.value).toBe("Mozzarella");
        expect(screen.getByTestId("menu-ingredient-delete")).toBeTruthy();
    });

    it("closes the sheet on Cancel and opens a fresh one for the next row", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-ingredient-open-7"));
        await screen.findByTestId("menu-ingredient-sheet");

        fireEvent.click(screen.getByTestId("menu-ingredient-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
        fireEvent.click(screen.getByTestId("menu-ingredient-open-9"));

        await screen.findByTestId("menu-ingredient-sheet");
        const name = screen.getByTestId("menu-ingredient-name");
        expect(name instanceof HTMLInputElement && name.value).toBe("Paper cups");
    });
});

describe("IngredientsSection: writes through the sheet", () => {
    it("lists a created ingredient in its place by name, and closes the sheet", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-ingredients-add"));
        await screen.findByTestId("menu-ingredient-sheet");

        fireEvent.change(screen.getByTestId("menu-ingredient-name"), { target: { value: "Basil" } });
        fireEvent.click(screen.getByTestId("menu-ingredient-save"));

        expect(await screen.findByTestId("menu-ingredient-row-20")).toBeTruthy();
        expect(rowIds()).toEqual(["menu-ingredient-row-20", "menu-ingredient-row-7", "menu-ingredient-row-8", "menu-ingredient-row-9"]);
        expect(textOf("menu-ingredient-used-20")).toBe("Recipe lines: 0");
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
    });

    it("shows the saved changes on the row and moves a renamed ingredient to its new place", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-ingredient-open-7"));
        await screen.findByTestId("menu-ingredient-sheet");

        fireEvent.change(screen.getByTestId("menu-ingredient-name"), { target: { value: "Zzz Mozzarella" } });
        fireEvent.change(screen.getByTestId("menu-ingredient-label"), { target: { value: "Zzz label" } });
        fireEvent.click(screen.getByTestId("menu-ingredient-save"));

        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
        expect(rowIds()).toEqual(["menu-ingredient-row-8", "menu-ingredient-row-9", "menu-ingredient-row-7"]);
        expect(within(screen.getByTestId("menu-ingredient-row-7")).getByText("Zzz Mozzarella")).toBeTruthy();
        expect(textOf("menu-ingredient-label-7")).toBe("Zzz label");
    });

    it("drops a deleted ingredient's row and closes the sheet", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-ingredient-open-9"));
        await screen.findByTestId("menu-ingredient-sheet");

        fireEvent.click(screen.getByTestId("menu-ingredient-delete"));
        fireEvent.click(await screen.findByTestId("menu-ingredient-delete-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-row-9")).toBeNull());
        expect(rowIds()).toEqual(["menu-ingredient-row-7", "menu-ingredient-row-8"]);
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
        expect(mockDelete).toHaveBeenCalledWith(9);
    });

    it("leaves the list as it was when the delete is refused", async () => {
        mockDelete.mockRejectedValue(new MenuAdminApiError(409, "IN_USE", "Paper cups is used by 2 recipe lines"));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-ingredient-open-9"));
        await screen.findByTestId("menu-ingredient-sheet");

        fireEvent.click(screen.getByTestId("menu-ingredient-delete"));
        fireEvent.click(await screen.findByTestId("menu-ingredient-delete-sheet-confirm"));

        expect((await screen.findByTestId("menu-ingredient-delete-sheet-error")).textContent).toBe("Paper cups is used by 2 recipe lines");
        expect(rowIds()).toEqual(["menu-ingredient-row-7", "menu-ingredient-row-8", "menu-ingredient-row-9"]);
    });

    it("keeps the sheet's title while it fades out, instead of flipping to a new ingredient's", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-ingredient-open-7"));
        const sheet = await screen.findByTestId("menu-ingredient-sheet");

        fireEvent.click(screen.getByTestId("menu-ingredient-cancel"));

        // The dialog is still fading out here: it must not read "Add ingredient" meanwhile.
        expect(within(sheet).getByText("Edit ingredient")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
    });
});

describe("IngredientsSection: a read that fails after the rows are shown", () => {
    it("shows the error beside the rows it already has, and Retry brings the error down", async () => {
        render(
            <IngredientStoreProvider>
                <IngredientsSection />
                <ReloadButton />
            </IngredientStoreProvider>
        );
        await screen.findByTestId("menu-ingredient-row-7");
        mockFetchIngredients.mockRejectedValueOnce(new MenuAdminApiError(503, null, "Request failed (HTTP 503)"));

        fireEvent.click(screen.getByRole("button", { name: "Read again" }));

        expect((await screen.findByTestId("menu-ingredients-error")).textContent).toContain("Request failed (HTTP 503)");
        expect(rowIds()).toEqual(["menu-ingredient-row-7", "menu-ingredient-row-8", "menu-ingredient-row-9"]);
        expect(screen.queryByTestId("menu-ingredients-empty")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        await waitFor(() => expect(screen.queryByTestId("menu-ingredients-error")).toBeNull());
        expect(rowIds()).toHaveLength(3);
    });
});
