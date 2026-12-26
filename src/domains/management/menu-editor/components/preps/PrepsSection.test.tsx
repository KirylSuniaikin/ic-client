import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../../shared/i18n";

import { PrepsSection } from "./PrepsSection";
import { IngredientStoreProvider } from "../../context/IngredientStoreContext";
import { MenuNoticeContext } from "../../context/MenuNoticeContext";
import type { MenuNotice } from "../../context/MenuNoticeContext";
import { fetchIngredients } from "../../../../../shared/api/menuAdmin";
import { fetchProducts } from "../../../../../shared/api/management";
import { createPrep, fetchPrep, fetchPreps, updatePrep } from "../../../../../shared/api/recipes";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { MenuAdminApiError } from "../../types";
import type { PrepSaveRequest, PrepSummaryTO, PrepTO } from "../../types";
import type { ProductTO } from "../../../inventory/types";
import { makeIngredient } from "../../menuEditorFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/management");
jest.mock("../../../../../shared/api/recipes");

const mockFetchPreps = jest.mocked(fetchPreps);
const mockFetchPrep = jest.mocked(fetchPrep);
const mockCreate = jest.mocked(createPrep);
const mockUpdate = jest.mocked(updatePrep);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockFetchProducts = jest.mocked(fetchProducts);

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

function product(overrides: Partial<ProductTO>): ProductTO {
    return { id: 41, name: "Tomatoes", targetPrice: 1, price: 1, isInventory: true, isPurchasable: true, isBundle: false, topVendor: null, unit: "GRAMS", ...overrides };
}

const PRODUCTS = [product({}), product({ id: 42, name: "Sugar" }), product({ id: 43, name: "Mystery", unit: null })];

const SUMMARY: PrepSummaryTO = { id: 5, name: "Marinara", unit: "GRAMS", batchYield: 16500, lineCount: 2, unitCost: 0.002, costSource: "BATCH" };

const STORED: PrepTO = {
    ...SUMMARY,
    batchCost: 33,
    warnings: [{ code: "BATCH_YIELD_MISSING", message: "no yield" }],
    lines: [
        { productId: 41, componentId: null, name: "Tomatoes", unit: "GRAMS", amount: 12000, lineCost: 24 },
        { productId: null, componentId: 17, name: "Salt", unit: "GRAMS", amount: 350, lineCost: 1 },
    ],
};

const INGREDIENTS = [
    makeIngredient({ id: 5, name: "Marinara", batch: true, productId: null }),
    makeIngredient({ id: 17, name: "Salt", productId: 44 }),
    makeIngredient({ id: 20, name: "Pesto", productId: null, batch: false, unit: "ML" }),
    makeIngredient({ id: 21, name: "Basil", productId: null, batch: false }),
];

const notify = jest.fn<void, [MenuNotice]>();

function renderSection(): void {
    render(
        <MenuNoticeContext.Provider value={notify}>
            <IngredientStoreProvider>
                <PrepsSection />
            </IngredientStoreProvider>
        </MenuNoticeContext.Provider>
    );
}

function input(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function commit(testId: string, value: string): void {
    const cell = input(testId);
    fireEvent.focus(cell);
    fireEvent.change(cell, { target: { value } });
    fireEvent.blur(cell);
}

async function pickLine(name: string): Promise<void> {
    fireEvent.mouseDown(input("menu-prep-add-line"));
    fireEvent.click(await screen.findByRole("option", { name: new RegExp(`^${name}`) }));
}

async function openEdit(): Promise<void> {
    renderSection();
    fireEvent.click(await screen.findByTestId("menu-prep-open-5"));
    await screen.findByTestId("menu-prep-form");
}

async function openCreate(): Promise<void> {
    renderSection();
    fireEvent.click(await screen.findByTestId("menu-preps-add"));
    await screen.findByTestId("menu-prep-form");
}

beforeEach(() => {
    jest.resetAllMocks();
    setWidth(DESKTOP);
    mockFetchPreps.mockResolvedValue([SUMMARY]);
    mockFetchPrep.mockResolvedValue(STORED);
    mockFetchIngredients.mockResolvedValue(INGREDIENTS);
    mockFetchProducts.mockResolvedValue(PRODUCTS);
});

describe("PrepsSection list", () => {
    it("shows name, yield, line count and the cost per kilogram", async () => {
        renderSection();
        const row = await screen.findByTestId("menu-prep-row-5");
        expect(within(row).getByText("Marinara")).toBeTruthy();
        expect(screen.getByTestId("menu-prep-yield-5").textContent).toBe("Yield 16500 g");
        expect(screen.getByTestId("menu-prep-lines-5").textContent).toBe("Lines: 2");
        expect(screen.getByTestId("menu-prep-cost-5").textContent).toBe("2.000 BD per kg");
    });

    it("says so when there are no preps, and offers Retry after a failed read", async () => {
        mockFetchPreps.mockResolvedValueOnce([]);
        renderSection();
        expect(await screen.findByTestId("menu-preps-empty")).toBeTruthy();
    });

    it("shows the server's words for a failed read", async () => {
        mockFetchPreps.mockRejectedValueOnce(new MenuAdminApiError(500, null, "boom"));
        renderSection();
        expect((await screen.findByTestId("menu-preps-error")).textContent).toContain("boom");
        mockFetchPreps.mockResolvedValueOnce([SUMMARY]);
        fireEvent.click(screen.getByTestId("menu-preps-retry"));
        expect(await screen.findByTestId("menu-prep-row-5")).toBeTruthy();
    });
});

describe("PrepSheet create", () => {
    it("sends the name, unit, yield and lines of a new prep, keeps the sheet on the answer and reloads the ingredients", async () => {
        const created: PrepTO = { ...STORED, id: 9, name: "Pizza sauce", warnings: [] };
        mockCreate.mockResolvedValue(created);
        await openCreate();
        mockFetchPreps.mockClear();
        mockFetchIngredients.mockClear();

        fireEvent.change(input("menu-prep-name"), { target: { value: "  Pizza sauce " } });
        fireEvent.click(screen.getByTestId("menu-prep-unit-option-GRAMS"));
        fireEvent.change(input("menu-prep-yield"), { target: { value: "16500" } });
        await pickLine("Tomatoes");
        await pickLine("Pesto");
        commit("menu-prep-amount-p41", "12000");
        commit("menu-prep-amount-c20", "350,5");
        fireEvent.click(screen.getByTestId("menu-prep-save"));

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        const request: PrepSaveRequest = mockCreate.mock.calls[0][0];
        expect(request).toEqual({
            name: "Pizza sauce",
            unit: "GRAMS",
            batchYield: 16500,
            lines: [
                { productId: 41, componentId: null, amount: 12000 },
                { productId: null, componentId: 20, amount: 350.5 },
            ],
        });
        await waitFor(() => expect(mockFetchIngredients).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(mockFetchPreps).toHaveBeenCalledTimes(1));
        expect(notify).toHaveBeenCalledWith({ kind: "created", name: "Pizza sauce", warnings: [] });
        // The sheet stays on the saved answer: batch cost and the line costs are readable, and the unit is now fixed.
        expect((await screen.findByTestId("menu-prep-batch-cost")).textContent).toContain("33.000");
        expect(screen.getByTestId("menu-prep-line-cost-p41").textContent).toBe("24.000");
        expect(screen.getByTestId("menu-prep-unit-fixed")).toBeTruthy();
    });

    it("labels the units g, pcs and ml", async () => {
        await openCreate();

        expect(["GRAMS", "PIECES", "ML"].map(unit => screen.getByTestId(`menu-prep-unit-option-${unit}`).textContent)).toEqual(["g", "pcs", "ml"]);
    });

    it("keeps the explanations of a stored product behind icons, not under the fields", async () => {
        mockCreate.mockResolvedValue({ ...STORED, id: 9, warnings: [] });
        await openCreate();
        fireEvent.change(input("menu-prep-name"), { target: { value: "Marinara" } });
        fireEvent.change(input("menu-prep-yield"), { target: { value: "100" } });
        await pickLine("Tomatoes");
        commit("menu-prep-amount-p41", "10");
        fireEvent.click(screen.getByTestId("menu-prep-save"));
        const unitInfo = await screen.findByTestId("menu-prep-unit-fixed");

        const text = screen.getByTestId("menu-prep-form").textContent;
        for (const hint of ["cannot be changed", "How much one batch", "Customers may see", "from the last save"]) expect(text).not.toContain(hint);
        fireEvent.mouseOver(within(unitInfo).getByRole("img", { name: "About Unit" }));
        expect((await screen.findByRole("tooltip")).textContent).toBe("The unit cannot be changed after creation.");
    });

    it("updates rather than creates on a second save", async () => {
        mockCreate.mockResolvedValue({ ...STORED, id: 9, warnings: [] });
        mockUpdate.mockResolvedValue({ ...STORED, id: 9, warnings: [] });
        await openCreate();
        fireEvent.change(input("menu-prep-name"), { target: { value: "Marinara" } });
        fireEvent.change(input("menu-prep-yield"), { target: { value: "100" } });
        await pickLine("Tomatoes");
        commit("menu-prep-amount-p41", "10");
        fireEvent.click(screen.getByTestId("menu-prep-save"));
        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        await screen.findByTestId("menu-prep-unit-fixed");

        commit("menu-prep-amount-p41", "11");
        fireEvent.click(screen.getByTestId("menu-prep-save"));

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][0]).toBe(9);
        expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it("sends nothing and shows what is missing when Save is pressed on an empty form", async () => {
        await openCreate();

        fireEvent.click(screen.getByTestId("menu-prep-save"));

        expect(mockCreate).not.toHaveBeenCalled();
        expect(screen.getByTestId("menu-prep-fix")).toBeTruthy();
        expect(screen.getByTestId("menu-prep-no-lines")).toBeTruthy();
        // The name and the yield.
        expect(screen.getAllByText("Required.", { selector: "p" })).toHaveLength(2);
    });

    it("marks a line with no amount and one with a bad figure", async () => {
        await openCreate();
        fireEvent.change(input("menu-prep-name"), { target: { value: "X" } });
        fireEvent.change(input("menu-prep-yield"), { target: { value: "10" } });
        await pickLine("Tomatoes");
        await pickLine("Sugar");
        commit("menu-prep-amount-p42", "-3");

        fireEvent.click(screen.getByTestId("menu-prep-save"));

        expect(mockCreate).not.toHaveBeenCalled();
        expect(screen.getByTestId("menu-prep-line-error-p41").textContent).toBe("Required.");
        expect(screen.getByTestId("menu-prep-line-error-p42").textContent).toBe("Cannot be below 0.");
    });

    it("shows a taken name on the name field and keeps the draft", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "That name is taken"));
        await openCreate();
        fireEvent.change(input("menu-prep-name"), { target: { value: "Marinara" } });
        fireEvent.change(input("menu-prep-yield"), { target: { value: "10" } });
        await pickLine("Tomatoes");
        commit("menu-prep-amount-p41", "5");

        fireEvent.click(screen.getByTestId("menu-prep-save"));

        expect(await screen.findByText("That name is taken")).toBeTruthy();
        expect(input("menu-prep-name").value).toBe("Marinara");
        expect(input("menu-prep-amount-p41").value).toBe("5");
    });

    it("shows another refusal in an alert and keeps the draft", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "It contains itself"));
        await openCreate();
        fireEvent.change(input("menu-prep-name"), { target: { value: "Marinara" } });
        fireEvent.change(input("menu-prep-yield"), { target: { value: "10" } });
        await pickLine("Pesto");
        commit("menu-prep-amount-c20", "5");

        fireEvent.click(screen.getByTestId("menu-prep-save"));

        expect((await screen.findByTestId("menu-prep-error")).textContent).toContain("It contains itself");
        expect(input("menu-prep-amount-c20").value).toBe("5");
        expect(notify).not.toHaveBeenCalled();
    });

    it("offers products and other components, each with its unit, and cannot pick a product with no unit", async () => {
        await openCreate();
        fireEvent.mouseDown(input("menu-prep-add-line"));
        const options = await screen.findAllByRole("option");
        const texts = options.map(option => option.textContent ?? "");
        expect(texts).toContain("Tomatoesg");
        expect(texts).toContain("Pestoml");
        expect(texts).toContain("MysteryNo unit, so it cannot be used");
        expect(options.find(option => (option.textContent ?? "").startsWith("Mystery"))?.getAttribute("aria-disabled")).toBe("true");
    });

    it("renders the picker's list above the sheet", async () => {
        await openCreate();
        fireEvent.mouseDown(input("menu-prep-add-line"));
        const listbox = await screen.findByRole("listbox");
        const popper = listbox.closest(".MuiAutocomplete-popper");
        expect(popper).not.toBeNull();
        if (popper === null) return;
        const zIndex = Number(window.getComputedStyle(popper).zIndex);
        expect(zIndex).toBe(SHEET_Z_INDEX + 10);
    });
});

describe("PrepSheet edit", () => {
    describe("in Arabic", () => {
        afterEach(async () => {
            await act(async () => {
                await i18n.changeLanguage("en");
            });
        });

        it("writes the batch cost in the Arabic currency", async () => {
            await act(async () => {
                await i18n.changeLanguage("ar");
            });
            await openEdit();
            const text = screen.getByTestId("menu-prep-batch-cost").textContent ?? "";
            expect(text).toContain("د.ب");
            expect(text).not.toContain("BD");
        });
    });

    it("loads the stored prep with its costs and warnings, and fixes the unit", async () => {
        await openEdit();
        expect(input("menu-prep-name").value).toBe("Marinara");
        expect(input("menu-prep-yield").value).toBe("16500");
        expect(input("menu-prep-amount-p41").value).toBe("12000");
        expect(input("menu-prep-amount-c17").value).toBe("350");
        expect(screen.getByTestId("menu-prep-batch-cost").textContent).toContain("33.000");
        expect(screen.getByTestId("menu-prep-line-cost-c17").textContent).toBe("1.000");
        expect(screen.getByTestId("menu-prep-warnings")).toBeTruthy();
        expect(screen.getByTestId("menu-prep-unit-fixed")).toBeTruthy();
        expect(screen.getByTestId("menu-prep-unit-option-ML").hasAttribute("disabled")).toBe(true);
    });

    it("does not offer the prep itself as a line", async () => {
        await openEdit();
        fireEvent.mouseDown(input("menu-prep-add-line"));
        const options = await screen.findAllByRole("option");
        const names = options.map(option => option.textContent ?? "");
        expect(names.some(name => name.startsWith("Marinara"))).toBe(false);
        expect(names.some(name => name.startsWith("Tomatoes"))).toBe(false);
    });

    it("sends the edited figures to the prep's id", async () => {
        mockUpdate.mockResolvedValue({ ...STORED, batchYield: 20000 });
        await openEdit();
        fireEvent.change(input("menu-prep-yield"), { target: { value: "20000" } });
        commit("menu-prep-amount-c17", "400");

        fireEvent.click(screen.getByTestId("menu-prep-save"));

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][0]).toBe(5);
        expect(mockUpdate.mock.calls[0][1]).toEqual({
            name: "Marinara",
            unit: "GRAMS",
            batchYield: 20000,
            lines: [
                { productId: 41, componentId: null, amount: 12000 },
                { productId: null, componentId: 17, amount: 400 },
            ],
        });
        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Marinara", warnings: ["no yield"] });
    });

    it("removes a line", async () => {
        await openEdit();
        fireEvent.click(screen.getByTestId("menu-prep-remove-c17"));
        expect(screen.queryByTestId("menu-prep-line-c17")).toBeNull();
    });

    it("shows the failure and Retry when the prep cannot be read", async () => {
        mockFetchPrep.mockRejectedValueOnce(new MenuAdminApiError(500, null, "down"));
        renderSection();
        fireEvent.click(await screen.findByTestId("menu-prep-open-5"));
        expect((await screen.findByTestId("menu-prep-load-error")).textContent).toContain("down");
        fireEvent.click(screen.getByTestId("menu-prep-load-retry"));
        expect(await screen.findByTestId("menu-prep-form")).toBeTruthy();
    });

    it("closes straight away when nothing changed", async () => {
        await openEdit();
        fireEvent.click(screen.getByTestId("menu-prep-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-prep-form")).toBeNull());
    });

    it("asks before discarding changes, and keeps editing when told to", async () => {
        await openEdit();
        commit("menu-prep-amount-c17", "999");

        fireEvent.click(screen.getByTestId("menu-prep-cancel"));
        expect(await screen.findByTestId("menu-prep-discard-sheet")).toBeTruthy();
        fireEvent.click(within(screen.getByTestId("menu-prep-discard-sheet")).getByText("Keep editing"));
        await waitFor(() => expect(screen.queryByTestId("menu-prep-discard-sheet")).toBeNull());
        expect(input("menu-prep-amount-c17").value).toBe("999");

        fireEvent.click(screen.getByTestId("menu-prep-cancel"));
        fireEvent.click(within(await screen.findByTestId("menu-prep-discard-sheet")).getByText("Discard"));
        await waitFor(() => expect(screen.queryByTestId("menu-prep-form")).toBeNull());
        expect(mockUpdate).not.toHaveBeenCalled();
    });
});

describe("PrepSheet: add a recipe to an existing ingredient", () => {
    it("lists only components with no batch and no product, then saves a recipe for the chosen one", async () => {
        mockFetchPrep.mockResolvedValue({
            id: 20, name: "Pesto", unit: "ML", batchYield: null, lineCount: 0, unitCost: 0, costSource: "MISSING", batchCost: 0, warnings: [], lines: [],
        });
        mockUpdate.mockResolvedValue({ ...STORED, id: 20, name: "Pesto", unit: "ML" });
        renderSection();
        fireEvent.click(await screen.findByTestId("menu-preps-add-existing"));
        await screen.findByTestId("menu-prep-existing");
        fireEvent.mouseDown(input("menu-prep-existing-input"));
        const options = await screen.findAllByRole("option");
        expect(options.map(option => option.textContent)).toEqual(["Basil", "Pesto"]);

        fireEvent.click(options[1]);
        await screen.findByTestId("menu-prep-form");
        expect(input("menu-prep-name").value).toBe("Pesto");
        expect(screen.getByTestId("menu-prep-unit-fixed")).toBeTruthy();
        fireEvent.change(input("menu-prep-yield"), { target: { value: "500" } });
        await pickLine("Tomatoes");
        commit("menu-prep-amount-p41", "300");
        fireEvent.click(screen.getByTestId("menu-prep-save"));

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][0]).toBe(20);
        expect(mockCreate).not.toHaveBeenCalled();
    });
});

describe("PrepSheet at both widths", () => {
    it.each([PHONE, DESKTOP])("renders the whole form at %i px", async width => {
        setWidth(width);
        await openEdit();
        for (const id of ["menu-prep-name", "menu-prep-yield", "menu-prep-add-line", "menu-prep-save"]) {
            expect(screen.getByTestId(id)).toBeTruthy();
        }
        // A phone gets a bottom drawer, a PC a centred dialog.
        expect(document.querySelector(width === PHONE ? ".MuiDrawer-root" : ".MuiDialog-root")).not.toBeNull();
        expect(document.querySelector(width === PHONE ? ".MuiDialog-root" : ".MuiDrawer-root")).toBeNull();
    });

    it("is a dialog of at most 720 px on a PC", async () => {
        await openEdit();
        const paper = document.querySelector(".MuiDialog-paper");
        expect(paper).not.toBeNull();
        if (paper === null) return;
        expect(window.getComputedStyle(paper).maxWidth).toBe("720px");
    });
});

describe("PrepSheet with twelve lines", () => {
    it("holds, edits and sends twelve lines", async () => {
        const many: PrepTO = {
            ...STORED,
            lineCount: 12,
            lines: Array.from({ length: 12 }, (_, index) => ({
                productId: 100 + index, componentId: null, name: `Item ${index}`, unit: "GRAMS" as const, amount: index + 1, lineCost: 1,
            })),
        };
        mockFetchPrep.mockResolvedValue(many);
        mockUpdate.mockResolvedValue(many);
        await openEdit();
        expect(screen.getByTestId("menu-prep-lines").children).toHaveLength(12);

        commit("menu-prep-amount-p111", "50");
        fireEvent.click(screen.getByTestId("menu-prep-save"));

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        const lines = mockUpdate.mock.calls[0][1].lines;
        expect(lines).toHaveLength(12);
        expect(lines[11]).toEqual({ productId: 111, componentId: null, amount: 50 });
        expect(lines[0].amount).toBe(1);
    });
});
