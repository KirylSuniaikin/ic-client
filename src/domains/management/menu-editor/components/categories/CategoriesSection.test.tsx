import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { CategoriesSection } from "./CategoriesSection";
import { useMenuCategories } from "../../hooks/useMenuCategories";
import {
    createMenuCategory,
    deleteMenuCategory,
    fetchMenuCategories,
    renameMenuCategory,
    reorderMenuCategories,
} from "../../../../../shared/api/menuAdmin";
import { MenuNoticeProvider } from "../../context/MenuNoticeContext";
import { MenuAdminApiError } from "../../types";
import type { CategoryTO } from "../../types";
import { BUILT_IN_CATEGORIES, makeCategory } from "../../menuEditorFixtures.testutil";
import { hintTextOf } from "../menuHint.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

const mockFetch = jest.mocked(fetchMenuCategories);
const mockCreate = jest.mocked(createMenuCategory);
const mockRename = jest.mocked(renameMenuCategory);
const mockReorder = jest.mocked(reorderMenuCategories);
const mockDelete = jest.mocked(deleteMenuCategory);

const WRAPS = makeCategory({ itemCount: 2 });
const IN_USE = "'Wraps' still has 2 item(s). Archive them before deleting the category.";
const BUILT_IN_IDS = BUILT_IN_CATEGORIES.map(category => category.id);

function Harness(): React.JSX.Element {
    const categories = useMenuCategories();
    return (
        <MenuNoticeProvider>
            <CategoriesSection categories={categories} />
        </MenuNoticeProvider>
    );
}

async function renderLoaded(): Promise<void> {
    render(<Harness />);
    await screen.findByTestId("menu-category-row-9");
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function rowIds(): string[] {
    return screen.getAllByTestId(/^menu-category-row-/).map(row => row.getAttribute("data-testid") ?? "");
}

function field(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function change(testId: string, value: string): void {
    fireEvent.change(field(testId), { target: { value } });
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

async function openWraps(): Promise<void> {
    await renderLoaded();
    fireEvent.click(screen.getByTestId("menu-category-open-9"));
    await screen.findByTestId("menu-category-sheet");
}

async function sheetClosed(): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId("menu-category-sheet")).toBeNull());
}

beforeEach(() => {
    mockFetch.mockResolvedValue([...BUILT_IN_CATEGORIES, WRAPS]);
});

describe("CategoriesSection: the list", () => {
    it("lists every category in the owner's order, built-ins and the custom one together", async () => {
        await renderLoaded();

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(rowIds()).toEqual([...BUILT_IN_IDS, 9].map(id => `menu-category-row-${id}`));
        expect(screen.getAllByTestId(/^menu-category-name-\d+$/).map(name => name.textContent)).toEqual([
            "Ramadan",
            "Baguette Pizzas",
            "Brick Pizzas",
            "Combo Deals",
            "Pizzas",
            "Sides",
            "Sauces",
            "Beverages",
            "Wraps",
        ]);
    });

    it("shows a custom row's Arabic name, sizes, removal and item count", async () => {
        await renderLoaded();

        expect(textOf("menu-category-name-ar-9")).toBe("لفائف");
        expect(screen.getByTestId("menu-category-name-ar-9").getAttribute("dir")).toBe("rtl");
        expect(textOf("menu-category-sizes-9")).toBe("S, M, L");
        expect(textOf("menu-category-removable-9")).toBe("Ingredients removable");
        expect(textOf("menu-category-items-9")).toBe("Items: 2");
    });

    it("words a one-size category without removal as such", async () => {
        mockFetch.mockResolvedValue([makeCategory({ id: 11, category: "Bowls", sizes: "ONE", removableShown: false })]);
        render(<Harness />);

        await screen.findByTestId("menu-category-row-11");

        expect(textOf("menu-category-sizes-11")).toBe("One size");
        expect(textOf("menu-category-removable-11")).toBe("No ingredient removal");
    });

    it("locks the built-in rows: a Built-in chip with a lock, and nothing to open", async () => {
        await renderLoaded();

        for (const id of BUILT_IN_IDS) {
            const locked = screen.getByTestId(`menu-category-locked-${id}`);
            expect(locked.textContent).toBe("Built-in");
            expect(within(locked).getByTestId("LockRoundedIcon")).toBeTruthy();
            expect(screen.queryByTestId(`menu-category-open-${id}`)).toBeNull();
            expect(screen.queryByTestId(`menu-category-sizes-${id}`)).toBeNull();
            expect(screen.getByTestId(`menu-category-${id}-handle`)).toBeTruthy();
        }
        expect(screen.queryByTestId("menu-category-locked-9")).toBeNull();
    });

    it("shows a loader, and keeps Add off, until the list has been read", async () => {
        const held = deferred<CategoryTO[]>();
        mockFetch.mockReturnValue(held.promise);
        render(<Harness />);

        expect(screen.getByTestId("menu-categories-loading")).toBeTruthy();
        expect(screen.getByTestId("menu-categories-add")).toHaveProperty("disabled", true);

        await act(async () => held.resolve([WRAPS]));

        expect(screen.queryByTestId("menu-categories-loading")).toBeNull();
        expect(screen.getByTestId("menu-categories-add")).toHaveProperty("disabled", false);
    });

    it("shows a failed read with Retry, which reads again", async () => {
        mockFetch.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        render(<Harness />);

        expect((await screen.findByTestId("menu-categories-error")).textContent).toContain(
            "Could not load the categories: Request failed (HTTP 500)"
        );
        fireEvent.click(screen.getByTestId("menu-categories-retry"));

        await screen.findByTestId("menu-category-row-9");
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId("menu-categories-error")).toBeNull();
    });
});

describe("CategoriesSection: create", () => {
    it("creates a category from the Add sheet and lists it last", async () => {
        const desserts = makeCategory({ id: 10, category: "Desserts", nameAr: null, position: 100, sizes: "SML", removableShown: true });
        mockCreate.mockResolvedValue(desserts);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-categories-add"));
        expect(textOf("menu-category-sheet")).toContain("Add category");
        expect(await hintTextOf("menu-category-fixed-hint")).toBe("Sizes and ingredient removal cannot be changed after the category is created.");
        expect(screen.queryByTestId("menu-category-rename-hint")).toBeNull();
        change("menu-category-name", "Desserts");
        fireEvent.click(screen.getByTestId("menu-category-sizes-SML"));
        fireEvent.click(field("menu-category-removable"));
        fireEvent.click(screen.getByTestId("menu-category-save"));

        await sheetClosed();
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockCreate).toHaveBeenCalledWith({ name: "Desserts", nameAr: null, sizes: "SML", removableShown: true });
        expect(rowIds().slice(-1)).toEqual(["menu-category-row-10"]);
        expect(await screen.findByText("Desserts created")).toBeTruthy();
    });

    it("sends one request when Create is clicked twice", async () => {
        const held = deferred<CategoryTO>();
        mockCreate.mockReturnValue(held.promise);
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-categories-add"));
        change("menu-category-name", "Desserts");

        fireEvent.click(screen.getByTestId("menu-category-save"));
        fireEvent.click(screen.getByTestId("menu-category-save"));
        await act(async () => held.resolve(makeCategory({ id: 10, category: "Desserts", position: 100 })));

        await sheetClosed();
        expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it("puts a taken name under the name field and keeps the sheet open", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "Keeta already has a category called 'Ramadan Offers'; choose another name"));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-categories-add"));
        change("menu-category-name", "Ramadan Offers");

        fireEvent.click(screen.getByTestId("menu-category-save"));

        const name = await screen.findByText("Keeta already has a category called 'Ramadan Offers'; choose another name");
        expect(field("menu-category-name").getAttribute("aria-describedby")).toBe(name.getAttribute("id"));
        expect(screen.queryByTestId("menu-category-error")).toBeNull();
        expect(screen.getByTestId("menu-category-sheet")).toBeTruthy();
    });

    it("shows any other refusal in the sheet's error", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "'Best Sellers' is reserved for the website's best-seller section"));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-categories-add"));
        change("menu-category-name", "Best Sellers");

        fireEvent.click(screen.getByTestId("menu-category-save"));

        expect((await screen.findByTestId("menu-category-error")).textContent).toBe("'Best Sellers' is reserved for the website's best-seller section");
    });
});

describe("CategoriesSection: rename", () => {
    it("opens a custom category prefilled, with its sizes and removal read-only", async () => {
        await openWraps();

        expect(textOf("menu-category-sheet")).toContain("Edit category");
        expect(field("menu-category-name").value).toBe("Wraps");
        expect(field("menu-category-name-ar").value).toBe("لفائف");
        expect(textOf("menu-category-fixed")).toContain("S, M, L");
        expect(textOf("menu-category-fixed")).toContain("Ingredients removable");
        expect(screen.queryByTestId("menu-category-sizes")).toBeNull();
        expect(screen.queryByTestId("menu-category-removable")).toBeNull();
        expect(await hintTextOf("menu-category-rename-hint")).toBe("Its items move with it, and Keeta shows the new name after the next send.");
    });

    it("renames with both names and shows the new name in its row", async () => {
        mockRename.mockResolvedValue({ ...WRAPS, category: "Rolls" });
        await openWraps();
        change("menu-category-name", "Rolls");

        fireEvent.click(screen.getByTestId("menu-category-save"));

        await sheetClosed();
        expect(mockRename).toHaveBeenCalledWith(9, { name: "Rolls", nameAr: "لفائف" });
        expect(textOf("menu-category-name-9")).toBe("Rolls");
        expect(await screen.findByText("Rolls saved")).toBeTruthy();
    });

    it("puts a taken name under the name field", async () => {
        mockRename.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "Another category is already called 'Sides'"));
        await openWraps();
        change("menu-category-name", "Sides");

        fireEvent.click(screen.getByTestId("menu-category-save"));

        expect(await screen.findByText("Another category is already called 'Sides'")).toBeTruthy();
        expect(textOf("menu-category-name-9")).toBe("Wraps");
    });

    it("sends one rename when Save is clicked twice", async () => {
        const held = deferred<CategoryTO>();
        mockRename.mockReturnValue(held.promise);
        await openWraps();
        change("menu-category-name", "Rolls");

        fireEvent.click(screen.getByTestId("menu-category-save"));
        fireEvent.click(screen.getByTestId("menu-category-save"));
        await act(async () => held.resolve({ ...WRAPS, category: "Rolls" }));

        await sheetClosed();
        expect(mockRename).toHaveBeenCalledTimes(1);
    });

    it("shows a category deleted elsewhere in the sheet's error and reads the list again", async () => {
        mockRename.mockRejectedValue(new MenuAdminApiError(404, null, "The category 9 was not found"));
        await openWraps();
        change("menu-category-name", "Rolls");

        fireEvent.click(screen.getByTestId("menu-category-save"));

        expect((await screen.findByTestId("menu-category-error")).textContent).toBe("The category 9 was not found");
        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    });

    it("shows a built-in refusal from a stale screen in the sheet's error", async () => {
        mockRename.mockRejectedValue(new MenuAdminApiError(409, "BUILT_IN", "'Wraps' is a built-in category and cannot be renamed"));
        await openWraps();
        change("menu-category-name", "Rolls");

        fireEvent.click(screen.getByTestId("menu-category-save"));

        expect((await screen.findByTestId("menu-category-error")).textContent).toBe("'Wraps' is a built-in category and cannot be renamed");
        expect(textOf("menu-category-name-9")).toBe("Wraps");
    });
});

describe("CategoriesSection: reorder", () => {
    it("sends every id, Wraps before Beverages, when an arrow key moves Wraps up", async () => {
        const answer = [...BUILT_IN_CATEGORIES.slice(0, 7), { ...WRAPS, position: 80 }, { ...BUILT_IN_CATEGORIES[7], position: 90 }];
        mockReorder.mockResolvedValue(answer);
        await renderLoaded();

        fireEvent.keyDown(screen.getByTestId("menu-category-9-handle"), { key: "ArrowUp" });

        await waitFor(() => expect(mockReorder).toHaveBeenCalledWith([1, 2, 3, 4, 5, 6, 7, 9, 8]));
        await waitFor(() => expect(screen.getByTestId("menu-category-9-handle")).toHaveProperty("disabled", false));
        expect(rowIds().slice(-2)).toEqual(["menu-category-row-9", "menu-category-row-8"]);
    });

    it("moves a built-in too", async () => {
        mockReorder.mockResolvedValue([...BUILT_IN_CATEGORIES, WRAPS]);
        await renderLoaded();

        fireEvent.keyDown(screen.getByTestId("menu-category-1-handle"), { key: "ArrowDown" });

        await waitFor(() => expect(mockReorder).toHaveBeenCalledWith([2, 1, 3, 4, 5, 6, 7, 8, 9]));
    });

    it("shows a STALE_LIST refusal, reads the list again and puts the rows back", async () => {
        mockReorder.mockRejectedValue(new MenuAdminApiError(409, "STALE_LIST", "The list is out of date; reload and try again"));
        await renderLoaded();

        fireEvent.keyDown(screen.getByTestId("menu-category-9-handle"), { key: "ArrowUp" });

        expect((await screen.findByTestId("menu-categories-action-error")).textContent).toBe("The list is out of date; reload and try again");
        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(rowIds().slice(-2)).toEqual(["menu-category-row-8", "menu-category-row-9"]));
    });
});

describe("CategoriesSection: delete", () => {
    it("keeps the confirm open with the server's words, and the row, when items remain", async () => {
        mockDelete.mockRejectedValue(new MenuAdminApiError(409, "IN_USE", IN_USE));
        await openWraps();

        fireEvent.click(screen.getByTestId("menu-category-delete"));
        expect(textOf("menu-category-delete-sheet")).toContain(
            "Delete “Wraps”? It leaves the menu, and Keeta drops it at the next send. Its name cannot be used again."
        );
        fireEvent.click(screen.getByTestId("menu-category-delete-sheet-confirm"));

        expect((await screen.findByTestId("menu-category-delete-sheet-error")).textContent).toBe(IN_USE);
        expect(mockDelete).toHaveBeenCalledWith(9);
        expect(screen.getByTestId("menu-category-delete-sheet")).toBeTruthy();
        expect(screen.getByTestId("menu-category-row-9")).toBeTruthy();
    });

    it("closes the confirm and the sheet, and drops the row, once deleted", async () => {
        mockDelete.mockResolvedValue(undefined);
        await openWraps();

        fireEvent.click(screen.getByTestId("menu-category-delete"));
        fireEvent.click(screen.getByTestId("menu-category-delete-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("menu-category-delete-sheet")).toBeNull());
        await sheetClosed();
        expect(screen.queryByTestId("menu-category-row-9")).toBeNull();
        expect(await screen.findByText("Wraps deleted")).toBeTruthy();
    });

    it("sends one delete when Confirm is clicked twice", async () => {
        const held = deferred<void>();
        mockDelete.mockReturnValue(held.promise);
        await openWraps();
        fireEvent.click(screen.getByTestId("menu-category-delete"));

        fireEvent.click(screen.getByTestId("menu-category-delete-sheet-confirm"));
        fireEvent.click(screen.getByTestId("menu-category-delete-sheet-confirm"));
        await act(async () => held.resolve(undefined));

        await sheetClosed();
        expect(mockDelete).toHaveBeenCalledTimes(1);
    });
});
