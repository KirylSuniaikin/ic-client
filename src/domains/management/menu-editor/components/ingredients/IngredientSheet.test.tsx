import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { IngredientSheet } from "./IngredientSheet";
import { IngredientStoreProvider } from "../../context/IngredientStoreContext";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { createIngredient, deleteIngredient, updateIngredient } from "../../../../../shared/api/menuAdmin";
import { fetchProducts } from "../../../../../shared/api/management";
import { MenuAdminApiError } from "../../types";
import type { IngredientRequest, IngredientTO } from "../../types";
import type { ProductTO } from "../../../inventory/types";
import { makeIngredient } from "../../menuEditorFixtures.testutil";
import { hintTextOf } from "../menuHint.testutil";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/management");

const mockCreate = jest.mocked(createIngredient);
const mockUpdate = jest.mocked(updateIngredient);
const mockDelete = jest.mocked(deleteIngredient);
const mockFetchProducts = jest.mocked(fetchProducts);

function makeProduct(overrides: Partial<ProductTO> = {}): ProductTO {
    return {
        id: 70,
        name: "Mozzarella block",
        targetPrice: 4.5,
        price: 4.5,
        isInventory: true,
        isPurchasable: true,
        isBundle: false,
        topVendor: null,
        unit: "GRAMS",
        ...overrides,
    };
}

const MOZZARELLA_BLOCK = makeProduct();
const PAPER_CUPS = makeProduct({ id: 71, name: "Paper cups", price: null, unit: "PIECES" });
const TOMATO_SAUCE = makeProduct({ id: 72, name: "Tomato sauce", price: 1.2, unit: "ML" });
const MYSTERY_BOX = makeProduct({ id: 73, name: "Mystery box", price: 2, unit: null });

const STORED = makeIngredient({
    id: 7,
    name: "Mozzarella",
    unit: "GRAMS",
    label: "Mozzarella cheese",
    labelAr: "جبنة موزاريلا",
    defaultDeletable: true,
    defaultShowToCustomer: true,
    productId: 70,
    productName: "Mozzarella block",
    productPrice: 4.5,
    productUnit: "GRAMS",
    manualCost: 4.2,
    unitCost: 0.0045,
    costSource: "PRODUCT",
    usedByLines: 4,
});

/** Renders the sheet and waits for its product read to settle, so no update lands outside a test's own act. */
async function renderSheet(ingredient: IngredientTO | null = null, prefillName?: string) {
    const onClose = jest.fn<void, []>();
    const onSaved = jest.fn<void, [IngredientTO]>();
    render(
        <IngredientStoreProvider>
            <IngredientSheet open ingredient={ingredient} prefillName={prefillName} onClose={onClose} onSaved={onSaved} />
        </IngredientStoreProvider>
    );
    await productsRead();
    return { onClose, onSaved };
}

function field(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function change(testId: string, value: string): void {
    fireEvent.change(field(testId), { target: { value } });
}

function button(testId: string): HTMLButtonElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`${testId} is not a button`);
    return element;
}

function pressed(testId: string): string | null {
    return screen.getByTestId(testId).getAttribute("aria-pressed");
}

function save(): void {
    fireEvent.click(screen.getByTestId("menu-ingredient-save"));
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function missingFlag(testId: string): string | null {
    return screen.getByTestId(testId).getAttribute("data-missing");
}

/** Opens the product list and returns the entries as they read. */
async function openProducts(): Promise<HTMLElement[]> {
    fireEvent.mouseDown(field("menu-ingredient-product"));
    return screen.findAllByRole("option");
}

async function chooseProduct(entry: string): Promise<void> {
    const options = await openProducts();
    const option = options.find(candidate => (candidate.textContent ?? "").startsWith(entry));
    if (option === undefined) throw new Error(`no product entry starts with ${entry}`);
    fireEvent.click(option);
}

/** Waits for the products to be read, so the picker is settled before a test drives it. */
async function productsRead(): Promise<void> {
    await waitFor(() => expect(mockFetchProducts).toHaveBeenCalled());
    await act(async () => undefined);
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

beforeEach(() => {
    mockFetchProducts.mockResolvedValue([TOMATO_SAUCE, MOZZARELLA_BLOCK, PAPER_CUPS, MYSTERY_BOX]);
    mockCreate.mockImplementation(async (request: IngredientRequest) => makeIngredient({ id: 20, ...request, productName: null }));
    mockUpdate.mockImplementation(async (id: number, request: IngredientRequest) => makeIngredient({ id, ...request }));
    mockDelete.mockResolvedValue(undefined);
});

describe("IngredientSheet: a new ingredient", () => {
    it("opens empty, in grams, shown to customers and not removable by them", async () => {
        await renderSheet();

        expect(field("menu-ingredient-name").value).toBe("");
        expect(pressed("menu-ingredient-unit-option-GRAMS")).toBe("true");
        expect(pressed("menu-ingredient-unit-option-PIECES")).toBe("false");
        expect(pressed("menu-ingredient-unit-option-ML")).toBe("false");
        expect(field("menu-ingredient-default-shown").checked).toBe(true);
        expect(field("menu-ingredient-default-removable").checked).toBe(false);
        expect(field("menu-ingredient-product").value).toBe("No link");
        expect(field("menu-ingredient-manual-cost").value).toBe("");
    });

    it("starts with the name it was prefilled with", async () => {
        await renderSheet(null, "Truffle oil");

        expect(field("menu-ingredient-name").value).toBe("Truffle oil");
    });

    it("shows no costing facts, no delete and no rename hint", async () => {
        await renderSheet();

        expect(screen.queryByTestId("menu-ingredient-facts")).toBeNull();
        expect(screen.queryByTestId("menu-ingredient-delete")).toBeNull();
        expect(screen.queryByTestId("menu-ingredient-rename-hint")).toBeNull();
    });

    it("switches the unit through the segments' aria-pressed", async () => {
        await renderSheet();

        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-PIECES"));

        expect(pressed("menu-ingredient-unit-option-PIECES")).toBe("true");
        expect(pressed("menu-ingredient-unit-option-GRAMS")).toBe("false");
    });

    it("names the unit options by their short units", async () => {
        await renderSheet();

        expect(textOf("menu-ingredient-unit-option-GRAMS")).toBe("g");
        expect(textOf("menu-ingredient-unit-option-ML")).toBe("ml");
        expect(textOf("menu-ingredient-unit-option-PIECES")).toBe("pcs");
    });

    it("sends the exact request, with the name cleaned and a comma read as the decimal point", async () => {
        const { onSaved, onClose } = await renderSheet();

        change("menu-ingredient-name", "  Truffle   oil ");
        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-ML"));
        change("menu-ingredient-label", "Truffle");
        change("menu-ingredient-label-ar", "ترافل");
        change("menu-ingredient-manual-cost", "4,5");
        fireEvent.click(field("menu-ingredient-default-removable"));
        await chooseProduct("Tomato sauce");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockCreate).toHaveBeenCalledWith({
            name: "Truffle oil",
            unit: "ML",
            label: "Truffle",
            labelAr: "ترافل",
            defaultDeletable: true,
            defaultShowToCustomer: true,
            productId: 72,
            manualCost: 4.5,
        });
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(onSaved).toHaveBeenCalledTimes(1);
        expect(onSaved.mock.calls[0][0]).toMatchObject({ id: 20, name: "Truffle oil" });
    });

    it("sends blank labels, no manual cost and no product as null", async () => {
        const { onClose } = await renderSheet();

        change("menu-ingredient-name", "Basil");
        change("menu-ingredient-label", "   ");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate).toHaveBeenCalledWith({
            name: "Basil",
            unit: "GRAMS",
            label: null,
            labelAr: null,
            defaultDeletable: false,
            defaultShowToCustomer: true,
            productId: null,
            manualCost: null,
        });
    });

    it("types the Arabic label right to left", async () => {
        await renderSheet();

        expect(field("menu-ingredient-label-ar").getAttribute("dir")).toBe("rtl");
        expect(field("menu-ingredient-label").getAttribute("dir")).toBeNull();
    });

    it("tells the owner an empty label shows the name", async () => {
        await renderSheet();

        expect(await hintTextOf("menu-ingredient-label-hint")).toBe("Customers see this in place of the name. Leave it empty to show the name.");
    });
});

describe("IngredientSheet: defaults for new recipe lines", () => {
    it("offers both defaults as switches that assistive technology can name", async () => {
        await renderSheet();

        expect(screen.getByRole("switch", { name: "Shown to customers" })).toBeTruthy();
        expect(screen.getByRole("switch", { name: "Customer may remove" })).toBeTruthy();
    });

    it("turns Customer may remove off, and disables it, when Shown is turned off", async () => {
        await renderSheet();
        fireEvent.click(field("menu-ingredient-default-removable"));
        expect(field("menu-ingredient-default-removable").checked).toBe(true);

        fireEvent.click(field("menu-ingredient-default-shown"));

        expect(field("menu-ingredient-default-shown").checked).toBe(false);
        expect(field("menu-ingredient-default-removable").checked).toBe(false);
        expect(field("menu-ingredient-default-removable").disabled).toBe(true);
    });

    it("lets Customer may remove be turned on again once Shown is on", async () => {
        await renderSheet();
        fireEvent.click(field("menu-ingredient-default-shown"));
        fireEvent.click(field("menu-ingredient-default-shown"));

        expect(field("menu-ingredient-default-removable").disabled).toBe(false);
        fireEvent.click(field("menu-ingredient-default-removable"));
        expect(field("menu-ingredient-default-removable").checked).toBe(true);
    });

    it("sends a line that is neither shown nor removable", async () => {
        const { onClose } = await renderSheet();
        change("menu-ingredient-name", "Dough scraps");
        fireEvent.click(field("menu-ingredient-default-shown"));

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ defaultShowToCustomer: false, defaultDeletable: false }));
    });
});

describe("IngredientSheet: the manual cost", () => {
    it("shows the cost per gram beside a cost per kilogram", async () => {
        await renderSheet();

        change("menu-ingredient-manual-cost", "4.5");

        expect(textOf("menu-ingredient-per-unit-hint")).toBe("= 0.004500 BD per g");
    });

    it("shows the cost per millilitre beside a cost per litre", async () => {
        await renderSheet();
        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-ML"));

        change("menu-ingredient-manual-cost", "4,5");

        expect(textOf("menu-ingredient-per-unit-hint")).toBe("= 0.004500 BD per ml");
    });

    it("shows no per-unit cost for pieces", async () => {
        await renderSheet();
        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-PIECES"));

        change("menu-ingredient-manual-cost", "4.5");

        expect(screen.queryByTestId("menu-ingredient-per-unit-hint")).toBeNull();
    });

    it.each(["", "abc", "-1", "4.5005"])("shows no per-unit cost for the manual cost %j", async text => {
        await renderSheet();

        change("menu-ingredient-manual-cost", text);

        expect(screen.queryByTestId("menu-ingredient-per-unit-hint")).toBeNull();
    });

    it("says what the cost is per, for each unit", async () => {
        await renderSheet();
        expect(screen.getByLabelText("Manual cost (BD per kg)")).toBeTruthy();

        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-ML"));
        expect(screen.getByLabelText("Manual cost (BD per l)")).toBeTruthy();

        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-PIECES"));
        expect(screen.getByLabelText("Manual cost (BD per pc)")).toBeTruthy();
    });

    it("keeps the unit when the pressed button is clicked again", async () => {
        await renderSheet();

        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-GRAMS"));

        expect(pressed("menu-ingredient-unit-option-GRAMS")).toBe("true");
    });
});

describe("IngredientSheet: the inventory product", () => {
    it("offers No link first and then the products by name, with their price and unit", async () => {
        await renderSheet();

        const options = await openProducts();

        expect(options.map(option => option.textContent)).toEqual([
            "No link",
            "Mozzarella blockg4.500 BD per kg",
            "Mystery box2.000 BD",
            "Paper cupspcsnot bought yet",
            "Tomato sauceml1.200 BD per l",
        ]);
    });

    it("sets the product link from the picker", async () => {
        const { onClose } = await renderSheet();
        change("menu-ingredient-name", "Mozzarella");

        await chooseProduct("Mozzarella block");
        expect(field("menu-ingredient-product").value).toBe("Mozzarella block");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ productId: 70 }));
    });

    it("clears the link with No link", async () => {
        const { onClose } = await renderSheet(STORED);
        expect(field("menu-ingredient-product").value).toBe("Mozzarella block");

        await chooseProduct("No link");
        expect(field("menu-ingredient-product").value).toBe("No link");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate).toHaveBeenCalledWith(7, expect.objectContaining({ productId: null }));
    });

    it("filters the list as the owner types", async () => {
        await renderSheet();
        const input = field("menu-ingredient-product");
        act(() => input.focus());

        fireEvent.change(input, { target: { value: "pap" } });

        const options = await screen.findAllByRole("option");
        expect(options.map(option => option.textContent)).toEqual(["Paper cupspcsnot bought yet"]);
    });

    it("warns when the product is counted in another unit than the ingredient", async () => {
        await renderSheet();
        expect(screen.queryByTestId("menu-ingredient-unit-mismatch")).toBeNull();

        await chooseProduct("Paper cups");

        expect(textOf("menu-ingredient-unit-mismatch")).toBe(
            "The product is measured in pcs, this ingredient in g: the cost will not compare."
        );
    });

    it("drops the warning when the units agree again, and raises it when the ingredient's unit changes", async () => {
        await renderSheet();
        await chooseProduct("Mozzarella block");
        expect(screen.queryByTestId("menu-ingredient-unit-mismatch")).toBeNull();

        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-ML"));
        expect(textOf("menu-ingredient-unit-mismatch")).toBe(
            "The product is measured in g, this ingredient in ml: the cost will not compare."
        );

        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-GRAMS"));
        expect(screen.queryByTestId("menu-ingredient-unit-mismatch")).toBeNull();
    });

    it("does not warn for a product that has no unit", async () => {
        await renderSheet();

        await chooseProduct("Mystery box");

        expect(field("menu-ingredient-product").value).toBe("Mystery box");
        expect(screen.queryByTestId("menu-ingredient-unit-mismatch")).toBeNull();
    });

    it("shows a failed read inline with Retry, and the rest of the sheet still saves", async () => {
        mockFetchProducts.mockRejectedValueOnce(new Error("Response: 500"));
        const { onClose } = await renderSheet();

        const alert = await screen.findByTestId("menu-ingredient-products-error");
        expect(alert.textContent).toContain("Could not load the inventory products: Response: 500");
        change("menu-ingredient-name", "Basil");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ name: "Basil", productId: null }));
    });

    it("reads the products again on Retry", async () => {
        mockFetchProducts.mockRejectedValueOnce(new Error("Response: 500"));
        await renderSheet();
        await screen.findByTestId("menu-ingredient-products-error");

        fireEvent.click(screen.getByTestId("menu-ingredient-products-retry"));

        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-products-error")).toBeNull());
        expect(mockFetchProducts).toHaveBeenCalledTimes(2);
        const options = await openProducts();
        expect(options).toHaveLength(5);
    });

    it("reads the stored link by name, and keeps it, while the products are not available", async () => {
        mockFetchProducts.mockRejectedValue(new Error("Response: 500"));
        const { onClose } = await renderSheet(STORED);
        await screen.findByTestId("menu-ingredient-products-error");

        expect(field("menu-ingredient-product").value).toBe("Mozzarella block");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate).toHaveBeenCalledWith(7, expect.objectContaining({ productId: 70 }));
    });
});

describe("IngredientSheet: the inventory product, edge cases", () => {
    it("raises the product list above the sheet, where it would otherwise be hidden", async () => {
        await renderSheet();
        const options = await openProducts();

        // eslint-disable-next-line testing-library/no-node-access -- the popper is the only element that carries the stacking level
        const popper = options[0].closest(".MuiAutocomplete-popper");
        if (!(popper instanceof HTMLElement)) throw new Error("the product list is not inside its popper");

        expect(Number(getComputedStyle(popper).zIndex)).toBe(SHEET_Z_INDEX + 10);
    });

    it("keeps reading the stored link by name, and keeps it, when the products loaded without it", async () => {
        mockFetchProducts.mockResolvedValue([TOMATO_SAUCE]);
        const { onClose } = await renderSheet(STORED);

        expect(field("menu-ingredient-product").value).toBe("Mozzarella block");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate).toHaveBeenCalledWith(7, expect.objectContaining({ productId: 70 }));
    });

    it("still warns about a unit mismatch for a stored link the loaded products no longer list", async () => {
        mockFetchProducts.mockResolvedValue([TOMATO_SAUCE]);
        await renderSheet(STORED);

        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-ML"));

        expect(textOf("menu-ingredient-unit-mismatch")).toBe(
            "The product is measured in g, this ingredient in ml: the cost will not compare."
        );
    });

    it("shows a product unit it does not know as it came, and does not warn about it", async () => {
        // The wire can carry a unit this build's MeasureUnit does not list, which the type cannot say.
        const flourSack = Object.assign(makeProduct({ id: 74, name: "Flour sack", price: 1.1 }), { unit: "KG" });
        mockFetchProducts.mockResolvedValue([flourSack]);
        await renderSheet();

        const options = await openProducts();
        expect(options.map(option => option.textContent)).toEqual(["No link", "Flour sackKG1.100 BD"]);
        fireEvent.click(options[1]);

        expect(field("menu-ingredient-product").value).toBe("Flour sack");
        expect(screen.queryByTestId("menu-ingredient-unit-mismatch")).toBeNull();
    });
});

describe("IngredientSheet: validation (D3)", () => {
    it("keeps Save enabled while the form has errors, so a click can say what to fix", async () => {
        await renderSheet();
        change("menu-ingredient-manual-cost", "abc");

        expect(button("menu-ingredient-save").disabled).toBe(false);
    });

    it("sends nothing and says what to fix when Save is pressed without a name", async () => {
        await renderSheet();
        expect(screen.queryByText("Required.")).toBeNull();
        expect(screen.queryByTestId("menu-ingredient-fix")).toBeNull();

        save();

        expect(textOf("menu-ingredient-fix")).toBe("Fix the highlighted fields first.");
        expect(screen.getByText("Required.")).toBeTruthy();
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it("sends once the name is there, and the warning goes with the error", async () => {
        const { onClose } = await renderSheet();
        save();
        expect(screen.getByTestId("menu-ingredient-fix")).toBeTruthy();

        change("menu-ingredient-name", "Basil");

        expect(screen.queryByTestId("menu-ingredient-fix")).toBeNull();
        expect(screen.queryByText("Required.")).toBeNull();
        save();
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it("shows a name that is too long as it is typed", async () => {
        await renderSheet();

        change("menu-ingredient-name", "a".repeat(256));

        expect(screen.getByText("Use at most 255 characters.")).toBeTruthy();
        expect(screen.queryByTestId("menu-ingredient-fix")).toBeNull();
    });

    it.each([
        ["abc", "Enter a number, such as 3.5."],
        ["-1", "Cannot be below 0."],
        ["4.5005", "Use at most 3 decimals."],
        ["1,200.5", "Enter a number, such as 3.5."],
    ])("shows the manual cost %j as it is typed: %s", async (text: string, message: string) => {
        await renderSheet();

        change("menu-ingredient-manual-cost", text);

        expect(screen.getByText(message)).toBeTruthy();
    });

    it("sends nothing for a malformed manual cost, even with a name", async () => {
        await renderSheet();
        change("menu-ingredient-name", "Basil");
        change("menu-ingredient-manual-cost", "abc");

        save();

        expect(mockCreate).not.toHaveBeenCalled();
        expect(screen.getByTestId("menu-ingredient-fix")).toBeTruthy();
    });

    it("accepts a manual cost with a comma and three decimals", async () => {
        const { onClose } = await renderSheet();
        change("menu-ingredient-name", "Basil");

        change("menu-ingredient-manual-cost", "4,125");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ manualCost: 4.125 }));
    });
});

describe("IngredientSheet: refusals", () => {
    it("shows NAME_TAKEN on the name field and keeps the sheet open", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An ingredient named Basil already exists"));
        const { onClose } = await renderSheet();
        change("menu-ingredient-name", "Basil");

        save();

        expect(await screen.findByText("An ingredient named Basil already exists")).toBeTruthy();
        expect(screen.queryByTestId("menu-ingredient-error")).toBeNull();
        expect(field("menu-ingredient-name").getAttribute("aria-invalid")).toBe("true");
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByTestId("menu-ingredient-sheet")).toBeTruthy();
    });

    it("clears the taken-name message once the name is changed", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An ingredient named Basil already exists"));
        await renderSheet();
        change("menu-ingredient-name", "Basil");
        save();
        await screen.findByText("An ingredient named Basil already exists");

        change("menu-ingredient-name", "Basil leaves");

        expect(screen.queryByText("An ingredient named Basil already exists")).toBeNull();
        expect(field("menu-ingredient-name").getAttribute("aria-invalid")).toBe("false");
    });

    it("shows another refusal at the top, keeps the draft and leaves the sheet open", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "Manual cost is out of range"));
        const { onClose } = await renderSheet();
        change("menu-ingredient-name", "Basil");
        change("menu-ingredient-label", "Fresh basil");

        save();

        expect((await screen.findByTestId("menu-ingredient-error")).textContent).toBe("Manual cost is out of range");
        expect(field("menu-ingredient-name").value).toBe("Basil");
        expect(field("menu-ingredient-label").value).toBe("Fresh basil");
        expect(onClose).not.toHaveBeenCalled();
    });

    it("shows a network failure with its own words", async () => {
        mockCreate.mockRejectedValue(new Error("Failed to fetch"));
        await renderSheet();
        change("menu-ingredient-name", "Basil");

        save();

        expect((await screen.findByTestId("menu-ingredient-error")).textContent).toBe("Failed to fetch");
    });

    it("lets the owner save again after a refusal", async () => {
        mockCreate.mockRejectedValueOnce(new MenuAdminApiError(422, "INVALID", "Try again later"));
        const { onClose } = await renderSheet();
        change("menu-ingredient-name", "Basil");
        save();
        await screen.findByTestId("menu-ingredient-error");

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId("menu-ingredient-error")).toBeNull();
    });

    it("shows a spinner on Save while the write is in flight, and not before", async () => {
        const write = deferred<IngredientTO>();
        mockCreate.mockReturnValue(write.promise);
        await renderSheet();
        change("menu-ingredient-name", "Basil");
        expect(within(button("menu-ingredient-save")).queryByRole("progressbar")).toBeNull();

        save();

        await waitFor(() => expect(within(button("menu-ingredient-save")).getByRole("progressbar")).toBeTruthy());
        await act(async () => write.resolve(makeIngredient({ id: 20, name: "Basil" })));
    });

    it("blocks a second Save, and Cancel, while the first is in flight", async () => {
        const write = deferred<IngredientTO>();
        mockCreate.mockReturnValue(write.promise);
        const { onClose } = await renderSheet();
        change("menu-ingredient-name", "Basil");

        save();

        await waitFor(() => expect(button("menu-ingredient-save").disabled).toBe(true));
        save();
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(button("menu-ingredient-cancel").disabled).toBe(true);
        await act(async () => write.resolve(makeIngredient({ id: 20, name: "Basil" })));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

describe("IngredientSheet: an ingredient being edited", () => {
    it("opens with the stored values", async () => {
        await renderSheet(STORED);

        expect(field("menu-ingredient-name").value).toBe("Mozzarella");
        expect(pressed("menu-ingredient-unit-option-GRAMS")).toBe("true");
        expect(field("menu-ingredient-label").value).toBe("Mozzarella cheese");
        expect(field("menu-ingredient-label-ar").value).toBe("جبنة موزاريلا");
        expect(field("menu-ingredient-default-shown").checked).toBe(true);
        expect(field("menu-ingredient-default-removable").checked).toBe(true);
        expect(field("menu-ingredient-product").value).toBe("Mozzarella block");
        expect(field("menu-ingredient-manual-cost").value).toBe("4.2");
    });

    it("sends the whole ingredient to the update, keyed by its id", async () => {
        const { onClose, onSaved } = await renderSheet(STORED);
        change("menu-ingredient-label", "Shredded mozzarella");

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledWith(7, {
            name: "Mozzarella",
            unit: "GRAMS",
            label: "Shredded mozzarella",
            labelAr: "جبنة موزاريلا",
            defaultDeletable: true,
            defaultShowToCustomer: true,
            productId: 70,
            manualCost: 4.2,
        });
        expect(mockCreate).not.toHaveBeenCalled();
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 7, label: "Shredded mozzarella" }));
    });

    it("clears the manual cost when its field is emptied", async () => {
        const { onClose } = await renderSheet(STORED);

        change("menu-ingredient-manual-cost", "");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate).toHaveBeenCalledWith(7, expect.objectContaining({ manualCost: null }));
    });

    it("shows the server's IN_USE message for a unit change, keeping the draft and the sheet", async () => {
        mockUpdate.mockRejectedValue(
            new MenuAdminApiError(409, "IN_USE", "Mozzarella is used by 4 recipe lines, so its unit cannot change")
        );
        const { onClose } = await renderSheet(STORED);
        fireEvent.click(screen.getByTestId("menu-ingredient-unit-option-PIECES"));

        save();

        expect((await screen.findByTestId("menu-ingredient-error")).textContent).toBe(
            "Mozzarella is used by 4 recipe lines, so its unit cannot change"
        );
        expect(pressed("menu-ingredient-unit-option-PIECES")).toBe("true");
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByTestId("menu-ingredient-sheet")).toBeTruthy();
    });

    it("explains the rename only once the name has changed, and not when it is typed back", async () => {
        await renderSheet(STORED);
        expect(screen.queryByTestId("menu-ingredient-rename-hint")).toBeNull();

        change("menu-ingredient-name", "Mozzarella cheese");
        expect(await hintTextOf("menu-ingredient-rename-hint")).toBe("Kitchen tickets and past orders show this name, so they change too.");

        change("menu-ingredient-name", "  Mozzarella ");
        expect(screen.queryByTestId("menu-ingredient-rename-hint")).toBeNull();
    });

    it("shows what the ingredient costs now, where that comes from, and how many recipe lines use it", async () => {
        await renderSheet(STORED);

        expect(textOf("menu-ingredient-fact-cost")).toBe("0.004500 BD per g");
        expect(textOf("menu-ingredient-fact-source")).toBe("Inventory product");
        expect(missingFlag("menu-ingredient-fact-source")).toBeNull();
        expect(textOf("menu-ingredient-fact-used")).toBe("Recipe lines: 4");
    });

    it("flags a missing cost in the facts", async () => {
        await renderSheet(makeIngredient({ id: 7, costSource: "MISSING", unitCost: 0 }));

        expect(textOf("menu-ingredient-fact-source")).toBe("No cost");
        expect(missingFlag("menu-ingredient-fact-source")).toBe("true");
    });

    it("explains that a batch recipe sets the cost", async () => {
        await renderSheet(makeIngredient({ id: 7, batch: true, costSource: "BATCH" }));

        expect(await hintTextOf("menu-ingredient-batch-hint")).toBe(
            "Costed from its batch recipe: the product and the manual cost are not used while it has one."
        );
    });

    it("shows no batch hint for an ingredient that has no batch recipe", async () => {
        await renderSheet(STORED);

        expect(screen.queryByTestId("menu-ingredient-batch-hint")).toBeNull();
    });

    it("words a known warning our way and shows an unknown one as the backend said it", async () => {
        await renderSheet(
            makeIngredient({
                id: 7,
                warnings: [
                    { code: "PRODUCT_LINKED_WITHOUT_PRICE", message: "The linked product has no price yet" },
                    { code: "SOMETHING_NEW", message: "A rule the web has never heard of" },
                ],
            })
        );

        const warnings = screen.getByTestId("menu-ingredient-warnings");
        expect(within(warnings).getByText("Product never bought")).toBeTruthy();
        expect(within(warnings).queryByText("The linked product has no price yet")).toBeNull();
        expect(within(warnings).getByText("A rule the web has never heard of")).toBeTruthy();
    });

    it("shows no warnings box for an ingredient without warnings", async () => {
        await renderSheet(STORED);

        expect(screen.queryByTestId("menu-ingredient-warnings")).toBeNull();
    });
});

describe("IngredientSheet: deleting", () => {
    it("asks before it deletes, naming the ingredient", async () => {
        await renderSheet(STORED);

        fireEvent.click(screen.getByTestId("menu-ingredient-delete"));

        const confirm = await screen.findByTestId("menu-ingredient-delete-sheet");
        expect(within(confirm).getByText("Delete ingredient?")).toBeTruthy();
        expect(within(confirm).getByText("Delete “Mozzarella”? This cannot be undone.")).toBeTruthy();
        expect(mockDelete).not.toHaveBeenCalled();
    });

    it("deletes on confirm and closes the sheet", async () => {
        const { onClose } = await renderSheet(STORED);
        fireEvent.click(screen.getByTestId("menu-ingredient-delete"));

        fireEvent.click(await screen.findByTestId("menu-ingredient-delete-sheet-confirm"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockDelete).toHaveBeenCalledWith(7);
    });

    it("keeps the IN_USE refusal on the confirm sheet and leaves the ingredient alone", async () => {
        mockDelete.mockRejectedValue(new MenuAdminApiError(409, "IN_USE", "Mozzarella is used by 4 recipe lines"));
        const { onClose } = await renderSheet(STORED);
        fireEvent.click(screen.getByTestId("menu-ingredient-delete"));

        fireEvent.click(await screen.findByTestId("menu-ingredient-delete-sheet-confirm"));

        expect((await screen.findByTestId("menu-ingredient-delete-sheet-error")).textContent).toBe("Mozzarella is used by 4 recipe lines");
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByTestId("menu-ingredient-sheet")).toBeTruthy();
    });

    it("drops the refusal when the confirm sheet is cancelled and asked again", async () => {
        mockDelete.mockRejectedValueOnce(new MenuAdminApiError(409, "IN_USE", "Mozzarella is used by 4 recipe lines"));
        await renderSheet(STORED);
        fireEvent.click(screen.getByTestId("menu-ingredient-delete"));
        fireEvent.click(await screen.findByTestId("menu-ingredient-delete-sheet-confirm"));
        await screen.findByTestId("menu-ingredient-delete-sheet-error");

        fireEvent.click(screen.getByTestId("menu-ingredient-delete-sheet-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-delete-sheet")).toBeNull());
        fireEvent.click(screen.getByTestId("menu-ingredient-delete"));

        await screen.findByTestId("menu-ingredient-delete-sheet");
        expect(screen.queryByTestId("menu-ingredient-delete-sheet-error")).toBeNull();
    });
});

describe("IngredientSheet: closing", () => {
    it("closes on Cancel without a request", async () => {
        const { onClose } = await renderSheet(STORED);

        fireEvent.click(screen.getByTestId("menu-ingredient-cancel"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockCreate).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("starts every opening from a fresh draft", async () => {
        const view = render(
            <IngredientStoreProvider>
                <IngredientSheet open ingredient={null} onClose={jest.fn()} />
            </IngredientStoreProvider>
        );
        await productsRead();
        change("menu-ingredient-name", "Half typed");
        view.rerender(
            <IngredientStoreProvider>
                <IngredientSheet open={false} ingredient={null} onClose={jest.fn()} />
            </IngredientStoreProvider>
        );
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());

        view.rerender(
            <IngredientStoreProvider>
                <IngredientSheet open ingredient={null} onClose={jest.fn()} />
            </IngredientStoreProvider>
        );
        await productsRead();

        expect(field("menu-ingredient-name").value).toBe("");
    });
});
