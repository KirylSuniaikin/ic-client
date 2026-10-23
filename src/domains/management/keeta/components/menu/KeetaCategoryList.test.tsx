import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaCategoryList } from "./KeetaCategoryList";
import { useKeetaCatalog } from "../../hooks/useKeetaCatalog";
import {
    createKeetaCategory,
    deleteKeetaCategory,
    fetchKeetaCategories,
    fetchKeetaGroups,
    fetchKeetaProducts,
    reorderKeetaCategories,
    updateKeetaCategory,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaCategoryTO } from "../../types";
import { makeCategory, makeProductSummary } from "../../keetaCatalogFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockList = jest.mocked(fetchKeetaCategories);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockGroups = jest.mocked(fetchKeetaGroups);
const mockCreate = jest.mocked(createKeetaCategory);
const mockUpdate = jest.mocked(updateKeetaCategory);
const mockReorder = jest.mocked(reorderKeetaCategories);
const mockDelete = jest.mocked(deleteKeetaCategory);

const PIZZA = makeCategory({ id: 1, code: "cat-1", name: "Pizza", displayName: "Pizza", displayNameAr: "بيتزا", productCount: 2, sequence: 10 });
const DRINKS = makeCategory({ id: 2, code: "cat-2", name: "Drinks", nameAr: null, displayName: "Drinks", displayNameAr: null, productCount: 0, sequence: 20 });

function Harness(): React.JSX.Element {
    const catalog = useKeetaCatalog();
    return <KeetaCategoryList catalog={catalog} />;
}

function rowNames(): string[] {
    return screen.getAllByTestId(/^keeta-category-select-/).map(row => row.textContent ?? "");
}

async function renderList(): Promise<void> {
    render(<Harness />);
    await screen.findByTestId("keeta-category-row-1");
}

beforeEach(() => {
    mockList.mockResolvedValue([PIZZA, DRINKS]);
    mockProducts.mockResolvedValue([]);
    mockGroups.mockResolvedValue([]);
});

describe("KeetaCategoryList: the list", () => {
    it("shows each category with its Arabic name and product count, and marks one that has selling hours", async () => {
        mockList.mockResolvedValue([PIZZA, makeCategory({ ...DRINKS, availableTime: { code: 1, values: ["09:00-17:00", "", "", "", "", "", ""] } })]);

        await renderList();

        expect(screen.getByTestId("keeta-category-select-1").textContent).toContain("Pizza");
        expect(screen.getByTestId("keeta-category-select-1").textContent).toContain("بيتزا");
        expect(screen.getByTestId("keeta-category-select-1").textContent).toContain("Products: 2");
        expect(screen.queryByTestId("keeta-category-timed-1")).toBeNull();
        expect(screen.getByTestId("keeta-category-timed-2")).toBeTruthy();
    });

    it("says so when there are no categories yet", async () => {
        mockList.mockResolvedValue([]);

        render(<Harness />);

        expect(await screen.findByTestId("keeta-categories-empty")).toBeTruthy();
    });

    it("shows a load failure with a retry that reads the categories again", async () => {
        mockList.mockRejectedValueOnce(new KeetaApiError("Access Denied", 403));
        render(<Harness />);

        const alert = await screen.findByTestId("keeta-categories-error");
        expect(alert.textContent).toContain("Access Denied");
        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

        await screen.findByTestId("keeta-category-row-1");
        expect(mockList).toHaveBeenCalledTimes(2);
    });

    it("selects the first category and lists its products, then switches when another is picked", async () => {
        mockProducts.mockResolvedValue([makeProductSummary()]);
        await renderList();
        await waitFor(() => expect(mockProducts).toHaveBeenCalledWith(1));
        expect(screen.getByTestId("keeta-category-row-1").getAttribute("data-selected")).toBe("true");

        fireEvent.click(screen.getByTestId("keeta-category-select-2"));

        await waitFor(() => expect(mockProducts).toHaveBeenLastCalledWith(2));
        expect(screen.getByTestId("keeta-category-row-2").getAttribute("data-selected")).toBe("true");
    });
});

describe("KeetaCategoryList: add and rename", () => {
    it("creates a category from the sheet with the typed names and adds the row", async () => {
        mockCreate.mockResolvedValue(makeCategory({ id: 3, code: "cat-3", name: "Desserts", nameAr: "حلويات", displayName: "Desserts", displayNameAr: "حلويات", productCount: 0, sequence: 30 }));
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-add"));
        fireEvent.change(await screen.findByTestId("keeta-category-name"), { target: { value: "  Desserts " } });
        fireEvent.change(screen.getByTestId("keeta-category-name-ar"), { target: { value: "حلويات" } });
        fireEvent.click(screen.getByTestId("keeta-category-save"));

        await screen.findByTestId("keeta-category-row-3");
        expect(mockCreate).toHaveBeenCalledWith({ name: "Desserts", nameAr: "حلويات", availableTime: null });
        expect(rowNames()).toHaveLength(3);
        await waitFor(() => expect(screen.queryByTestId("keeta-category-sheet")).toBeNull());
    });

    it("keeps the sheet open with the server's refusal when a name is already taken", async () => {
        mockCreate.mockRejectedValue(new KeetaApiError("A category named 'Pizza' already exists", 409));
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-add"));
        fireEvent.change(await screen.findByTestId("keeta-category-name"), { target: { value: "pizza" } });
        fireEvent.click(screen.getByTestId("keeta-category-save"));

        expect((await screen.findByTestId("keeta-category-error")).textContent).toContain("A category named 'Pizza' already exists");
        expect(screen.getByTestId("keeta-category-sheet")).toBeTruthy();
        expect(rowNames()).toHaveLength(2);
    });

    it("cannot save a new category without a name", async () => {
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-add"));

        const save = await screen.findByTestId("keeta-category-save");
        expect((save as HTMLButtonElement).disabled).toBe(true);
        fireEvent.change(screen.getByTestId("keeta-category-name"), { target: { value: "Desserts" } });
        expect((save as HTMLButtonElement).disabled).toBe(false);
    });

    it("renames a category and shows the name the server answers with", async () => {
        mockUpdate.mockResolvedValue({ ...PIZZA, name: "Pizzas", displayName: "Pizzas" });
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-edit-1"));
        const name = await screen.findByTestId("keeta-category-name");
        expect((name as HTMLInputElement).value).toBe("Pizza");
        fireEvent.change(name, { target: { value: "Pizzas" } });
        fireEvent.click(screen.getByTestId("keeta-category-save"));

        await waitFor(() => expect(screen.getByTestId("keeta-category-select-1").textContent).toContain("Pizzas"));
        expect(mockUpdate).toHaveBeenCalledWith(1, { name: "Pizzas", nameAr: "بيتزا", availableTime: null });
    });

    it("lets a category made from the web menu clear its name, falling back to the source wording", async () => {
        const seeded = makeCategory({ id: 1, name: "Pies", sourceCategory: "Pizza", displayName: "Pies" });
        mockList.mockResolvedValue([seeded]);
        mockUpdate.mockResolvedValue({ ...seeded, name: null, displayName: "Pizza" });
        render(<Harness />);
        await screen.findByTestId("keeta-category-row-1");

        fireEvent.click(screen.getByTestId("keeta-category-edit-1"));
        const name = await screen.findByTestId("keeta-category-name");
        expect((name as HTMLInputElement).placeholder).toBe("Pizza");
        fireEvent.change(name, { target: { value: "" } });
        fireEvent.click(screen.getByTestId("keeta-category-save"));

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith(1, { name: null, nameAr: "بيتزا", availableTime: null }));
    });
});

describe("KeetaCategoryList: order", () => {
    it("sends the whole swapped id list when a category moves down and shows the order the server returns", async () => {
        mockReorder.mockResolvedValue([{ ...DRINKS, sequence: 10 }, { ...PIZZA, sequence: 20 }]);
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-1-down"));

        await waitFor(() => expect(rowNames()[0]).toContain("Drinks"));
        expect(mockReorder).toHaveBeenCalledWith([2, 1]);
    });

    it("disables up on the first row and down on the last", async () => {
        await renderList();

        expect((screen.getByTestId("keeta-category-1-up") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByTestId("keeta-category-1-down") as HTMLButtonElement).disabled).toBe(false);
        expect((screen.getByTestId("keeta-category-2-up") as HTMLButtonElement).disabled).toBe(false);
        expect((screen.getByTestId("keeta-category-2-down") as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows a stale-list refusal and keeps the order it had", async () => {
        mockReorder.mockRejectedValue(new KeetaApiError("The list is out of date; reload and try again", 409));
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-1-down"));

        expect((await screen.findByTestId("keeta-categories-action-error")).textContent).toContain("The list is out of date");
        expect(rowNames()[0]).toContain("Pizza");
    });
});

describe("KeetaCategoryList: delete", () => {
    it("asks first and sends nothing until the owner confirms", async () => {
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-delete-2"));

        const sheet = await screen.findByTestId("keeta-category-delete-sheet");
        expect(sheet.textContent).toContain("Delete “Drinks”?");
        expect(mockDelete).not.toHaveBeenCalled();
    });

    it("removes the row once the server confirms", async () => {
        mockDelete.mockResolvedValue(undefined);
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-delete-2"));
        fireEvent.click(await screen.findByTestId("keeta-category-delete-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("keeta-category-row-2")).toBeNull());
        expect(mockDelete).toHaveBeenCalledWith(2);
    });

    it("shows the server's refusal and keeps the row when the category still holds products", async () => {
        mockDelete.mockRejectedValue(new KeetaApiError("Category 'Pizza' still holds 2 products; move or delete them first", 409));
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-delete-1"));
        fireEvent.click(await screen.findByTestId("keeta-category-delete-sheet-confirm"));

        const refusal = await screen.findByTestId("keeta-category-delete-sheet-error");
        expect(refusal.textContent).toContain("Category 'Pizza' still holds 2 products; move or delete them first");
        expect(screen.getByTestId("keeta-category-row-1")).toBeTruthy();
    });

    it("forgets the refusal when the owner cancels, so the next try starts clean", async () => {
        mockDelete.mockRejectedValue(new KeetaApiError("Category 'Pizza' still holds 2 products; move or delete them first", 409));
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-category-delete-1"));
        fireEvent.click(await screen.findByTestId("keeta-category-delete-sheet-confirm"));
        await screen.findByTestId("keeta-category-delete-sheet-error");

        fireEvent.click(screen.getByTestId("keeta-category-delete-sheet-cancel"));
        await waitFor(() => expect(screen.queryByTestId("keeta-category-delete-sheet")).toBeNull());
        fireEvent.click(screen.getByTestId("keeta-category-delete-1"));

        await screen.findByTestId("keeta-category-delete-sheet");
        expect(screen.queryByTestId("keeta-category-delete-sheet-error")).toBeNull();
    });
});

describe("KeetaCategoryList: closing a sheet", () => {
    it("keeps the edit title on the category sheet while it fades out", async () => {
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-category-edit-1"));
        await screen.findByTestId("keeta-category-name");

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        expect(screen.getByTestId("keeta-category-sheet").textContent).toContain("Edit category");
        await waitFor(() => expect(screen.queryByTestId("keeta-category-sheet")).toBeNull());
    });

    it("keeps the category's name in the delete question while the sheet fades out", async () => {
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-category-delete-2"));
        await screen.findByTestId("keeta-category-delete-sheet");

        fireEvent.click(screen.getByTestId("keeta-category-delete-sheet-cancel"));

        expect(screen.getByTestId("keeta-category-delete-sheet").textContent).toContain("Delete “Drinks”?");
        await waitFor(() => expect(screen.queryByTestId("keeta-category-delete-sheet")).toBeNull());
    });

    it("keeps the name in the delete question after the row is gone", async () => {
        mockDelete.mockResolvedValue(undefined);
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-category-delete-2"));
        fireEvent.click(await screen.findByTestId("keeta-category-delete-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("keeta-category-row-2")).toBeNull());

        expect(screen.getByTestId("keeta-category-delete-sheet").textContent).toContain("Delete “Drinks”?");
        await waitFor(() => expect(screen.queryByTestId("keeta-category-delete-sheet")).toBeNull());
        expect(mockDelete).toHaveBeenCalledTimes(1);
    });
});

describe("KeetaCategoryList: a request in flight", () => {
    it("locks every arrow until the reorder is answered, so a second move cannot race the first", async () => {
        let finish: (rows: KeetaCategoryTO[]) => void = () => undefined;
        mockReorder.mockImplementation(() => new Promise<KeetaCategoryTO[]>(resolve => {
            finish = resolve;
        }));
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-1-down"));

        await waitFor(() => expect((screen.getByTestId("keeta-category-2-up") as HTMLButtonElement).disabled).toBe(true));
        expect((screen.getByTestId("keeta-category-1-down") as HTMLButtonElement).disabled).toBe(true);
        finish([{ ...DRINKS, sequence: 10 }, { ...PIZZA, sequence: 20 }]);
        await waitFor(() => expect(rowNames()[0]).toContain("Drinks"));
        expect((screen.getByTestId("keeta-category-1-up") as HTMLButtonElement).disabled).toBe(false);
        expect(mockReorder).toHaveBeenCalledTimes(1);
    });

    it("sends one delete however often Delete is pressed while it is running", async () => {
        let finish: () => void = () => undefined;
        mockDelete.mockImplementation(() => new Promise<void>(resolve => {
            finish = resolve;
        }));
        await renderList();
        fireEvent.click(screen.getByTestId("keeta-category-delete-2"));
        const confirm = await screen.findByTestId("keeta-category-delete-sheet-confirm");

        fireEvent.click(confirm);
        await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(true));
        fireEvent.click(confirm);
        finish();

        await waitFor(() => expect(screen.queryByTestId("keeta-category-row-2")).toBeNull());
        expect(mockDelete).toHaveBeenCalledTimes(1);
    });

    it("sends a new category's weekly selling window with its names", async () => {
        mockCreate.mockResolvedValue(makeCategory({ id: 3, code: "cat-3", name: "Lunch", displayName: "Lunch", sequence: 30, productCount: 0 }));
        await renderList();

        fireEvent.click(screen.getByTestId("keeta-category-add"));
        fireEvent.change(await screen.findByTestId("keeta-category-name"), { target: { value: "Lunch" } });
        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        const days = await screen.findAllByRole("switch");
        fireEvent.click(days[1]);
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(screen.queryAllByRole("switch")).toHaveLength(0));
        fireEvent.click(screen.getByTestId("keeta-category-save"));

        await screen.findByTestId("keeta-category-row-3");
        expect(mockCreate).toHaveBeenCalledWith({
            name: "Lunch",
            nameAr: null,
            availableTime: { code: 1, values: ["12:00-23:59", "", "", "", "", "", ""] },
        });
    });
});
