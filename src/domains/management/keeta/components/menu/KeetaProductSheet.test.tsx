import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaProductSheet } from "./KeetaProductSheet";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { useKeetaCatalog } from "../../hooks/useKeetaCatalog";
import {
    createKeetaProduct,
    deleteKeetaProduct,
    fetchKeetaCategories,
    fetchKeetaGroups,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaSources,
    replaceKeetaProductGroups,
    updateKeetaProduct,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaProductTO } from "../../types";
import {
    makeCategory,
    makeGroup,
    makeProduct,
    makeProductSummary,
    makeSources,
} from "../../keetaCatalogFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockCategories = jest.mocked(fetchKeetaCategories);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockGroups = jest.mocked(fetchKeetaGroups);
const mockSources = jest.mocked(fetchKeetaSources);
const mockProduct = jest.mocked(fetchKeetaProduct);
const mockCreate = jest.mocked(createKeetaProduct);
const mockUpdate = jest.mocked(updateKeetaProduct);
const mockReplaceGroups = jest.mocked(replaceKeetaProductGroups);
const mockDelete = jest.mocked(deleteKeetaProduct);

const PIZZA = makeCategory({ id: 1, displayName: "Pizza" });
const DRINKS = makeCategory({ id: 2, code: "cat-2", name: "Drinks", displayName: "Drinks", sequence: 20 });
const EXTRAS = makeGroup({ id: 21, code: "grp-21", displayName: "Extra toppings" });
const DOUGH = makeGroup({ id: 22, code: "grp-22", role: "DOUGH", displayName: "Dough choice" });

function Harness({ productId, onClose }: { productId: number | null; onClose: () => void }): React.JSX.Element | null {
    const catalog = useKeetaCatalog();
    // The sheet opens from a list that already shows the categories, so it is not mounted before they load.
    return catalog.categories.length === 0 ? null : <KeetaProductSheet open productId={productId} catalog={catalog} onClose={onClose} />;
}

async function openSheet(productId: number | null = 11, onClose: () => void = () => undefined): Promise<void> {
    render(<Harness productId={productId} onClose={onClose} />);
    await screen.findByTestId("keeta-product-form");
}

function input(testId: string): HTMLInputElement {
    return screen.getByTestId(testId) as HTMLInputElement;
}

function selectOf(testId: string): HTMLElement {
    return within(screen.getByTestId(testId)).getByRole("combobox");
}

function type(testId: string, value: string): void {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function save(): void {
    fireEvent.click(screen.getByTestId("keeta-product-save"));
}

function groupHandle(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`keeta-group-links-row-${id}-handle`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`The handle of group ${id} is not a button`);
    return element;
}

function linkedGroupNames(): string[] {
    return screen.getAllByTestId(/^keeta-group-links-row-\d+$/).map(row => row.textContent ?? "");
}

beforeEach(() => {
    mockCategories.mockResolvedValue([PIZZA, DRINKS]);
    mockProducts.mockResolvedValue([makeProductSummary()]);
    mockGroups.mockResolvedValue([EXTRAS, DOUGH]);
    mockSources.mockResolvedValue(makeSources());
    mockProduct.mockResolvedValue(makeProduct());
    mockUpdate.mockResolvedValue(makeProduct());
});

describe("KeetaProductSheet: editing a product", () => {
    it("shows the wording the product inherits as placeholders and leaves the overrides empty", async () => {
        await openSheet();

        expect(input("keeta-product-name").value).toBe("");
        expect(input("keeta-product-name").placeholder).toBe("Pepperoni Medium");
        expect(input("keeta-product-name-ar").placeholder).toBe("بيبروني وسط");
        expect(input("keeta-product-description").placeholder).toBe("Beef pepperoni and mozzarella");
        expect(input("keeta-product-price").value).toBe("4.5");
        expect(screen.getByTestId("keeta-product-featured-inherit").textContent).toBe("Follow the web menu (Yes)");
    });

    it("sends the whole product when the owner changes the name, price, description, allergens and featured flag", async () => {
        const onClose = jest.fn();
        await openSheet(11, onClose);

        type("keeta-product-name", "  Pepperoni Deluxe ");
        type("keeta-product-description", "Extra pepperoni");
        type("keeta-product-price", "5.250");
        fireEvent.mouseDown(selectOf("keeta-product-allergens"));
        fireEvent.click(await screen.findByRole("option", { name: "Eggs" }));
        fireEvent.click(screen.getByRole("option", { name: "Milk" }));
        fireEvent.click(screen.getByTestId("keeta-product-featured-no"));
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledWith(11, {
            categoryId: 1,
            name: "Pepperoni Deluxe",
            nameAr: null,
            description: "Extra pepperoni",
            descriptionAr: null,
            keetaPrice: 5.25,
            isSpecialty: false,
            availableTime: null,
            allergens: ["Milk", "Eggs"],
            enabled: true,
        });
    });

    it("sends an empty price as no price", async () => {
        await openSheet();

        type("keeta-product-price", "");
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].keetaPrice).toBeNull();
    });

    it("moves the product to the category chosen", async () => {
        await openSheet();

        fireEvent.mouseDown(selectOf("keeta-product-category"));
        fireEvent.click(await screen.findByRole("option", { name: "Drinks" }));
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].categoryId).toBe(2);
    });

    it("sends the enabled switch", async () => {
        await openSheet();

        fireEvent.click(screen.getByRole("switch", { name: "Offered on Keeta" }));
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].enabled).toBe(false);
    });

    it("shows the server's refusal inside the sheet and keeps it open", async () => {
        mockUpdate.mockRejectedValue(new KeetaApiError("Keeta price may have at most 3 decimals", 422));
        const onClose = jest.fn();
        await openSheet(11, onClose);

        type("keeta-product-price", "5.250");
        save();

        expect((await screen.findByTestId("keeta-product-error")).textContent).toContain("Keeta price may have at most 3 decimals");
        expect(onClose).not.toHaveBeenCalled();
        expect(mockReplaceGroups).not.toHaveBeenCalled();
    });

    it("blocks a price with four decimals before anything is sent", async () => {
        await openSheet();

        type("keeta-product-price", "5.2501");

        expect(screen.getByTestId("keeta-product-form").textContent).toContain("Enter an amount such as 4.500");
        expect((screen.getByTestId("keeta-product-save") as HTMLButtonElement).disabled).toBe(true);
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("shows a load failure instead of an empty form", async () => {
        mockProduct.mockRejectedValue(new KeetaApiError("Product 11 not found", 404));
        render(<Harness productId={11} onClose={() => undefined} />);

        expect((await screen.findByTestId("keeta-product-load-error")).textContent).toContain("Product 11 not found");
        expect(screen.queryByTestId("keeta-product-form")).toBeNull();
    });

    it("saves a weekly selling window chosen in the hours dialog", async () => {
        await openSheet();

        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        // The dialog is above the sheet, which MUI hides from the accessibility tree while it is open.
        const days = await screen.findAllByRole("switch");
        expect(days).toHaveLength(7);
        fireEvent.click(days[1]);
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(screen.getByTestId("keeta-time-window-summary").textContent).toContain("12:00-23:59"));
        await waitFor(() => expect(screen.getAllByRole("switch")).toHaveLength(1));
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].availableTime).toEqual({ code: 1, values: ["12:00-23:59", "", "", "", "", "", ""] });
    });

    it("clears a weekly window with All day", async () => {
        mockProduct.mockResolvedValue(makeProduct({ availableTime: { code: 1, values: ["09:00-17:00", "", "", "", "", "", ""] } }));
        await openSheet();
        expect(screen.getByTestId("keeta-time-window-summary").textContent).toContain("09:00-17:00");

        fireEvent.click(screen.getByTestId("keeta-time-window-all"));
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].availableTime).toBeNull();
    });

    it("shows a window set as date ranges as read only, and All day clears it", async () => {
        mockProduct.mockResolvedValue(makeProduct({ availableTime: { code: 2, available: [{ startTimestamp: Date.UTC(2026, 9, 23, 5, 44), endTimestamp: null }] } }));
        await openSheet();

        expect(screen.getByTestId("keeta-time-window-ranges").textContent).toContain("From 2026-10-23 08:44");
        expect(screen.queryByTestId("keeta-time-window-edit")).toBeNull();
        fireEvent.click(screen.getByTestId("keeta-time-window-reset"));
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].availableTime).toBeNull();
    });
});

describe("KeetaProductSheet: choice group links", () => {
    const linked = [
        { groupId: 21, code: "grp-21", displayName: "Extra toppings", sequence: 10 },
        { groupId: 22, code: "grp-22", displayName: "Dough choice", sequence: 20 },
    ];

    beforeEach(() => {
        mockProduct.mockResolvedValue(makeProduct({ groups: linked }));
        mockReplaceGroups.mockResolvedValue(makeProduct({ groups: [linked[1], linked[0]] }));
    });

    it("lists the linked groups in order with their role", async () => {
        await openSheet();

        const rows = screen.getAllByTestId(/^keeta-group-links-row-\d+$/);
        expect(rows.map(row => row.textContent)).toEqual([
            expect.stringContaining("Extra toppings"),
            expect.stringContaining("Dough choice"),
        ]);
        expect(rows[1].textContent).toContain("Dough");
    });

    it("saves the product, then replaces its groups with the new order", async () => {
        const onClose = jest.fn();
        await openSheet(11, onClose);

        fireEvent.keyDown(screen.getByTestId("keeta-group-links-row-21-handle"), { key: "ArrowDown" });
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockReplaceGroups).toHaveBeenCalledWith(11, [22, 21]);
        expect(mockUpdate.mock.invocationCallOrder[0]).toBeLessThan(mockReplaceGroups.mock.invocationCallOrder[0]);
    });

    it("sends nothing for a move until Save is pressed", async () => {
        await openSheet();

        fireEvent.keyDown(groupHandle(21), { key: "ArrowDown" });

        expect(linkedGroupNames()[0]).toContain("Dough choice");
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockReplaceGroups).not.toHaveBeenCalled();
    });

    it("saves nothing of a move when the owner cancels", async () => {
        const onClose = jest.fn();
        await openSheet(11, onClose);
        fireEvent.keyDown(groupHandle(21), { key: "ArrowDown" });

        fireEvent.click(screen.getByTestId("keeta-product-cancel"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockReplaceGroups).not.toHaveBeenCalled();
    });

    it("locks the group handles while the save is running, so the order sent is the order saved", async () => {
        mockUpdate.mockImplementation(() => new Promise<KeetaProductTO>(() => undefined));
        await openSheet();

        save();

        await waitFor(() => expect(groupHandle(21).disabled).toBe(true));
        expect(groupHandle(22).disabled).toBe(true);
        fireEvent.keyDown(groupHandle(21), { key: "ArrowDown" });
        expect(linkedGroupNames()[0]).toContain("Extra toppings");
    });

    it("leaves the groups alone when their order did not change", async () => {
        await openSheet();

        type("keeta-product-name", "Renamed");
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockReplaceGroups).not.toHaveBeenCalled();
    });

    it("removes a group from the product's links", async () => {
        await openSheet();

        fireEvent.click(screen.getByTestId("keeta-group-links-remove-21"));
        save();

        await waitFor(() => expect(mockReplaceGroups).toHaveBeenCalledWith(11, [22]));
    });

    it("adds a group at the end", async () => {
        mockProduct.mockResolvedValue(makeProduct({ groups: [linked[0]] }));
        await openSheet();

        fireEvent.mouseDown(selectOf("keeta-group-links-add"));
        fireEvent.click(await screen.findByRole("option", { name: "Dough choice (Dough)" }));
        save();

        await waitFor(() => expect(mockReplaceGroups).toHaveBeenCalledWith(11, [21, 22]));
    });

    it("says the product was saved when only its groups failed, and retries only the groups", async () => {
        mockReplaceGroups.mockRejectedValueOnce(new KeetaApiError("Group 22 not found", 404));
        const onClose = jest.fn();
        await openSheet(11, onClose);
        fireEvent.keyDown(screen.getByTestId("keeta-group-links-row-21-handle"), { key: "ArrowDown" });

        save();

        expect((await screen.findByTestId("keeta-product-error")).textContent).toBe(
            "The product was saved, but its choice groups were not: Group 22 not found"
        );
        expect(onClose).not.toHaveBeenCalled();
        mockReplaceGroups.mockResolvedValue(makeProduct());
        save();
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockReplaceGroups).toHaveBeenCalledTimes(2);
    });
});

describe("KeetaProductSheet: adding a product", () => {
    it("needs a name for a Keeta-only product, then creates it unlinked in the open category", async () => {
        mockCreate.mockResolvedValue(makeProduct({ id: 12, menuItemId: null, source: null, name: "Lemonade", displayName: "Lemonade" }));
        const onClose = jest.fn();
        await openSheet(null, onClose);

        expect((screen.getByTestId("keeta-product-save") as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId("keeta-product-form").textContent).toContain("A Keeta-only product needs a name.");
        type("keeta-product-name", "Lemonade");
        type("keeta-product-price", "1.250");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith({
            menuItemId: null,
            categoryId: 1,
            name: "Lemonade",
            nameAr: null,
            description: null,
            descriptionAr: null,
            keetaPrice: 1.25,
            isSpecialty: null,
            availableTime: null,
            allergens: [],
            enabled: true,
        });
        expect(mockReplaceGroups).not.toHaveBeenCalled();
    });

    it("offers only menu items that do not have a product yet and links the one chosen", async () => {
        mockCreate.mockResolvedValue(makeProduct({ id: 12, menuItemId: 6 }));
        const onClose = jest.fn();
        await openSheet(null, onClose);

        fireEvent.mouseDown(selectOf("keeta-product-source"));
        expect(await screen.findByRole("option", { name: "Tiramisu · Desserts" })).toBeTruthy();
        expect(screen.queryByRole("option", { name: /Pepperoni/ })).toBeNull();
        fireEvent.click(screen.getByRole("option", { name: "Tiramisu · Desserts" }));
        expect((screen.getByTestId("keeta-product-save") as HTMLButtonElement).disabled).toBe(false);
        expect(input("keeta-product-name").placeholder).toBe("Tiramisu");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate.mock.calls[0][0]).toMatchObject({ menuItemId: 6, name: null, categoryId: 1 });
    });

    it("links the groups once the new product exists", async () => {
        mockCreate.mockResolvedValue(makeProduct({ id: 12, menuItemId: null, source: null }));
        mockReplaceGroups.mockResolvedValue(makeProduct({ id: 12 }));
        await openSheet(null);
        type("keeta-product-name", "Lemonade");

        fireEvent.mouseDown(selectOf("keeta-group-links-add"));
        fireEvent.click(await screen.findByRole("option", { name: "Extra toppings (Custom)" }));
        save();

        await waitFor(() => expect(mockReplaceGroups).toHaveBeenCalledWith(12, [21]));
    });

    it("does not create the product twice when only its groups failed the first time", async () => {
        mockCreate.mockResolvedValue(makeProduct({ id: 12, menuItemId: null, source: null }));
        mockUpdate.mockResolvedValue(makeProduct({ id: 12 }));
        mockReplaceGroups.mockRejectedValueOnce(new KeetaApiError("boom", 500)).mockResolvedValue(makeProduct({ id: 12 }));
        const onClose = jest.fn();
        await openSheet(null, onClose);
        type("keeta-product-name", "Lemonade");
        fireEvent.mouseDown(selectOf("keeta-group-links-add"));
        fireEvent.click(await screen.findByRole("option", { name: "Extra toppings (Custom)" }));
        save();
        await screen.findByTestId("keeta-product-error");

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockUpdate).toHaveBeenCalledWith(12, expect.anything());
    });

    it("explains that a photo can be added after the first save", async () => {
        await openSheet(null);

        expect(screen.getByTestId("keeta-product-photo-later")).toBeTruthy();
        expect(screen.queryByTestId("keeta-photo-field")).toBeNull();
        expect(screen.queryByTestId("keeta-product-delete")).toBeNull();
    });
});

describe("KeetaProductSheet: deleting", () => {
    it("asks first, then deletes the product and closes", async () => {
        mockDelete.mockResolvedValue(undefined);
        const onClose = jest.fn();
        await openSheet(11, onClose);

        fireEvent.click(screen.getByTestId("keeta-product-delete"));
        const confirm = await screen.findByTestId("keeta-product-delete-sheet");
        expect(confirm.textContent).toContain("Delete “Pepperoni Medium”?");
        expect(mockDelete).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("keeta-product-delete-sheet-confirm"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockDelete).toHaveBeenCalledWith(11);
    });

    it("shows the server's refusal on the confirmation and does not close", async () => {
        mockDelete.mockRejectedValue(new KeetaApiError("Product 11 not found", 404));
        const onClose = jest.fn();
        await openSheet(11, onClose);

        fireEvent.click(screen.getByTestId("keeta-product-delete"));
        fireEvent.click(await screen.findByTestId("keeta-product-delete-sheet-confirm"));

        expect((await screen.findByTestId("keeta-product-delete-sheet-error")).textContent).toContain("Product 11 not found");
        expect(onClose).not.toHaveBeenCalled();
    });
});

describe("KeetaProductSheet: Arabic wording, the featured choice and a save in flight", () => {
    it("sends the Arabic name and description, typed right to left", async () => {
        await openSheet();

        type("keeta-product-name-ar", "  بيبروني ديلوكس ");
        type("keeta-product-description-ar", "جبنة وبيبروني");
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ nameAr: "بيبروني ديلوكس", descriptionAr: "جبنة وبيبروني" });
        expect(input("keeta-product-name-ar").getAttribute("dir")).toBe("rtl");
        expect(screen.getByTestId("keeta-product-description-ar").getAttribute("dir")).toBe("rtl");
    });

    const FEATURED_CHOICES: [string, boolean | null, boolean | null][] = [
        ["yes", true, null],
        ["no", false, null],
        ["inherit", null, false],
    ];

    it.each(FEATURED_CHOICES)("sends the featured choice %s as %s", async (choice, expected, stored) => {
        mockProduct.mockResolvedValue(makeProduct({ isSpecialty: stored }));
        await openSheet();

        fireEvent.click(screen.getByTestId(`keeta-product-featured-${choice}`));
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].isSpecialty).toBe(expected);
    });

    it("sends one request however often Save is pressed while it is running", async () => {
        let finish: () => void = () => undefined;
        mockUpdate.mockImplementation(() => new Promise<KeetaProductTO>(resolve => {
            finish = () => resolve(makeProduct());
        }));
        const onClose = jest.fn();
        await openSheet(11, onClose);

        save();
        await waitFor(() => expect((screen.getByTestId("keeta-product-save") as HTMLButtonElement).disabled).toBe(true));
        save();
        finish();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    it("locks the delete and cancel buttons while the save is running", async () => {
        mockUpdate.mockImplementation(() => new Promise<KeetaProductTO>(() => undefined));
        await openSheet();

        save();

        await waitFor(() => expect((screen.getByTestId("keeta-product-cancel") as HTMLButtonElement).disabled).toBe(true));
        expect((screen.getByTestId("keeta-product-delete") as HTMLButtonElement).disabled).toBe(true);
    });

    it("closes without saving when the owner cancels", async () => {
        const onClose = jest.fn();
        await openSheet(11, onClose);
        type("keeta-product-name", "Something else");

        fireEvent.click(screen.getByTestId("keeta-product-cancel"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockReplaceGroups).not.toHaveBeenCalled();
    });
});

describe("KeetaProductSheet: allergens", () => {
    it("offers the fourteen allergens Keeta knows", async () => {
        await openSheet();

        fireEvent.mouseDown(selectOf("keeta-product-allergens"));

        const options = await screen.findAllByRole("option");
        expect(options.map(option => option.textContent)).toEqual([
            "Celery", "Sulfite", "Milk", "Nuts", "Peanuts", "Fish", "Grains",
            "Soybeans", "Lupins", "Molluscs", "Sesame seeds", "Mustard", "Eggs", "Crustaceans",
        ]);
    });

    it("shows the allergens stored on the product as chosen and sends them back unchanged", async () => {
        mockProduct.mockResolvedValue(makeProduct({ allergens: ["Eggs", "Milk"] }));
        await openSheet();

        expect(selectOf("keeta-product-allergens").textContent).toBe("Milk, Eggs");
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].allergens).toEqual(["Eggs", "Milk"]);
    });

    it("sends an empty list when every allergen is cleared", async () => {
        mockProduct.mockResolvedValue(makeProduct({ allergens: ["Milk"] }));
        await openSheet();

        fireEvent.mouseDown(selectOf("keeta-product-allergens"));
        fireEvent.click(await screen.findByRole("option", { name: "Milk" }));
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].allergens).toEqual([]);
    });
});

describe("KeetaProductSheet: the selling-hours dialog above the sheet", () => {
    function rootOf(element: HTMLElement): HTMLElement {
        const root = element.closest<HTMLElement>(".MuiModal-root");
        if (root === null) throw new Error("expected the element to sit inside a MUI modal");
        return root;
    }

    it("opens at the sheet's own stacking level, later in the page, so it is drawn on top", async () => {
        await openSheet();
        const sheetRoot = rootOf(screen.getByTestId("keeta-product-sheet"));

        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        const dialogRoot = rootOf(await screen.findByRole("heading", { name: "Selling hours" }));

        expect(dialogRoot).not.toBe(sheetRoot);
        expect(window.getComputedStyle(sheetRoot).zIndex).toBe(String(SHEET_Z_INDEX));
        expect(window.getComputedStyle(dialogRoot).zIndex).toBe(String(SHEET_Z_INDEX));
        expect(sheetRoot.compareDocumentPosition(dialogRoot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("leaves the sheet open and its edits intact when the dialog is closed", async () => {
        await openSheet();
        type("keeta-product-name", "Typed before the hours");
        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        await screen.findByRole("heading", { name: "Selling hours" });

        fireEvent.click(screen.getByRole("button", { name: "Close" }));

        await waitFor(() => expect(screen.queryAllByRole("heading", { name: "Selling hours" })).toHaveLength(0));
        expect(input("keeta-product-name").value).toBe("Typed before the hours");
        expect(screen.getByTestId("keeta-product-form")).toBeTruthy();
    });
});
