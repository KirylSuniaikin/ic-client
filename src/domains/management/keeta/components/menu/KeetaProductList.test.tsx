import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
import type { KeetaCategoryTO, KeetaProductSummaryTO } from "../../types";
import {
    makeCategory,
    makePhotoResult,
    makeProduct,
    makeProductSummary,
    makeSources,
} from "../../keetaCatalogFixtures.testutil";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";

jest.mock("../../../../../shared/api/keeta");

installPointerEvents();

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

// The two rows as they stand on screen: 50 px tall, with the list's 8 px gap between them.
const ROW_BOXES = {
    "keeta-product-row-11": { top: 0, height: 50 },
    "keeta-product-row-12": { top: 58, height: 50 },
};
const ROW_PITCH = 58;
// Where a press lands; only how far the pointer travels from there decides the drop.
const PRESS_Y = 25;

function handleOf(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`keeta-product-${id}-handle`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`The handle of product ${id} is not a button`);
    return element;
}

/** One whole drag of a product's handle: `distance` px down, or up when negative. */
function dragHandle(id: number, distance: number): void {
    dragBy(handleOf(id), PRESS_Y, PRESS_Y + distance);
}

/** How many inline style declarations each row carries: none unless a drag left something behind. */
function rowStyleCounts(): number[] {
    return screen.getAllByTestId(/^keeta-product-row-/).map(row => row.style.length);
}

/** The handles stay locked while a reorder is open, so they open again once it has been answered. */
async function reorderAnswered(): Promise<void> {
    await waitFor(() => expect(handleOf(11).disabled).toBe(false));
}

interface HeldReorder {
    answer: (rows: KeetaProductSummaryTO[]) => void;
    refuse: (failure: unknown) => void;
}

/** Makes a reorder wait until the test answers or refuses it. */
function holdReorder(): HeldReorder {
    const held: HeldReorder = { answer: () => undefined, refuse: () => undefined };
    mockReorder.mockImplementation(() => new Promise<KeetaProductSummaryTO[]>((resolve, reject) => {
        held.answer = resolve;
        held.refuse = reject;
    }));
    return held;
}

beforeEach(() => {
    // The card folds and remembers it in localStorage, which outlives a test.
    window.localStorage.clear();
    mockCategories.mockResolvedValue([PIZZA, DRINKS]);
    mockProducts.mockResolvedValue([PEPPERONI, MARGHERITA]);
    mockGroups.mockResolvedValue([]);
    mockProduct.mockResolvedValue(makeProduct());
    mockSources.mockResolvedValue(makeSources());
    stubPointerCapture();
    mockBoxes(ROW_BOXES);
});

afterEach(() => {
    jest.restoreAllMocks();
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
    it("sends the category and the whole new id list when a product is dragged below the next one, and shows the order that comes back", async () => {
        mockReorder.mockResolvedValue([{ ...MARGHERITA, displayName: "Margherita Large", sequence: 10 }, { ...PEPPERONI, sequence: 20 }]);
        await renderList();

        dragHandle(11, ROW_PITCH);

        await waitFor(() => expect(rowNames()[0]).toContain("Margherita Medium"));
        expect(mockReorder).toHaveBeenCalledTimes(1);
        expect(mockReorder).toHaveBeenCalledWith(1, [12, 11]);
        await reorderAnswered();
        // Once the call is answered the rows are the server's, not the order that was shown meanwhile.
        expect(rowNames()[0]).toContain("Margherita Large");
        expect(rowNames()[1]).toContain("Pepperoni");
    });

    it("sends the same list when the arrow key moves a product down", async () => {
        mockReorder.mockResolvedValue([{ ...MARGHERITA, sequence: 10 }, { ...PEPPERONI, sequence: 20 }]);
        await renderList();

        fireEvent.keyDown(handleOf(11), { key: "ArrowDown" });

        await waitFor(() => expect(rowNames()[0]).toContain("Margherita"));
        expect(mockReorder).toHaveBeenCalledTimes(1);
        expect(mockReorder).toHaveBeenCalledWith(1, [12, 11]);
        await reorderAnswered();
    });

    it("gives focus back to the handle of the product an arrow key moved, so the key can be pressed again", async () => {
        mockReorder.mockResolvedValue([{ ...MARGHERITA, sequence: 10 }, { ...PEPPERONI, sequence: 20 }]);
        await renderList();
        act(() => handleOf(11).focus());

        fireEvent.keyDown(handleOf(11), { key: "ArrowDown" });
        // A browser drops focus from a button that is disabled meanwhile, or that React moved.
        act(() => handleOf(11).blur());
        await reorderAnswered();

        expect(document.activeElement).toBe(handleOf(11));
    });

    it("sends nothing when a product is dragged less than half way past the next one", async () => {
        await renderList();

        dragHandle(11, 20);

        expect(mockReorder).not.toHaveBeenCalled();
        expect(rowNames()[0]).toContain("Pepperoni");
        expect(handleOf(11).disabled).toBe(false);
    });

    it("sends nothing for an arrow key that points off either end of the list", async () => {
        await renderList();

        fireEvent.keyDown(handleOf(11), { key: "ArrowUp" });
        fireEvent.keyDown(handleOf(12), { key: "ArrowDown" });

        expect(mockReorder).not.toHaveBeenCalled();
    });

    it("locks the handle of a lone product, which has nowhere to go", async () => {
        mockProducts.mockResolvedValue([PEPPERONI]);

        await renderList();

        expect(handleOf(11).disabled).toBe(true);
    });

    it("puts the old order back and shows the refusal when the server refuses the move", async () => {
        const held = holdReorder();
        await renderList();

        dragHandle(11, ROW_PITCH);
        expect(rowNames()[0]).toContain("Margherita");
        held.refuse(new KeetaApiError("The list is out of date; reload and try again", 409));

        expect((await screen.findByTestId("keeta-products-action-error")).textContent).toContain("out of date");
        expect(rowNames()[0]).toContain("Pepperoni");
        expect(handleOf(11).disabled).toBe(false);
    });

    it("clears an earlier refusal as the next move starts", async () => {
        mockReorder
            .mockRejectedValueOnce(new KeetaApiError("The list is out of date; reload and try again", 409))
            .mockResolvedValue([{ ...MARGHERITA, sequence: 10 }, { ...PEPPERONI, sequence: 20 }]);
        await renderList();
        dragHandle(11, ROW_PITCH);
        await screen.findByTestId("keeta-products-action-error");

        dragHandle(11, ROW_PITCH);

        expect(screen.queryByTestId("keeta-products-action-error")).toBeNull();
        await reorderAnswered();
        expect(mockReorder).toHaveBeenCalledTimes(2);
    });

    it("locks every handle until the reorder is answered, so a second move cannot race the first", async () => {
        const held = holdReorder();
        await renderList();

        dragHandle(11, ROW_PITCH);

        expect(handleOf(11).disabled).toBe(true);
        expect(handleOf(12).disabled).toBe(true);
        expect(rowNames()[0]).toContain("Margherita");
        // A key that still reaches a locked handle moves nothing.
        fireEvent.keyDown(handleOf(11), { key: "ArrowUp" });
        held.answer([{ ...MARGHERITA, sequence: 10 }, { ...PEPPERONI, sequence: 20 }]);
        await reorderAnswered();
        expect(rowNames()[0]).toContain("Margherita");
        expect(handleOf(12).disabled).toBe(false);
        expect(mockReorder).toHaveBeenCalledTimes(1);
    });

    it("has no up or down arrows any more", async () => {
        await renderList();

        for (const id of [11, 12]) {
            expect(screen.queryByTestId(`keeta-product-${id}-up`)).toBeNull();
            expect(screen.queryByTestId(`keeta-product-${id}-down`)).toBeNull();
        }
        expect(screen.queryByRole("button", { name: "Move Pepperoni Medium up" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Move Pepperoni Medium down" })).toBeNull();
    });

    it("names each handle after its product", async () => {
        await renderList();

        expect(screen.getByRole("button", { name: "Move Pepperoni Medium: drag, or use the arrow keys" })).toBe(handleOf(11));
        expect(screen.getByRole("button", { name: "Move Margherita Medium: drag, or use the arrow keys" })).toBe(handleOf(12));
    });

    it("opens nothing when a handle is dragged", async () => {
        mockReorder.mockResolvedValue([{ ...MARGHERITA, sequence: 10 }, { ...PEPPERONI, sequence: 20 }]);
        await renderList();

        dragHandle(12, -ROW_PITCH);
        // The click a browser sends once the pointer is released over the handle.
        fireEvent.click(handleOf(12));
        await reorderAnswered();

        expect(mockProduct).not.toHaveBeenCalled();
        expect(screen.queryByTestId("keeta-product-form")).toBeNull();
    });

    it("sends the ids of the products it did not touch too when one is dragged several places down", async () => {
        const VEGGIE = makeProductSummary({ id: 13, code: "spu-13", displayName: "Veggie Medium", displayNameAr: null, sequence: 30 });
        mockProducts.mockResolvedValue([PEPPERONI, MARGHERITA, VEGGIE]);
        mockBoxes({ ...ROW_BOXES, "keeta-product-row-13": { top: 2 * ROW_PITCH, height: 50 } });
        mockReorder.mockResolvedValue([{ ...MARGHERITA, sequence: 10 }, { ...VEGGIE, sequence: 20 }, { ...PEPPERONI, sequence: 30 }]);
        await renderList();

        dragHandle(11, 2 * ROW_PITCH);

        expect(mockReorder).toHaveBeenCalledTimes(1);
        expect(mockReorder).toHaveBeenCalledWith(1, [12, 13, 11]);
        await waitFor(() => expect(rowNames()[2]).toContain("Pepperoni"));
        await reorderAnswered();
    });

    it("keeps the photo first in a row and the handle last, where the arrows were", async () => {
        await renderList();

        const photos = [
            { id: 11, photoTestId: "keeta-product-thumb-11" },
            { id: 12, photoTestId: "keeta-product-no-thumb-12" },
        ];
        for (const { id, photoTestId } of photos) {
            const open = screen.getByTestId(`keeta-product-open-${id}`);
            expect(Array.from(screen.getByTestId(`keeta-product-row-${id}`).children)).toEqual([open, handleOf(id)]);
            expect(open.firstElementChild).toBe(screen.getByTestId(photoTestId));
        }
    });

    it("starts the content of a row at the left edge, because a button centres what it holds unless told not to", async () => {
        await renderList();

        expect(window.getComputedStyle(screen.getByTestId("keeta-product-open-11")).justifyContent).toBe("flex-start");
        expect(window.getComputedStyle(screen.getByTestId("keeta-product-open-12")).justifyContent).toBe("flex-start");
    });

    it("names the handle after the product's code when the product has no name", async () => {
        mockProducts.mockResolvedValue([PEPPERONI, makeProductSummary({ id: 12, code: "spu-12", displayName: null, displayNameAr: null, sequence: 20 })]);

        await renderList();

        expect(handleOf(12).getAttribute("aria-label")).toBe("Move spu-12: drag, or use the arrow keys");
    });

    it("shows the generic failure wording when the move fails with no message of its own", async () => {
        const held = holdReorder();
        await renderList();

        dragHandle(11, ROW_PITCH);
        held.refuse(new Error(""));

        expect((await screen.findByTestId("keeta-products-action-error")).textContent).toContain("Request failed");
        expect(rowNames()[0]).toContain("Pepperoni");
    });

    it("leaves no drag styling on the rows while a move is open, nor after it was refused", async () => {
        const held = holdReorder();
        await renderList();

        dragHandle(11, ROW_PITCH);
        expect(rowNames()[0]).toContain("Margherita");
        expect(rowStyleCounts()).toEqual([0, 0]);
        held.refuse(new KeetaApiError("The list is out of date; reload and try again", 409));
        await screen.findByTestId("keeta-products-action-error");

        expect(rowNames()[0]).toContain("Pepperoni");
        expect(rowStyleCounts()).toEqual([0, 0]);
    });

    it("drags the rows of a list that took the place of the categories-loading state", async () => {
        let finish: (rows: KeetaCategoryTO[]) => void = () => undefined;
        mockCategories.mockImplementation(() => new Promise<KeetaCategoryTO[]>(resolve => {
            finish = resolve;
        }));
        mockReorder.mockResolvedValue([{ ...MARGHERITA, sequence: 10 }, { ...PEPPERONI, sequence: 20 }]);
        render(<Harness />);
        expect(screen.getByTestId("keeta-products-categories-loading")).toBeTruthy();

        finish([PIZZA, DRINKS]);
        await screen.findByTestId("keeta-product-row-11");
        dragHandle(11, ROW_PITCH);

        expect(mockReorder).toHaveBeenCalledWith(1, [12, 11]);
        await reorderAnswered();
    });
});

describe("KeetaProductList: another category opened during a drag", () => {
    const COLA = makeProductSummary({ id: 21, code: "spu-21", categoryId: 2, displayName: "Cola", sequence: 10 });
    const WATER = makeProductSummary({ id: 22, code: "spu-22", categoryId: 2, displayName: "Water", sequence: 20 });

    /** A button that opens Drinks from outside the list, as a second finger or a late answer could. */
    function SwitchHarness(): React.JSX.Element {
        const catalog = useKeetaCatalog();
        return (
            <>
                <button type="button" data-testid="open-drinks" onClick={() => catalog.selectCategory(2)} />
                <KeetaProductList catalog={catalog} />
            </>
        );
    }

    it("cancels the drag and sends nothing, and the rows of the new category can be dragged at once", async () => {
        mockProducts.mockImplementation(async categoryId => (categoryId === 2 ? [COLA, WATER] : [PEPPERONI, MARGHERITA]));
        mockBoxes({ ...ROW_BOXES, "keeta-product-row-21": { top: 0, height: 50 }, "keeta-product-row-22": { top: ROW_PITCH, height: 50 } });
        mockReorder.mockResolvedValue([{ ...WATER, sequence: 10 }, { ...COLA, sequence: 20 }]);
        render(<SwitchHarness />);
        await screen.findByTestId("keeta-product-row-11");
        fireEvent.pointerDown(handleOf(11), { pointerId: 1, pointerType: "mouse", button: 0, clientX: 20, clientY: PRESS_Y });
        fireEvent.pointerMove(handleOf(11), { pointerId: 1, pointerType: "mouse", clientX: 20, clientY: PRESS_Y + ROW_PITCH });
        expect(screen.getByTestId("keeta-product-row-11").style.transform).toBe(`translateY(${ROW_PITCH}px)`);

        fireEvent.click(screen.getByTestId("open-drinks"));
        await screen.findByTestId("keeta-product-row-21");

        expect(mockReorder).not.toHaveBeenCalled();
        // A drag that was still registered would refuse this one.
        dragHandle(21, ROW_PITCH);
        expect(mockReorder).toHaveBeenCalledTimes(1);
        expect(mockReorder).toHaveBeenCalledWith(2, [22, 21]);
        await waitFor(() => expect(handleOf(21).disabled).toBe(false));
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
