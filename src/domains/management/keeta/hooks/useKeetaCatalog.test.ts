import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaCatalog } from "./useKeetaCatalog";
import {
    copyKeetaWebPrices,
    createKeetaCategory,
    createKeetaProduct,
    deleteKeetaCategory,
    deleteKeetaProduct,
    deleteKeetaProductPhoto,
    fetchKeetaCategories,
    fetchKeetaGroups,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaSources,
    reorderKeetaCategories,
    reorderKeetaProducts,
    replaceKeetaProductGroups,
    seedKeetaMenu,
    updateKeetaCategory,
    updateKeetaProduct,
    uploadKeetaProductPhoto,
} from "../../../../shared/api/keeta";
import { KeetaApiError } from "../types";
import type { CategoryRequest, KeetaCategoryTO, KeetaProductSummaryTO, ProductUpdateRequest } from "../types";
import {
    makeCategory,
    makeGroup,
    makePhotoResult,
    makePriceCopyResult,
    makeProduct,
    makeProductSummary,
    makeSeedResult,
    makeSources,
} from "../keetaCatalogFixtures.testutil";

jest.mock("../../../../shared/api/keeta");

const mockCategories = jest.mocked(fetchKeetaCategories);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockGroups = jest.mocked(fetchKeetaGroups);
const mockSources = jest.mocked(fetchKeetaSources);
const mockProduct = jest.mocked(fetchKeetaProduct);
const mockCreateCategory = jest.mocked(createKeetaCategory);
const mockUpdateCategory = jest.mocked(updateKeetaCategory);
const mockReorderCategories = jest.mocked(reorderKeetaCategories);
const mockDeleteCategory = jest.mocked(deleteKeetaCategory);
const mockCreateProduct = jest.mocked(createKeetaProduct);
const mockUpdateProduct = jest.mocked(updateKeetaProduct);
const mockReorderProducts = jest.mocked(reorderKeetaProducts);
const mockDeleteProduct = jest.mocked(deleteKeetaProduct);
const mockReplaceGroups = jest.mocked(replaceKeetaProductGroups);
const mockUpload = jest.mocked(uploadKeetaProductPhoto);
const mockRemovePhoto = jest.mocked(deleteKeetaProductPhoto);
const mockSeed = jest.mocked(seedKeetaMenu);
const mockCopyPrices = jest.mocked(copyKeetaWebPrices);

const PIZZA = makeCategory({ id: 1, productCount: 2 });
const DRINKS = makeCategory({ id: 2, code: "cat-2", name: "Drinks", displayName: "Drinks", productCount: 0, sequence: 20 });
const PEPPERONI = makeProductSummary({ id: 11 });
const MARGHERITA = makeProductSummary({ id: 12, code: "spu-12", displayName: "Margherita Medium", sequence: 20 });
const LEMONADE = makeProductSummary({ id: 13, code: "spu-13", categoryId: 2, displayName: "Lemonade", menuItemId: null });
const EXTRAS = makeGroup({ id: 21 });

const NEW_CATEGORY: CategoryRequest = { name: "Desserts", nameAr: null, availableTime: null };
const PRODUCT_REQUEST: ProductUpdateRequest = {
    categoryId: 1,
    name: null,
    nameAr: null,
    description: null,
    descriptionAr: null,
    keetaPrice: 4.5,
    isSpecialty: null,
    availableTime: null,
    allergens: [],
    enabled: true,
};

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

/** The products each category lists: the first two for Pizza, the lemonade for Drinks, none for any other. */
function productsOf(categoryId?: number): Promise<KeetaProductSummaryTO[]> {
    if (categoryId === 1) return Promise.resolve([PEPPERONI, MARGHERITA]);
    if (categoryId === 2) return Promise.resolve([LEMONADE]);
    return Promise.resolve([]);
}

async function renderLoaded() {
    const view = renderHook(() => useKeetaCatalog());
    await waitFor(() => expect(view.result.current.products).toEqual([PEPPERONI, MARGHERITA]));
    return view;
}

beforeEach(() => {
    mockCategories.mockResolvedValue([PIZZA, DRINKS]);
    mockGroups.mockResolvedValue([EXTRAS]);
    mockProducts.mockImplementation(productsOf);
});

describe("useKeetaCatalog: loading", () => {
    it("loads the categories and the groups, opens the first category and lists its products", async () => {
        const { result } = await renderLoaded();

        expect(result.current.categories).toEqual([PIZZA, DRINKS]);
        expect(result.current.groups).toEqual([EXTRAS]);
        expect(result.current.selectedCategory).toEqual(PIZZA);
        expect(result.current.categoriesLoading).toBe(false);
        expect(mockProducts).toHaveBeenCalledWith(1);
    });

    it("lists the products of the category picked", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.selectCategory(2));

        await waitFor(() => expect(result.current.products).toEqual([LEMONADE]));
        expect(result.current.selectedCategory?.id).toBe(2);
    });

    it("ignores a slow answer for a category the owner has already left", async () => {
        const slow = deferred<KeetaProductSummaryTO[]>();
        mockProducts.mockImplementation(categoryId => (categoryId === 1 ? slow.promise : productsOf(categoryId)));
        const { result } = renderHook(() => useKeetaCatalog());
        await waitFor(() => expect(result.current.selectedCategory?.id).toBe(1));
        act(() => result.current.selectCategory(2));
        await waitFor(() => expect(result.current.products).toEqual([LEMONADE]));

        await act(async () => slow.resolve([PEPPERONI]));

        expect(result.current.products).toEqual([LEMONADE]);
        expect(result.current.productsLoading).toBe(false);
    });

    it("keeps the server's refusal as the categories error, then recovers on a reload", async () => {
        mockCategories.mockRejectedValueOnce(new KeetaApiError("Access Denied", 403));
        const { result } = renderHook(() => useKeetaCatalog());
        await waitFor(() => expect(result.current.categoriesError).toBe("Access Denied"));
        expect(result.current.categoriesLoading).toBe(false);
        expect(result.current.categories).toEqual([]);

        await act(async () => result.current.reloadCategories());

        expect(result.current.categoriesError).toBeNull();
        expect(result.current.categories).toEqual([PIZZA, DRINKS]);
    });

    it("keeps a products load failure apart from the categories and retries it for the open category", async () => {
        mockProducts.mockRejectedValueOnce(new KeetaApiError("Category 1 not found", 404));
        const { result } = renderHook(() => useKeetaCatalog());
        await waitFor(() => expect(result.current.productsError).toBe("Category 1 not found"));
        expect(result.current.categoriesError).toBeNull();

        await act(async () => result.current.reloadProducts());

        expect(result.current.productsError).toBeNull();
        expect(result.current.products).toEqual([PEPPERONI, MARGHERITA]);
    });

    it("keeps a groups load failure as its own error", async () => {
        mockGroups.mockRejectedValueOnce(new KeetaApiError("Groups unavailable", 500));

        const { result } = renderHook(() => useKeetaCatalog());

        await waitFor(() => expect(result.current.groupsError).toBe("Groups unavailable"));
        expect(result.current.categoriesError).toBeNull();
    });

    it("words a failure that carries no message as a failed request", async () => {
        mockGroups.mockRejectedValueOnce(new Error(""));

        const { result } = renderHook(() => useKeetaCatalog());

        await waitFor(() => expect(result.current.groupsError).toBe("Request failed"));
    });

    it("has no sources until they are loaded, then holds them", async () => {
        mockSources.mockResolvedValue(makeSources());
        const { result } = await renderLoaded();
        expect(result.current.sources).toBeNull();

        await act(async () => result.current.loadSources());

        expect(result.current.sources).toEqual(makeSources());
        expect(result.current.sourcesError).toBeNull();
    });

    it("keeps a sources load failure as its own error", async () => {
        mockSources.mockRejectedValue(new KeetaApiError("Sources unavailable", 500));
        const { result } = await renderLoaded();

        await act(async () => result.current.loadSources());

        expect(result.current.sourcesError).toBe("Sources unavailable");
        expect(result.current.sources).toBeNull();
    });

    it("lists nothing and calls nothing for products while there is no category", async () => {
        mockCategories.mockResolvedValue([]);

        const { result } = renderHook(() => useKeetaCatalog());

        await waitFor(() => expect(result.current.categoriesLoading).toBe(false));
        expect(result.current.selectedCategory).toBeNull();
        expect(result.current.products).toEqual([]);
        expect(mockProducts).not.toHaveBeenCalled();
    });
});

describe("useKeetaCatalog: categories", () => {
    it("adds a new category last, opens it and returns what the server stored", async () => {
        const created = makeCategory({ id: 3, code: "cat-3", name: "Desserts", displayName: "Desserts", productCount: 0, sequence: 30 });
        mockCreateCategory.mockResolvedValue(created);
        const { result } = await renderLoaded();
        let returned: KeetaCategoryTO | undefined;

        await act(async () => {
            returned = await result.current.createCategory(NEW_CATEGORY);
        });

        expect(returned).toEqual(created);
        expect(mockCreateCategory).toHaveBeenCalledWith(NEW_CATEGORY);
        expect(result.current.categories.map(category => category.id)).toEqual([1, 2, 3]);
        expect(result.current.selectedCategory?.id).toBe(3);
        await waitFor(() => expect(result.current.products).toEqual([]));
        expect(mockProducts).toHaveBeenLastCalledWith(3);
    });

    it("rejects with the server's refusal and leaves the list as it was when a category is refused", async () => {
        mockCreateCategory.mockRejectedValue(new KeetaApiError("A category named 'Pizza' already exists", 409));
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(result.current.createCategory(NEW_CATEGORY)).rejects.toMatchObject({
                message: "A category named 'Pizza' already exists",
                status: 409,
            });
        });

        expect(result.current.categories).toEqual([PIZZA, DRINKS]);
        expect(result.current.selectedCategory?.id).toBe(1);
    });

    it("replaces a renamed category in place", async () => {
        mockUpdateCategory.mockResolvedValue({ ...DRINKS, name: "Beverages", displayName: "Beverages" });
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.updateCategory(2, { name: "Beverages", nameAr: null, availableTime: null });
        });

        expect(mockUpdateCategory).toHaveBeenCalledWith(2, { name: "Beverages", nameAr: null, availableTime: null });
        expect(result.current.categories.map(category => category.displayName)).toEqual(["Pizza", "Beverages"]);
    });

    it("shows the order the server answers a reorder with", async () => {
        mockReorderCategories.mockResolvedValue([{ ...DRINKS, sequence: 10 }, { ...PIZZA, sequence: 20 }]);
        const { result } = await renderLoaded();

        await act(async () => result.current.reorderCategories([2, 1]));

        expect(mockReorderCategories).toHaveBeenCalledWith([2, 1]);
        expect(result.current.categories.map(category => category.id)).toEqual([2, 1]);
    });

    it("removes a deleted category, and the open one falls back to the first that is left", async () => {
        mockDeleteCategory.mockResolvedValue(undefined);
        const { result } = await renderLoaded();
        act(() => result.current.selectCategory(2));
        await waitFor(() => expect(result.current.products).toEqual([LEMONADE]));

        await act(async () => result.current.deleteCategory(2));

        expect(result.current.categories).toEqual([PIZZA]);
        expect(result.current.selectedCategory?.id).toBe(1);
        await waitFor(() => expect(result.current.products).toEqual([PEPPERONI, MARGHERITA]));
    });

    it("keeps the category when the delete is refused", async () => {
        mockDeleteCategory.mockRejectedValue(new KeetaApiError("Category 'Pizza' still holds 2 products; move or delete them first", 409));
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(result.current.deleteCategory(1)).rejects.toMatchObject({ status: 409 });
        });

        expect(result.current.categories).toEqual([PIZZA, DRINKS]);
    });
});

describe("useKeetaCatalog: products", () => {
    it("lists a product created in the open category last and counts it", async () => {
        const created = makeProduct({ id: 14, categoryId: 1, displayName: "Fries" });
        mockCreateProduct.mockResolvedValue(created);
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.createProduct({ ...PRODUCT_REQUEST, menuItemId: null, name: "Fries" });
        });

        expect(result.current.products.map(product => product.id)).toEqual([11, 12, 14]);
        expect(result.current.categories.find(category => category.id === 1)?.productCount).toBe(3);
    });

    it("counts a product created in another category without listing it in the open one", async () => {
        mockCreateProduct.mockResolvedValue(makeProduct({ id: 14, categoryId: 2 }));
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.createProduct({ ...PRODUCT_REQUEST, categoryId: 2, menuItemId: null, name: "Juice" });
        });

        expect(result.current.products.map(product => product.id)).toEqual([11, 12]);
        expect(result.current.categories.find(category => category.id === 2)?.productCount).toBe(1);
        expect(result.current.categories.find(category => category.id === 1)?.productCount).toBe(2);
    });

    it("shows a saved product's new values on its row", async () => {
        mockUpdateProduct.mockResolvedValue(makeProduct({ id: 12, displayName: "Margherita Large", keetaPrice: 6 }));
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.updateProduct(12, PRODUCT_REQUEST);
        });

        expect(mockUpdateProduct).toHaveBeenCalledWith(12, PRODUCT_REQUEST);
        expect(result.current.products.map(product => product.displayName)).toEqual(["Pepperoni Medium", "Margherita Large"]);
        expect(result.current.products[1].keetaPrice).toBe(6);
    });

    it("drops a product moved to another category from the open list and moves the counts", async () => {
        mockUpdateProduct.mockResolvedValue(makeProduct({ id: 11, categoryId: 2 }));
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.updateProduct(11, { ...PRODUCT_REQUEST, categoryId: 2 });
        });

        expect(result.current.products.map(product => product.id)).toEqual([12]);
        expect(result.current.categories.map(category => category.productCount)).toEqual([1, 1]);
    });

    it("leaves the list alone when a save is refused", async () => {
        mockUpdateProduct.mockRejectedValue(new KeetaApiError("Keeta price may have at most 3 decimals", 422));
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(result.current.updateProduct(11, PRODUCT_REQUEST)).rejects.toMatchObject({
                message: "Keeta price may have at most 3 decimals",
                status: 422,
            });
        });

        expect(result.current.products).toEqual([PEPPERONI, MARGHERITA]);
        expect(result.current.categories).toEqual([PIZZA, DRINKS]);
    });

    it("removes a deleted product and lowers its category's count", async () => {
        mockDeleteProduct.mockResolvedValue(undefined);
        const { result } = await renderLoaded();

        await act(async () => result.current.deleteProduct(12));

        expect(result.current.products.map(product => product.id)).toEqual([11]);
        expect(result.current.categories.find(category => category.id === 1)?.productCount).toBe(1);
    });

    it("sends the open category with the whole id list and shows the order that comes back", async () => {
        mockReorderProducts.mockResolvedValue([{ ...MARGHERITA, sequence: 10 }, { ...PEPPERONI, sequence: 20 }]);
        const { result } = await renderLoaded();

        await act(async () => result.current.reorderProducts([12, 11]));

        expect(mockReorderProducts).toHaveBeenCalledWith(1, [12, 11]);
        expect(result.current.products.map(product => product.id)).toEqual([12, 11]);
    });

    it("sends nothing for a reorder while there is no open category", async () => {
        mockCategories.mockResolvedValue([]);
        const { result } = renderHook(() => useKeetaCatalog());
        await waitFor(() => expect(result.current.categoriesLoading).toBe(false));

        await act(async () => result.current.reorderProducts([1, 2]));

        expect(mockReorderProducts).not.toHaveBeenCalled();
    });

    it("reads one product and replaces its groups straight through to the API", async () => {
        mockProduct.mockResolvedValue(makeProduct({ id: 11 }));
        mockReplaceGroups.mockResolvedValue(makeProduct({ id: 11 }));
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.loadProduct(11);
            await result.current.replaceProductGroups(11, [21]);
        });

        expect(mockProduct).toHaveBeenCalledWith(11);
        expect(mockReplaceGroups).toHaveBeenCalledWith(11, [21]);
    });
});

describe("useKeetaCatalog: photos", () => {
    it.each(["UPLOADED", "UNCHANGED"] as const)("shows the address a %s answer carries on the product's row", async outcome => {
        const answer = makePhotoResult({ outcome, productId: 12, pictureUrl: "https://img.example/m.jpg" });
        mockUpload.mockResolvedValue(answer);
        const { result } = await renderLoaded();
        const file = new File(["bytes"], "m.jpg", { type: "image/jpeg" });
        let returned: unknown;

        await act(async () => {
            returned = await result.current.uploadPhoto(12, file);
        });

        expect(mockUpload).toHaveBeenCalledWith(12, file);
        expect(returned).toEqual(answer);
        expect(result.current.products.find(product => product.id === 12)?.pictureUrl).toBe("https://img.example/m.jpg");
        expect(result.current.products.find(product => product.id === 11)?.pictureUrl).toBeNull();
    });

    it.each(["DISABLED", "NO_SHOP", "KEETA_REJECTED"] as const)("leaves the row alone on a %s answer and still returns it", async outcome => {
        const answer = makePhotoResult({ outcome, productId: 12, pictureUrl: null, keetaCode: 107000711, keetaMessage: "no" });
        mockUpload.mockResolvedValue(answer);
        const { result } = await renderLoaded();
        let returned: unknown;

        await act(async () => {
            returned = await result.current.uploadPhoto(12, new File(["bytes"], "m.jpg"));
        });

        expect(returned).toEqual(answer);
        expect(result.current.products).toEqual([PEPPERONI, MARGHERITA]);
    });

    it("rejects with the server's message for a photo refused before any upload", async () => {
        mockUpload.mockRejectedValue(new KeetaApiError("The photo is 300×200; Keeta needs at least 600×450", 422));
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(result.current.uploadPhoto(12, new File(["bytes"], "m.jpg"))).rejects.toMatchObject({ status: 422 });
        });

        expect(result.current.products).toEqual([PEPPERONI, MARGHERITA]);
    });

    it("shows a removed photo as none on the row and returns the product", async () => {
        const withPhoto = makeProductSummary({ id: 11, pictureUrl: "https://img.example/p.jpg" });
        mockProducts.mockResolvedValue([withPhoto, MARGHERITA]);
        const removed = makeProduct({ id: 11, pictureUrl: null, pictureOverrideUrl: null, pictureRemoved: true });
        mockRemovePhoto.mockResolvedValue(removed);
        const { result } = renderHook(() => useKeetaCatalog());
        await waitFor(() => expect(result.current.products[0]?.pictureUrl).toBe("https://img.example/p.jpg"));
        let returned: unknown;

        await act(async () => {
            returned = await result.current.removePhoto(11);
        });

        expect(returned).toEqual(removed);
        expect(mockRemovePhoto).toHaveBeenCalledWith(11);
        expect(result.current.products[0].pictureUrl).toBeNull();
    });
});

describe("useKeetaCatalog: importing our menu", () => {
    it("copies our menu, then fills the empty prices, and shows the categories and groups it made", async () => {
        const seed = makeSeedResult();
        const prices = makePriceCopyResult();
        mockSeed.mockResolvedValue(seed);
        mockCopyPrices.mockResolvedValue(prices);
        mockCategories.mockResolvedValueOnce([]).mockResolvedValue([PIZZA, DRINKS]);
        mockGroups.mockResolvedValueOnce([]).mockResolvedValue([EXTRAS]);
        const { result } = renderHook(() => useKeetaCatalog());
        await waitFor(() => expect(result.current.categoriesLoading).toBe(false));
        expect(result.current.categories).toEqual([]);
        let returned: unknown;

        await act(async () => {
            returned = await result.current.importMenu();
        });

        expect(returned).toEqual({ seed, prices });
        expect(mockSeed.mock.invocationCallOrder[0]).toBeLessThan(mockCopyPrices.mock.invocationCallOrder[0]);
        expect(result.current.categories).toEqual([PIZZA, DRINKS]);
        expect(result.current.groups).toEqual([EXTRAS]);
    });

    it("rejects with the refusal and copies no prices when the import itself is refused", async () => {
        mockSeed.mockRejectedValue(new KeetaApiError("Another Keeta menu operation is running", 409));
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(result.current.importMenu()).rejects.toMatchObject({ status: 409 });
        });

        expect(mockCopyPrices).not.toHaveBeenCalled();
    });

    it("still shows what the import added when copying the prices fails afterwards", async () => {
        mockSeed.mockResolvedValue(makeSeedResult());
        mockCopyPrices.mockRejectedValue(new KeetaApiError("Request failed (HTTP 500)", 500));
        mockCategories.mockResolvedValueOnce([]).mockResolvedValue([PIZZA, DRINKS]);
        const { result } = renderHook(() => useKeetaCatalog());
        await waitFor(() => expect(result.current.categoriesLoading).toBe(false));

        await act(async () => {
            await expect(result.current.importMenu()).rejects.toMatchObject({ status: 500 });
        });

        expect(result.current.categories).toEqual([PIZZA, DRINKS]);
    });
});
