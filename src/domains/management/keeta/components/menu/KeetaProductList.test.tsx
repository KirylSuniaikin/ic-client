import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaProductList } from "./KeetaProductList";
import { useKeetaCatalog } from "../../hooks/useKeetaCatalog";
import {
    createKeetaProduct,
    deleteKeetaProduct,
    deleteKeetaProductPhoto,
    fetchKeetaCategories,
    fetchKeetaGroups,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaSources,
    reorderKeetaProducts,
    updateKeetaProduct,
    uploadKeetaProductPhoto,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaCategoryTO } from "../../types";
import {
    makeCategory,
    makePhotoResult,
    makeProduct,
    makeProductSummary,
    makeSources,
} from "../../keetaCatalogFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockCategories = jest.mocked(fetchKeetaCategories);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockGroups = jest.mocked(fetchKeetaGroups);
const mockProduct = jest.mocked(fetchKeetaProduct);
const mockSources = jest.mocked(fetchKeetaSources);
const mockCreate = jest.mocked(createKeetaProduct);
const mockUpdate = jest.mocked(updateKeetaProduct);
const mockReorder = jest.mocked(reorderKeetaProducts);
const mockDelete = jest.mocked(deleteKeetaProduct);
const mockUpload = jest.mocked(uploadKeetaProductPhoto);
const mockRemovePhoto = jest.mocked(deleteKeetaProductPhoto);

const PIZZA = makeCategory({ id: 1, displayName: "Pizza", productCount: 2 });
const DRINKS = makeCategory({ id: 2, code: "cat-2", displayName: "Drinks", productCount: 0, sequence: 20 });
const PEPPERONI = makeProductSummary({ id: 11, displayName: "Pepperoni Medium", displayNameAr: "بيبروني وسط", keetaPrice: 4.5, specialty: true, pictureUrl: "https://img.example/pepperoni.jpg" });
const MARGHERITA = makeProductSummary({ id: 12, code: "spu-12", displayName: "Margherita Medium", displayNameAr: null, keetaPrice: null, enabled: false, pictureUrl: null, sequence: 20 });

function Harness(): React.JSX.Element {
    const catalog = useKeetaCatalog();
    return (
        <>
            <ul data-testid="counts">
                {catalog.categories.map(category => (
                    <li key={category.id}>{`${category.displayName}:${category.productCount}`}</li>
                ))}
            </ul>
            <KeetaProductList catalog={catalog} />
        </>
    );
}

function rowNames(): string[] {
    return screen.getAllByTestId(/^keeta-product-open-/).map(row => row.textContent ?? "");
}

async function renderList(): Promise<void> {
    render(<Harness />);
    await screen.findByTestId("keeta-product-row-11");
}

beforeEach(() => {
    mockCategories.mockResolvedValue([PIZZA, DRINKS]);
    mockProducts.mockResolvedValue([PEPPERONI, MARGHERITA]);
    mockGroups.mockResolvedValue([]);
    mockProduct.mockResolvedValue(makeProduct());
    mockSources.mockResolvedValue(makeSources());
});

describe("KeetaProductList: rows", () => {
    it("shows the thumbnail, names, price and the featured marker of a product", async () => {
        await renderList();

        const row = screen.getByTestId("keeta-product-open-11");
        expect(row.textContent).toContain("Pepperoni Medium");
        expect(row.textContent).toContain("بيبروني وسط");
        expect(screen.getByTestId("keeta-product-price-11").textContent).toBe("BD 4.500");
        expect(screen.getByTestId("keeta-product-featured-11")).toBeTruthy();
        expect(screen.getByTestId("keeta-product-thumb-11").getAttribute("src")).toBe("https://img.example/pepperoni.jpg");
        expect(screen.queryByTestId("keeta-product-disabled-11")).toBeNull();
    });

    it("warns about a product with no price, marks a disabled one, and shows a placeholder for a missing photo", async () => {
        await renderList();

        expect(screen.getByTestId("keeta-product-no-price-12").textContent).toBe("No Keeta price");
        expect(screen.getByTestId("keeta-product-disabled-12")).toBeTruthy();
        expect(screen.getByTestId("keeta-product-no-thumb-12")).toBeTruthy();
        expect(screen.queryByTestId("keeta-product-featured-12")).toBeNull();
    });

    it("names the category the products belong to", async () => {
        await renderList();

        expect(screen.getByTestId("keeta-product-list").textContent).toContain("Products in Pizza");
    });

    it("says so when the category has no products", async () => {
        mockProducts.mockResolvedValue([]);

        render(<Harness />);

        expect(await screen.findByTestId("keeta-products-empty")).toBeTruthy();
    });

    it("asks for a category first once the categories have loaded and there is none", async () => {
        mockCategories.mockResolvedValue([]);

        render(<Harness />);

        expect(await screen.findByTestId("keeta-products-no-category")).toBeTruthy();
        expect(screen.queryByTestId("keeta-products-categories-loading")).toBeNull();
        expect(screen.queryByTestId("keeta-product-add")).toBeNull();
    });

    it("shows a loading state, not the add-a-category prompt, while the categories load", async () => {
        let finish: (rows: KeetaCategoryTO[]) => void = () => undefined;
        mockCategories.mockImplementation(() => new Promise<KeetaCategoryTO[]>(resolve => {
            finish = resolve;
        }));

        render(<Harness />);

        expect(screen.getByTestId("keeta-products-categories-loading")).toBeTruthy();
        expect(screen.queryByTestId("keeta-products-no-category")).toBeNull();
        finish([]);
        expect(await screen.findByTestId("keeta-products-no-category")).toBeTruthy();
        expect(screen.queryByTestId("keeta-products-categories-loading")).toBeNull();
    });

    it("says nothing about adding a category when the categories could not be read", async () => {
        mockCategories.mockRejectedValue(new KeetaApiError("Access Denied", 403));

        render(<Harness />);

        await waitFor(() => expect(screen.queryByTestId("keeta-products-categories-loading")).toBeNull());
        expect(screen.queryByTestId("keeta-products-no-category")).toBeNull();
        expect(screen.queryByTestId("keeta-product-list")).toBeNull();
    });

    it("shows a load failure with a retry", async () => {
        mockProducts.mockRejectedValueOnce(new KeetaApiError("Category 1 not found", 404));
        render(<Harness />);

        const alert = await screen.findByTestId("keeta-products-error");
        expect(alert.textContent).toContain("Category 1 not found");
        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

        await screen.findByTestId("keeta-product-row-11");
    });
});

describe("KeetaProductList: order", () => {
    it("sends the category and the whole swapped id list, and shows the order that comes back", async () => {
        mockReorder.mockResolvedValue([{ ...MARGHERITA, sequence: 10 }, { ...PEPPERONI, sequence: 20 }]);
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-product-11-down"));

        await waitFor(() => expect(rowNames()[0]).toContain("Margherita"));
        expect(mockReorder).toHaveBeenCalledWith(1, [12, 11]);
    });

    it("disables up on the first row and down on the last", async () => {
        await renderList();

        expect((screen.getByTestId("keeta-product-11-up") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByTestId("keeta-product-12-down") as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows a refusal and keeps the order", async () => {
        mockReorder.mockRejectedValue(new KeetaApiError("The list is out of date; reload and try again", 409));
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-product-11-down"));

        expect((await screen.findByTestId("keeta-products-action-error")).textContent).toContain("out of date");
        expect(rowNames()[0]).toContain("Pepperoni");
    });
});

describe("KeetaProductList: editing from the list", () => {
    it("opens the product clicked and loads it", async () => {
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-product-open-12"));

        await screen.findByTestId("keeta-product-form");
        expect(mockProduct).toHaveBeenCalledWith(12);
    });

    it("drops a product from the list once it is moved to another category, and moves the counts", async () => {
        mockUpdate.mockResolvedValue(makeProduct({ categoryId: 2 }));
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-product-open-11"));
        await screen.findByTestId("keeta-product-form");

        fireEvent.mouseDown(within(screen.getByTestId("keeta-product-category")).getByRole("combobox"));
        fireEvent.click(await screen.findByRole("option", { name: "Drinks" }));
        fireEvent.click(screen.getByTestId("keeta-product-save"));

        await waitFor(() => expect(screen.queryByTestId("keeta-product-row-11")).toBeNull());
        expect(screen.getByTestId("keeta-product-row-12")).toBeTruthy();
        expect(screen.getByTestId("counts").textContent).toBe("Pizza:1Drinks:1");
    });

    it("shows the saved price on the row", async () => {
        mockUpdate.mockResolvedValue(makeProduct({ keetaPrice: 5.25, specialty: true }));
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-product-open-11"));
        await screen.findByTestId("keeta-product-form");

        fireEvent.change(screen.getByTestId("keeta-product-price"), { target: { value: "5.25" } });
        fireEvent.click(screen.getByTestId("keeta-product-save"));

        await waitFor(() => expect(screen.getByTestId("keeta-product-price-11").textContent).toBe("BD 5.250"));
    });

    it("removes a deleted product and lowers the category's count", async () => {
        mockDelete.mockResolvedValue(undefined);
        mockProduct.mockResolvedValue(makeProduct({ id: 12, displayName: "Margherita Medium" }));
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-product-open-12"));
        await screen.findByTestId("keeta-product-form");

        fireEvent.click(screen.getByTestId("keeta-product-delete"));
        fireEvent.click(await screen.findByTestId("keeta-product-delete-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("keeta-product-row-12")).toBeNull());
        expect(mockDelete).toHaveBeenCalledWith(12);
        expect(screen.getByTestId("counts").textContent).toBe("Pizza:1Drinks:0");
    });

    it("updates the row's thumbnail when a photo is uploaded from the sheet", async () => {
        mockUpload.mockResolvedValue(makePhotoResult({ productId: 12, pictureUrl: "https://img.example/margherita.jpg" }));
        mockProduct.mockResolvedValue(makeProduct({ id: 12 }));
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-product-open-12"));
        await screen.findByTestId("keeta-product-form");

        fireEvent.change(screen.getByTestId("keeta-photo-input"), { target: { files: [new File(["bytes"], "m.jpg", { type: "image/jpeg" })] } });

        await waitFor(() => expect(screen.getByTestId("keeta-product-thumb-12").getAttribute("src")).toBe("https://img.example/margherita.jpg"));
        expect(mockUpload).toHaveBeenCalledWith(12, expect.any(File));
    });

    it("shows a removed photo as a placeholder on the row", async () => {
        mockRemovePhoto.mockResolvedValue(makeProduct({ pictureRemoved: true, pictureUrl: null, pictureOverrideUrl: null }));
        mockProduct.mockResolvedValue(makeProduct({ pictureOverrideUrl: "https://img.example/pepperoni.jpg", pictureUrl: "https://img.example/pepperoni.jpg" }));
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-product-open-11"));
        await screen.findByTestId("keeta-product-form");

        fireEvent.click(screen.getByTestId("keeta-photo-remove"));

        await screen.findByTestId("keeta-product-no-thumb-11");
        expect(mockRemovePhoto).toHaveBeenCalledWith(11);
    });
});

describe("KeetaProductList: closing the sheet", () => {
    it("keeps an edit sheet on its product while it fades out, and reads no menu items for it", async () => {
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-product-open-12"));
        await screen.findByTestId("keeta-product-form");

        fireEvent.click(screen.getByTestId("keeta-product-cancel"));

        expect(screen.getByTestId("keeta-product-sheet").textContent).toContain("Edit product");
        await waitFor(() => expect(screen.queryByTestId("keeta-product-sheet")).toBeNull());
        expect(mockSources).not.toHaveBeenCalled();
    });

    it("does the same after a save", async () => {
        mockUpdate.mockResolvedValue(makeProduct({ id: 12 }));
        mockProduct.mockResolvedValue(makeProduct({ id: 12 }));
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-product-open-12"));
        await screen.findByTestId("keeta-product-form");

        fireEvent.click(screen.getByTestId("keeta-product-save"));

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.queryByTestId("keeta-product-sheet")).toBeNull());
        expect(mockSources).not.toHaveBeenCalled();
    });

    it("reads the menu items once when the sheet opens for a new product", async () => {
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-product-add"));
        await screen.findByTestId("keeta-product-form");

        expect(mockSources).toHaveBeenCalledTimes(1);
    });
});

describe("KeetaProductList: adding a product", () => {
    async function openNewProduct(): Promise<void> {
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-product-add"));
        await screen.findByTestId("keeta-product-form");
    }

    it("opens an empty sheet for a new product in the open category", async () => {
        await openNewProduct();

        expect(screen.getByTestId("keeta-product-sheet").textContent).toContain("Add product");
        expect((screen.getByTestId("keeta-product-name") as HTMLInputElement).value).toBe("");
        expect(screen.getByTestId("keeta-product-category").textContent).toContain("Pizza");
        expect(mockProduct).not.toHaveBeenCalled();
    });

    it("lists a Keeta-only product last once it is saved and counts it in its category", async () => {
        mockCreate.mockResolvedValue(makeProduct({ id: 13, code: "spu-13", categoryId: 1, menuItemId: null, source: null, displayName: "Lemonade", sequence: 30 }));
        await openNewProduct();

        fireEvent.change(screen.getByTestId("keeta-product-name"), { target: { value: "Lemonade" } });
        fireEvent.click(screen.getByTestId("keeta-product-save"));

        await screen.findByTestId("keeta-product-row-13");
        expect(rowNames()).toHaveLength(3);
        expect(rowNames()[2]).toContain("Lemonade");
        expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ menuItemId: null, categoryId: 1, name: "Lemonade" }));
        expect(screen.getByTestId("counts").textContent).toBe("Pizza:3Drinks:0");
        await waitFor(() => expect(screen.queryByTestId("keeta-product-sheet")).toBeNull());
    });

    it("counts a product made in another category there and keeps the open list as it was", async () => {
        mockCreate.mockResolvedValue(makeProduct({ id: 13, categoryId: 2, menuItemId: null, source: null, displayName: "Lemonade" }));
        await openNewProduct();

        fireEvent.change(screen.getByTestId("keeta-product-name"), { target: { value: "Lemonade" } });
        fireEvent.mouseDown(within(screen.getByTestId("keeta-product-category")).getByRole("combobox"));
        fireEvent.click(await screen.findByRole("option", { name: "Drinks" }));
        fireEvent.click(screen.getByTestId("keeta-product-save"));

        await waitFor(() => expect(screen.getByTestId("counts").textContent).toBe("Pizza:2Drinks:1"));
        expect(screen.queryByTestId("keeta-product-row-13")).toBeNull();
        expect(rowNames()).toHaveLength(2);
    });

    it("shows the server's refusal in the sheet and adds no row when the product is refused", async () => {
        mockCreate.mockRejectedValue(new KeetaApiError("Menu item 6 already has the product spu-11", 409));
        await openNewProduct();

        fireEvent.change(screen.getByTestId("keeta-product-name"), { target: { value: "Lemonade" } });
        fireEvent.click(screen.getByTestId("keeta-product-save"));

        expect((await screen.findByTestId("keeta-product-error")).textContent).toContain("Menu item 6 already has the product spu-11");
        expect(screen.getByTestId("keeta-product-sheet")).toBeTruthy();
        expect(rowNames()).toHaveLength(2);
        expect(screen.getByTestId("counts").textContent).toBe("Pizza:2Drinks:0");
    });
});
