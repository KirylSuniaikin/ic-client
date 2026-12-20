import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { createElement, StrictMode, useEffect } from "react";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useMenuCategories } from "./useMenuCategories";
import type { UseMenuCategoriesResult } from "./useMenuCategories";
import {
    createMenuCategory,
    deleteMenuCategory,
    fetchMenuCategories,
    renameMenuCategory,
    reorderMenuCategories,
} from "../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../types";
import type { CategoryCreateRequest, CategoryTO } from "../types";
import { BUILT_IN_CATEGORIES, makeCategory } from "../menuEditorFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");

const mockFetch = jest.mocked(fetchMenuCategories);
const mockCreate = jest.mocked(createMenuCategory);
const mockRename = jest.mocked(renameMenuCategory);
const mockReorder = jest.mocked(reorderMenuCategories);
const mockDelete = jest.mocked(deleteMenuCategory);

const [RAMADAN, BAGUETTE] = BUILT_IN_CATEGORIES;
const WRAPS = makeCategory({ itemCount: 2 });
const LISTED = [...BUILT_IN_CATEGORIES, WRAPS];
const CREATE_REQUEST: CategoryCreateRequest = { name: "Desserts", nameAr: null, sizes: "ONE", removableShown: false };

const STABLE_ACTIONS: Array<keyof UseMenuCategoriesResult> = ["ensureLoaded", "reload", "create", "rename", "reorder", "remove"];

function strictWrapper({ children }: { children: ReactNode }) {
    return createElement(StrictMode, null, children);
}

async function renderLoaded() {
    const view = renderHook(() => useMenuCategories(), { wrapper: strictWrapper });
    act(() => view.result.current.ensureLoaded());
    await waitFor(() => expect(view.result.current.status).toBe("ready"));
    return view;
}

function ids(result: UseMenuCategoriesResult): number[] {
    return result.categories.map(category => category.id);
}

async function rejection(run: () => Promise<unknown>): Promise<unknown> {
    let caught: unknown = null;
    await act(async () => {
        try {
            await run();
        } catch (failure) {
            caught = failure;
        }
    });
    return caught;
}

beforeEach(() => {
    mockFetch.mockResolvedValue(LISTED);
});

describe("useMenuCategories: loading", () => {
    it("requests nothing until the section asks", () => {
        const { result } = renderHook(() => useMenuCategories(), { wrapper: strictWrapper });

        expect(result.current.status).toBe("idle");
        expect(result.current.categories).toEqual([]);
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("reads the list once when asked, in the server's order", async () => {
        const { result } = await renderLoaded();

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(ids(result.current)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        expect(result.current.error).toBeNull();
    });

    it("sorts by position, then by id, whatever order the server answered in", async () => {
        mockFetch.mockResolvedValue([WRAPS, makeCategory({ id: 12, position: 20 }), BAGUETTE, RAMADAN]);

        const { result } = await renderLoaded();

        expect(ids(result.current)).toEqual([1, 2, 12, 9]);
    });

    it("reads once when an effect that asks runs twice under StrictMode", async () => {
        const { result } = renderHook(
            () => {
                const categories = useMenuCategories();
                const { ensureLoaded } = categories;
                useEffect(() => {
                    ensureLoaded();
                }, [ensureLoaded]);
                return categories;
            },
            { wrapper: strictWrapper }
        );

        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.ensureLoaded());
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("shows the error of a failed read and keeps the rows already read", async () => {
        const { result } = await renderLoaded();
        mockFetch.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        await act(async () => result.current.reload());

        expect(result.current.status).toBe("error");
        expect(result.current.error).toBe("Request failed (HTTP 500)");
        expect(ids(result.current)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    });
});

describe("useMenuCategories: writes", () => {
    it("inserts a created category in position order", async () => {
        const { result } = await renderLoaded();
        const desserts = makeCategory({ id: 10, category: "Desserts", position: 100 });
        mockCreate.mockResolvedValue(desserts);

        let created: CategoryTO | null = null;
        await act(async () => {
            created = await result.current.create(CREATE_REQUEST);
        });

        expect(mockCreate).toHaveBeenCalledWith(CREATE_REQUEST);
        expect(created).toEqual(desserts);
        expect(ids(result.current)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });

    it("inserts a created category between the rows its position falls between", async () => {
        const { result } = await renderLoaded();
        mockCreate.mockResolvedValue(makeCategory({ id: 10, category: "Desserts", position: 15 }));

        await act(async () => {
            await result.current.create(CREATE_REQUEST);
        });

        expect(ids(result.current)).toEqual([1, 10, 2, 3, 4, 5, 6, 7, 8, 9]);
    });

    it("replaces a renamed category by id", async () => {
        const { result } = await renderLoaded();
        mockRename.mockResolvedValue({ ...WRAPS, category: "Rolls" });

        await act(async () => {
            await result.current.rename(9, { name: "Rolls", nameAr: "لفائف" });
        });

        expect(mockRename).toHaveBeenCalledWith(9, { name: "Rolls", nameAr: "لفائف" });
        expect(result.current.categories.map(category => category.category).slice(-1)).toEqual(["Rolls"]);
        expect(result.current.categories).toHaveLength(9);
    });

    it("drops a deleted category", async () => {
        const { result } = await renderLoaded();
        mockDelete.mockResolvedValue(undefined);

        await act(async () => result.current.remove(9));

        expect(mockDelete).toHaveBeenCalledWith(9);
        expect(ids(result.current)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    });

    it("adopts the server's answer to a reorder", async () => {
        const { result } = await renderLoaded();
        const answer = [{ ...WRAPS, position: 10 }, ...BUILT_IN_CATEGORIES.map(category => ({ ...category, position: category.position + 10 }))];
        mockReorder.mockResolvedValue(answer);

        await act(async () => result.current.reorder([9, 1, 2, 3, 4, 5, 6, 7, 8]));

        expect(mockReorder).toHaveBeenCalledWith([9, 1, 2, 3, 4, 5, 6, 7, 8]);
        expect(ids(result.current)).toEqual([9, 1, 2, 3, 4, 5, 6, 7, 8]);
    });
});

describe("useMenuCategories: refusals", () => {
    it.each([
        { label: "STALE_LIST", failure: new MenuAdminApiError(409, "STALE_LIST", "The list is out of date; reload and try again") },
        { label: "a 404", failure: new MenuAdminApiError(404, null, "The category 9 was not found") },
    ])("reads the list again on $label and rethrows it", async ({ failure }) => {
        const { result } = await renderLoaded();
        mockReorder.mockRejectedValue(failure);

        const caught = await rejection(() => result.current.reorder([9, 1, 2, 3, 4, 5, 6, 7, 8]));

        expect(caught).toBe(failure);
        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    });

    it("reads the list again when the category to delete is already gone", async () => {
        const { result } = await renderLoaded();
        mockDelete.mockRejectedValue(new MenuAdminApiError(404, null, "The category 9 was not found"));

        await rejection(() => result.current.remove(9));

        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    });

    it.each([
        { label: "create", run: (categories: UseMenuCategoriesResult) => categories.create(CREATE_REQUEST) },
        { label: "rename", run: (categories: UseMenuCategoriesResult) => categories.rename(9, { name: "Rolls", nameAr: null }) },
        { label: "reorder", run: (categories: UseMenuCategoriesResult) => categories.reorder([9, 1, 2, 3, 4, 5, 6, 7, 8]) },
        { label: "remove", run: (categories: UseMenuCategoriesResult) => categories.remove(9) },
    ])("leaves the list as it was, and reads nothing, when a $label is refused", async ({ run }) => {
        const failure = new MenuAdminApiError(409, "IN_USE", "'Wraps' still has 2 item(s). Archive them before deleting the category.");
        mockCreate.mockRejectedValue(failure);
        mockRename.mockRejectedValue(failure);
        mockReorder.mockRejectedValue(failure);
        mockDelete.mockRejectedValue(failure);
        const { result } = await renderLoaded();
        const before = result.current.categories;

        const caught = await rejection(() => run(result.current));

        expect(caught).toBe(failure);
        expect(result.current.categories).toBe(before);
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });
});

describe("useMenuCategories: unmounted mid-request", () => {
    it("updates nothing and fails nothing when the read answers after the section is gone", async () => {
        let answer: (rows: CategoryTO[]) => void = () => undefined;
        mockFetch.mockReturnValue(new Promise<CategoryTO[]>(settle => {
            answer = settle;
        }));
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const { result, unmount } = renderHook(() => useMenuCategories(), { wrapper: strictWrapper });
        act(() => result.current.ensureLoaded());
        const before = result.current;

        unmount();
        await act(async () => answer(LISTED));

        expect(result.current).toBe(before);
        expect(result.current.status).toBe("loading");
        expect(consoleError).not.toHaveBeenCalled();
        consoleError.mockRestore();
    });

    it("still hands the answer of a write back when it lands after the section is gone", async () => {
        const { result, unmount } = await renderLoaded();
        let answer: (row: CategoryTO) => void = () => undefined;
        mockCreate.mockReturnValue(new Promise<CategoryTO>(settle => {
            answer = settle;
        }));
        const desserts = makeCategory({ id: 10, category: "Desserts", position: 100 });
        const pending = result.current.create(CREATE_REQUEST);

        unmount();
        await act(async () => answer(desserts));

        await expect(pending).resolves.toEqual(desserts);
        expect(ids(result.current)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    });
});

describe("useMenuCategories: identity", () => {
    it("hands out the same actions on every render", async () => {
        const { result, rerender } = await renderLoaded();
        const first = result.current;

        rerender();
        mockCreate.mockResolvedValue(makeCategory({ id: 10, category: "Desserts", position: 100 }));
        await act(async () => {
            await result.current.create(CREATE_REQUEST);
        });

        for (const action of STABLE_ACTIONS) {
            expect(result.current[action]).toBe(first[action]);
        }
    });
});
