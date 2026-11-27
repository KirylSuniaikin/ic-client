import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { ProductList } from "./ProductList";
import { useKeetaGroupList } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { MenuNoticeProvider } from "../../../menu-editor/context/MenuNoticeContext";
import { fetchKeetaCategories, fetchKeetaGroups, fetchKeetaProduct, fetchKeetaProducts } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaProductSummaryTO } from "../../types";
import { makeGroup, makeKeetaCategory, makeProduct, makeProductSummary } from "../../keetaCatalogFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockProducts = jest.mocked(fetchKeetaProducts);
const mockCategories = jest.mocked(fetchKeetaCategories);
const mockGroups = jest.mocked(fetchKeetaGroups);
const mockProduct = jest.mocked(fetchKeetaProduct);

const PIZZA = makeKeetaCategory({ id: 1, code: "cat-1", displayName: "Pizza", sequence: 20 });
const DRINKS = makeKeetaCategory({ id: 2, code: "cat-2", displayName: "Drinks", sequence: 10 });
const MARGHERITA_M = makeProductSummary({ id: 12, code: "spu-12", categoryId: 1, displayName: "Margherita Medium", displayNameAr: "مارغريتا وسط" });
const PEPPERONI_M = makeProductSummary({ id: 11, code: "spu-11", categoryId: 1, displayName: "Pepperoni Medium" });
const COLA = makeProductSummary({ id: 30, code: "spu-30", categoryId: 2, displayName: "Cola", displayNameAr: null });
const LOOSE = makeProductSummary({ id: 70, code: "spu-70", categoryId: null, displayName: null, displayNameAr: null });

function Harness(): React.JSX.Element {
    const products = useKeetaProductList();
    const groups = useKeetaGroupList();
    return (
        <MenuNoticeProvider>
            <ProductList products={products} groups={groups} />
        </MenuNoticeProvider>
    );
}

function rowIds(within_: HTMLElement): string[] {
    return within(within_).getAllByTestId(/^keeta-product-row-\d+$/).map(row => row.getAttribute("data-testid") ?? "");
}

beforeEach(() => {
    mockProducts.mockResolvedValue([MARGHERITA_M, PEPPERONI_M, COLA, LOOSE]);
    mockCategories.mockResolvedValue([PIZZA, DRINKS]);
    mockGroups.mockResolvedValue([makeGroup({ id: 41 })]);
    mockProduct.mockResolvedValue(makeProduct({ ...MARGHERITA_M, groups: [] }));
});

describe("ProductList: the list", () => {
    it("reads every product, the categories and the groups once, and lists the products under their categories", async () => {
        render(
            <React.StrictMode>
                <Harness />
            </React.StrictMode>
        );

        await screen.findByTestId("keeta-product-row-12");
        expect(mockProducts).toHaveBeenCalledTimes(1);
        expect(mockCategories).toHaveBeenCalledTimes(1);
        expect(mockGroups).toHaveBeenCalledTimes(1);
        const sections = screen.getAllByTestId(/^keeta-products-category-/).map(section => section.getAttribute("data-testid"));
        expect(sections).toEqual(["keeta-products-category-2", "keeta-products-category-1", "keeta-products-category-none"]);
        expect(screen.getByTestId("keeta-products-category-2").textContent).toContain("Drinks");
        expect(screen.getByTestId("keeta-products-category-none").textContent).toContain("No category");
        expect(rowIds(screen.getByTestId("keeta-products-category-1"))).toEqual(["keeta-product-row-12", "keeta-product-row-11"]);
        expect(screen.getByTestId("keeta-products-hint").textContent).toBe(
            "Pick a Keeta product to choose which groups it offers, and in which order."
        );
    });

    it("shows a product's names and its code", async () => {
        render(<Harness />);

        expect((await screen.findByTestId("keeta-product-name-12")).textContent).toBe("Margherita Medium");
        expect(within(screen.getByTestId("keeta-product-row-12")).getByText("مارغريتا وسط").getAttribute("dir")).toBe("rtl");
        expect(screen.getByTestId("keeta-product-code-12").textContent).toBe("spu-12");
        expect(screen.getByTestId("keeta-product-name-70").textContent).toBe("spu-70");
    });

    it("wraps a long Arabic and English name inside its row instead of overflowing it", async () => {
        const longEn = "Margherita with extra buffalo mozzarella and basil ".repeat(4).trim();
        const longAr = "مارغريتا مع جبنة موزاريلا إضافية وريحان طازج من الحديقة ".repeat(4).trim();
        mockProducts.mockResolvedValue([{ ...MARGHERITA_M, displayName: longEn, displayNameAr: longAr }]);
        render(<Harness />);

        const name = await screen.findByTestId("keeta-product-name-12");
        const nameAr = within(screen.getByTestId("keeta-product-row-12")).getByText(longAr);
        expect(window.getComputedStyle(name).wordBreak).toBe("break-word");
        expect(window.getComputedStyle(nameAr).wordBreak).toBe("break-word");
        expect(window.getComputedStyle(screen.getByTestId("keeta-product-open-12")).minWidth).toBe("0");
        // eslint-disable-next-line testing-library/no-node-access -- the names' flex wrapper carries the min-width and has no test id of its own
        const nameBox = name.parentElement;
        if (nameBox === null) throw new Error("the name has no parent");
        expect(window.getComputedStyle(nameBox).minWidth).toBe("0");
    });

    it("shows the loader while the first read runs", async () => {
        let answer: (rows: KeetaProductSummaryTO[]) => void = () => undefined;
        mockProducts.mockImplementation(() => new Promise(resolve => {
            answer = resolve;
        }));
        render(<Harness />);

        expect(screen.getByTestId("keeta-products-loading")).toBeTruthy();
        await act(async () => answer([COLA]));

        expect(screen.queryByTestId("keeta-products-loading")).toBeNull();
        expect(screen.getByTestId("keeta-product-row-30")).toBeTruthy();
    });

    it("says so when there is no product yet", async () => {
        mockProducts.mockResolvedValue([]);
        render(<Harness />);

        expect((await screen.findByTestId("keeta-products-empty")).textContent).toBe("No Keeta product yet.");
    });

    it("shows a load failure with a retry that reads the products and categories again", async () => {
        mockCategories.mockRejectedValueOnce(new KeetaApiError("Access Denied", 403));
        render(<Harness />);

        const alert = await screen.findByTestId("keeta-products-error");
        expect(alert.textContent).toContain("Could not load the Keeta products: Access Denied");
        fireEvent.click(within(alert).getByTestId("keeta-products-retry"));

        await screen.findByTestId("keeta-product-row-12");
        expect(mockProducts).toHaveBeenCalledTimes(2);
        expect(mockCategories).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId("keeta-products-error")).toBeNull();
    });

    it("opens the product's sheet on a row tap, which reads that product", async () => {
        render(<Harness />);

        fireEvent.click(await screen.findByTestId("keeta-product-open-12"));

        await screen.findByTestId("keeta-product-groups");
        expect(mockProduct).toHaveBeenCalledWith(12);
        const sheet = screen.getByTestId("keeta-product-links-sheet");
        expect(sheet.textContent).toContain("Choice groups offered");
        expect(sheet.textContent).toContain("Margherita Medium");
    });
});
