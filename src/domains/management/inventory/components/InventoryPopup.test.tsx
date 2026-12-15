import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { cleanup, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import InventoryPopup from "./InventoryPopup";
import { fetchProducts } from "../../../../shared/api/management";
import type { IBranch, IUser, ProductTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

const mockFetchProducts = jest.mocked(fetchProducts);

const branch: IBranch = {
    id: "branch-uuid",
    externalId: "ext-1",
    branchNo: 1,
    branchName: "Main",
    locale: "en",
    latitude: null,
    longitude: null,
};

const author: IUser = { id: 1, userName: "admin" };

const product: ProductTO = {
    id: 1,
    name: "Mozzarella",
    targetPrice: 10,
    price: 5,
    isInventory: true,
    isPurchasable: true,
    isBundle: false,
    topVendor: "",
};

describe("InventoryPopup", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchProducts.mockResolvedValue([product]);
    });

    it("renders a freshly-seeded row's storageQuantity/kitchenQuantity cells as empty placeholders, not literal 0.000", async () => {
        render(
            <InventoryPopup
                open={true}
                mode="new"
                branch={branch}
                author={author}
                onClose={jest.fn<void, []>()}
            />
        );

        const placeholders = await screen.findAllByPlaceholderText("0.000");

        expect(placeholders).toHaveLength(2);
        placeholders.forEach((el) => {
            expect((el as HTMLInputElement).value).toBe("");
        });
    });

    it("allows focusing and typing into a never-touched quantity cell without deleting anything first", async () => {
        render(
            <InventoryPopup
                open={true}
                mode="new"
                branch={branch}
                author={author}
                onClose={jest.fn<void, []>()}
            />
        );

        const [storageInput] = await screen.findAllByPlaceholderText("0.000");

        fireEvent.focus(storageInput);
        expect((storageInput as HTMLInputElement).value).toBe("");

        fireEvent.change(storageInput, { target: { value: "3" } });
        expect((storageInput as HTMLInputElement).value).toBe("3");
    });

    it("leaves an untouched-but-focused cell empty on blur without typing, instead of reverting to literal 0.000", async () => {
        render(
            <InventoryPopup
                open={true}
                mode="new"
                branch={branch}
                author={author}
                onClose={jest.fn<void, []>()}
            />
        );

        const [storageInput] = await screen.findAllByPlaceholderText("0.000");

        fireEvent.focus(storageInput);
        fireEvent.blur(storageInput);

        await waitFor(() => {
            expect((storageInput as HTMLInputElement).value).toBe("");
        });
    });

    it("commits a typed value on blur and displays it as a real (non-placeholder) value", async () => {
        render(
            <InventoryPopup
                open={true}
                mode="new"
                branch={branch}
                author={author}
                onClose={jest.fn<void, []>()}
            />
        );

        const [storageInput] = await screen.findAllByPlaceholderText("0.000");

        fireEvent.focus(storageInput);
        fireEvent.change(storageInput, { target: { value: "3" } });
        fireEvent.blur(storageInput);

        await waitFor(() => {
            expect((storageInput as HTMLInputElement).value).toBe("3.000");
        });
    });

    it("renders a 'Unit' header cell as a column", async () => {
        render(
            <InventoryPopup
                open={true}
                mode="new"
                branch={branch}
                author={author}
                onClose={jest.fn<void, []>()}
            />
        );

        await screen.findAllByPlaceholderText("0.000");

        expect(screen.getByRole("columnheader", { name: "Unit" })).toBeTruthy();
    });

    it("renders 'kg' for a product whose unit is GRAMS: the count is in kilograms", async () => {
        mockFetchProducts.mockResolvedValue([{ ...product, unit: "GRAMS" }]);

        render(
            <InventoryPopup
                open={true}
                mode="new"
                branch={branch}
                author={author}
                onClose={jest.fn<void, []>()}
            />
        );

        await screen.findAllByPlaceholderText("0.000");

        expect(screen.getByText("kg")).toBeTruthy();
        expect(screen.queryByText("g")).toBeNull();
    });

    it("renders an em dash for a product with no unit set", async () => {
        render(
            <InventoryPopup
                open={true}
                mode="new"
                branch={branch}
                author={author}
                onClose={jest.fn<void, []>()}
            />
        );

        await screen.findAllByPlaceholderText("0.000");

        expect(screen.getByText("—")).toBeTruthy();
    });

    it("sets the empty-filter row's colSpan to the header cell count", async () => {
        render(
            <InventoryPopup
                open={true}
                mode="new"
                branch={branch}
                author={author}
                onClose={jest.fn<void, []>()}
            />
        );

        await screen.findAllByPlaceholderText("0.000");
        const headerCellCount = screen.getAllByRole("columnheader").length;

        fireEvent.change(screen.getByRole("textbox", { name: "Search product" }), {
            target: { value: "no-such-product-xyz" },
        });
        const emptyRowCell = await screen.findByText("No products match the filter");

        expect((emptyRowCell.closest("td") as HTMLTableCellElement).colSpan).toBe(headerCellCount);
    });
});

describe("InventoryPopup filter bar, sorting and total", () => {
    const products: ProductTO[] = [
        { ...product, id: 1, name: "Mozzarella", price: 5, unit: "GRAMS" },
        { ...product, id: 2, name: "Basil", price: 2, unit: "PIECES" },
        { ...product, id: 3, name: "Cheddar", price: 8, unit: "GRAMS" },
    ];

    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchProducts.mockResolvedValue(products);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    function stubMatchMedia(isPhone: boolean): void {
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            configurable: true,
            value: (query: string) => ({
                matches: isPhone, media: query, onchange: null,
                addListener: (): void => {}, removeListener: (): void => {},
                addEventListener: (): void => {}, removeEventListener: (): void => {},
                dispatchEvent: (): boolean => false,
            }),
        });
    }

    async function renderPopup(): Promise<void> {
        render(<InventoryPopup open={true} mode="new" branch={branch} author={author} onClose={jest.fn<void, []>()} />);
        await screen.findAllByPlaceholderText("0.000");
    }

    /** Product names in table order. */
    const names = (): string[] => screen.getAllByRole("row").slice(1)
        .map(row => within(row).getAllByRole("cell")[0].textContent ?? "");

    it("shows the search, the Unit and Status pills, the count and one total in the top bar", async () => {
        await renderPopup();

        expect(screen.getByRole("textbox", { name: "Search product" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Filter by Unit" }).textContent).toBe("+ Unit");
        expect(screen.getByRole("button", { name: "Filter by Status" }).textContent).toBe("+ Status");
        expect(screen.getByTestId("table-filter-count").textContent).toBe("3 of 3");
        expect(screen.getAllByTestId("table-total").map(t => t.textContent)).toEqual(["0.000 BD"]);
        expect(screen.queryByText(/^Total:/)).toBeNull();
        expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    });

    it("reads 'Total X BD' in the top bar on a PC, the bare figure on a phone, and keeps the title on one line", async () => {
        await renderPopup();
        expect(screen.getByText("Total")).toBeTruthy();
        expect(screen.getByText("New inventory report").classList.contains("MuiTypography-noWrap")).toBe(true);
        cleanup();

        stubMatchMedia(true);
        await renderPopup();
        expect(screen.getByTestId("table-total").textContent).toBe("0.000 BD");
        expect(screen.queryByText("Total")).toBeNull();
        expect(screen.getByText("New inventory report").classList.contains("MuiTypography-noWrap")).toBe(true);
    });

    it("updates the top-bar total as a quantity is entered", async () => {
        await renderPopup();

        const input = screen.getAllByPlaceholderText("0.000")[0];
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: "2" } });
        fireEvent.blur(input);

        await waitFor(() => expect(screen.getByTestId("table-total").textContent).toBe("10.000 BD"));
    });

    it("narrows by search and by a pill, counts what is shown and clears both", async () => {
        await renderPopup();

        fireEvent.click(screen.getByRole("button", { name: "Filter by Unit" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: "kg" }));
        expect(names()).toEqual(["Mozzarella", "Cheddar"]);
        expect(screen.getByTestId("table-filter-count").textContent).toBe("2 of 3");
        expect(screen.getByRole("button", { name: "Unit: kg" })).toBeTruthy();

        fireEvent.change(screen.getByRole("textbox", { name: "Search product" }), { target: { value: "ched" } });
        expect(names()).toEqual(["Cheddar"]);

        fireEvent.click(screen.getByRole("button", { name: "Clear" }));
        expect(names()).toEqual(["Mozzarella", "Basil", "Cheddar"]);
        expect(screen.getByTestId("table-filter-count").textContent).toBe("3 of 3");
    });

    it("filters to the products not counted yet", async () => {
        await renderPopup();
        const input = screen.getAllByPlaceholderText("0.000")[0];
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: "1" } });
        fireEvent.blur(input);

        fireEvent.click(screen.getByRole("button", { name: "Filter by Status" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: "Not counted" }));

        await waitFor(() => expect(names()).toEqual(["Basil", "Cheddar"]));
    });

    it("sorts by a column header: first direction, the other, then as listed", async () => {
        await renderPopup();

        fireEvent.click(screen.getByRole("button", { name: "Name" }));
        expect(names()).toEqual(["Basil", "Cheddar", "Mozzarella"]);
        fireEvent.click(screen.getByRole("button", { name: "Name" }));
        expect(names()).toEqual(["Mozzarella", "Cheddar", "Basil"]);
        fireEvent.click(screen.getByRole("button", { name: "Name" }));
        expect(names()).toEqual(["Mozzarella", "Basil", "Cheddar"]);

        fireEvent.click(screen.getByRole("button", { name: "Price / unit" }));
        expect(names()).toEqual(["Cheddar", "Mozzarella", "Basil"]);
    });

    it("on a phone offers Filter & sort with Sort by and shows the picked filter as a chip", async () => {
        stubMatchMedia(true);
        await renderPopup();

        expect(screen.queryByRole("button", { name: "Filter by Unit" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Filter & sort" }));
        fireEvent.mouseDown(await screen.findByRole("combobox", { name: "Sort by" }));
        fireEvent.click(screen.getByRole("option", { name: "Price / unit, high → low" }));
        fireEvent.mouseDown(screen.getByRole("combobox", { name: "Unit" }));
        fireEvent.click(screen.getByRole("option", { name: "kg" }));
        fireEvent.click(screen.getByRole("button", { name: "Show 2 rows" }));
        await waitFor(() => expect(screen.queryByRole("combobox", { name: "Sort by" })).toBeNull());

        expect(names()).toEqual(["Cheddar", "Mozzarella"]);
        expect(screen.getByRole("button", { name: "kg" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
        expect(names()).toEqual(["Cheddar", "Mozzarella", "Basil"]);
    });
});
