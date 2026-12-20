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
    window.localStorage.clear();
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
        expect(shownSections()).toEqual(["keeta-products-category-2", "keeta-products-category-1", "keeta-products-category-none"]);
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

    it("opens the product sheet from a row inside an open category", async () => {
        render(<Harness />);

        fireEvent.click(await screen.findByTestId("keeta-products-category-1-toggle"));
        expect(isOpen("1")).toBe(true);
        fireEvent.click(screen.getByTestId("keeta-product-open-12"));

        await screen.findByTestId("keeta-product-groups");
        expect(mockProduct).toHaveBeenCalledWith(12);
        const sheet = screen.getByTestId("keeta-product-links-sheet");
        expect(sheet.textContent).toContain("Choice groups offered");
        expect(sheet.textContent).toContain("Margherita Medium");
    });
});

const MEMORY = "keetaAdmin.modifiers.products.cat.";

function isOpen(sectionKey: string): boolean {
    return !screen.getByTestId(`keeta-products-category-${sectionKey}-body`).hidden;
}

function search(text: string): void {
    fireEvent.change(screen.getByTestId("keeta-products-search"), { target: { value: text } });
}

function shownSections(): string[] {
    return screen.getAllByTestId(/^keeta-products-category-(\d+|none)$/).map(section => section.getAttribute("data-testid") ?? "");
}

describe("ProductList: folding and search", () => {
    it("folds every category by default and shows its product count", async () => {
        render(<Harness />);
        await screen.findByTestId("keeta-product-row-12");

        for (const key of ["1", "2", "none"]) {
            const toggle = screen.getByTestId(`keeta-products-category-${key}-toggle`);
            expect(toggle.getAttribute("aria-expanded")).toBe("false");
            expect(isOpen(key)).toBe(false);
        }
        expect(screen.getByTestId("keeta-products-category-1-toggle").textContent).toBe("Pizza (2)");
        expect(screen.getByTestId("keeta-products-category-2-toggle").textContent).toBe("Drinks (1)");
        expect(screen.getByTestId("keeta-products-category-none-toggle").textContent).toBe("No category (1)");
        expect(window.localStorage.length).toBe(0);
    });

    it("opens a category on tap and remembers it", async () => {
        render(<Harness />);
        const toggle = await screen.findByTestId("keeta-products-category-1-toggle");

        fireEvent.click(toggle);

        expect(toggle.getAttribute("aria-expanded")).toBe("true");
        expect(isOpen("1")).toBe(true);
        expect(isOpen("2")).toBe(false);
        expect(window.localStorage.getItem(`${MEMORY}1`)).toBe("expanded");

        fireEvent.click(toggle);

        expect(isOpen("1")).toBe(false);
        expect(window.localStorage.getItem(`${MEMORY}1`)).toBe("collapsed");
    });

    it("restores a remembered category after a remount", async () => {
        const first = render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-products-category-2-toggle"));
        first.unmount();

        render(<Harness />);
        await screen.findByTestId("keeta-product-row-30");

        expect(isOpen("2")).toBe(true);
        expect(isOpen("1")).toBe(false);
    });

    it("remembers the uncategorised section under none", async () => {
        render(<Harness />);

        fireEvent.click(await screen.findByTestId("keeta-products-category-none-toggle"));

        expect(window.localStorage.getItem(`${MEMORY}none`)).toBe("expanded");
        expect(isOpen("none")).toBe(true);
    });

    it("filters by English name, Arabic name and code and opens the categories with matches", async () => {
        render(<Harness />);
        await screen.findByTestId("keeta-product-row-12");

        search("pepperoni");
        expect(shownSections()).toEqual(["keeta-products-category-1"]);
        expect(rowIds(screen.getByTestId("keeta-products-category-1"))).toEqual(["keeta-product-row-11"]);
        expect(screen.getByTestId("keeta-products-category-1-toggle").textContent).toBe("Pizza (1)");
        expect(isOpen("1")).toBe(true);

        search("مارغريتا");
        expect(rowIds(screen.getByTestId("keeta-products-category-1"))).toEqual(["keeta-product-row-12"]);

        search("SPU-30");
        expect(shownSections()).toEqual(["keeta-products-category-2"]);
        expect(isOpen("2")).toBe(true);
    });

    it("hides categories without matches while searching", async () => {
        render(<Harness />);
        await screen.findByTestId("keeta-product-row-12");

        search("medium");

        expect(shownSections()).toEqual(["keeta-products-category-1"]);
        expect(screen.queryByTestId("keeta-products-category-2")).toBeNull();
        expect(screen.queryByTestId("keeta-products-category-none")).toBeNull();
    });

    it("treats a search of spaces alone as no search", async () => {
        render(<Harness />);
        await screen.findByTestId("keeta-product-row-12");

        search("   ");

        expect(shownSections()).toEqual(["keeta-products-category-2", "keeta-products-category-1", "keeta-products-category-none"]);
        expect(isOpen("1")).toBe(false);
        expect(screen.queryByTestId("keeta-products-no-match")).toBeNull();
    });

    it("saves nothing while searching", async () => {
        render(<Harness />);
        await screen.findByTestId("keeta-product-row-12");

        search("cola");
        fireEvent.click(screen.getByTestId("keeta-products-category-2-toggle"));
        fireEvent.click(screen.getByTestId("keeta-products-category-2-toggle"));

        expect(window.localStorage.length).toBe(0);
    });

    it("lets a category be folded during a search without saving it", async () => {
        render(<Harness />);
        await screen.findByTestId("keeta-product-row-12");

        search("medium");
        const toggle = screen.getByTestId("keeta-products-category-1-toggle");
        fireEvent.click(toggle);

        expect(toggle.getAttribute("aria-expanded")).toBe("false");
        expect(isOpen("1")).toBe(false);
        expect(window.localStorage.getItem(`${MEMORY}1`)).toBeNull();
    });

    it("restores the saved fold state when the search is cleared", async () => {
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-products-category-2-toggle"));

        search("a");
        fireEvent.click(screen.getByTestId("keeta-products-category-2-toggle"));
        expect(isOpen("2")).toBe(false);
        expect(isOpen("1")).toBe(true);
        fireEvent.click(screen.getByTestId("keeta-products-search-clear"));

        const field = screen.getByTestId("keeta-products-search");
        expect(field instanceof HTMLInputElement && field.value).toBe("");
        expect(screen.queryByTestId("keeta-products-search-clear")).toBeNull();
        expect(isOpen("2")).toBe(true);
        expect(isOpen("1")).toBe(false);
        expect(isOpen("none")).toBe(false);

        search("a");
        expect(isOpen("2")).toBe(true);
        search("");
        expect(isOpen("2")).toBe(true);
        expect(isOpen("1")).toBe(false);
    });

    it("says when nothing matches", async () => {
        render(<Harness />);
        await screen.findByTestId("keeta-product-row-12");

        search("  hawaiian ");

        expect(screen.getByTestId("keeta-products-no-match").textContent).toBe("No product matches “hawaiian”.");
        expect(screen.queryAllByTestId(/^keeta-products-category-(\d+|none)$/)).toHaveLength(0);
    });

    it("folds every category and still opens one in memory when the browser blocks storage", async () => {
        const blocked = (): never => {
            throw new Error("storage blocked");
        };
        const read = jest.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
        const write = jest.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
        const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
        try {
            render(<Harness />);
            const toggle = await screen.findByTestId("keeta-products-category-1-toggle");
            expect(isOpen("1")).toBe(false);

            fireEvent.click(toggle);

            expect(toggle.getAttribute("aria-expanded")).toBe("true");
            expect(isOpen("1")).toBe(true);
            expect(write).toHaveBeenCalledWith(`${MEMORY}1`, "expanded");
        } finally {
            read.mockRestore();
            write.mockRestore();
            warn.mockRestore();
        }
    });

    it("keeps a category's saved state by its id when the category gains products", async () => {
        window.localStorage.setItem(`${MEMORY}2`, "expanded");
        const juice = makeProductSummary({ id: 31, code: "spu-31", categoryId: 2, displayName: "Orange Juice" });
        mockProducts.mockResolvedValue([MARGHERITA_M, PEPPERONI_M, COLA, juice, LOOSE]);
        render(<Harness />);

        await screen.findByTestId("keeta-product-row-31");

        expect(isOpen("2")).toBe(true);
        expect(screen.getByTestId("keeta-products-category-2-toggle").textContent).toBe("Drinks (2)");
        expect(rowIds(screen.getByTestId("keeta-products-category-2"))).toEqual(["keeta-product-row-30", "keeta-product-row-31"]);
    });

    it("wraps a long category heading instead of overflowing it", async () => {
        const longAr = "بيتزا إيطالية تقليدية مخبوزة في فرن الحطب ".repeat(4).trim();
        mockCategories.mockResolvedValue([{ ...PIZZA, displayName: longAr }, DRINKS]);
        render(<Harness />);

        const toggle = await screen.findByTestId("keeta-products-category-1-toggle");
        const heading = within(toggle).getByText(longAr, { exact: false });

        expect(toggle.textContent).toBe(`${longAr} (2)`);
        expect(window.getComputedStyle(heading).wordBreak).toBe("break-word");
    });

    it("shows no search field when there is no product", async () => {
        mockProducts.mockResolvedValue([]);
        render(<Harness />);

        await screen.findByTestId("keeta-products-empty");
        expect(screen.queryByTestId("keeta-products-search")).toBeNull();
    });
});
