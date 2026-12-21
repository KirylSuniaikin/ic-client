import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { createElement, StrictMode, useEffect } from "react";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useIngredients } from "./useIngredients";
import type { UseIngredientsResult } from "./useIngredients";
import { IngredientStoreMissingError, IngredientStoreProvider, useIngredientStore } from "../context/IngredientStoreContext";
import {
    createIngredient,
    deleteIngredient,
    fetchIngredients,
    updateIngredient,
} from "../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../types";
import type { IngredientRequest, IngredientTO } from "../types";
import { makeIngredient } from "../menuEditorFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");

const mockFetch = jest.mocked(fetchIngredients);
const mockCreate = jest.mocked(createIngredient);
const mockUpdate = jest.mocked(updateIngredient);
const mockDelete = jest.mocked(deleteIngredient);

const MOZZARELLA = makeIngredient({ id: 7, name: "Mozzarella" });
const PEPPERONI = makeIngredient({ id: 8, name: "pepperoni", unit: "PIECES" });
const BASIL = makeIngredient({ id: 9, name: "Basil" });

const REQUEST: IngredientRequest = {
    name: "Truffle oil",
    unit: "ML",
    label: null,
    labelAr: null,
    defaultDeletable: false,
    defaultShowToCustomer: true,
    productId: null,
    manualCost: null,
};

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (failure: unknown) => void } {
    let resolve: (value: T) => void = () => undefined;
    let reject: (failure: unknown) => void = () => undefined;
    const promise = new Promise<T>((settle, fail) => {
        resolve = settle;
        reject = fail;
    });
    return { promise, resolve, reject };
}

/** What a section does: ask for the list when it mounts. */
function useLoadedOnMount(): UseIngredientsResult {
    const store = useIngredients();
    const { ensureLoaded } = store;
    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);
    return store;
}

async function renderLoaded() {
    const view = renderHook(() => useLoadedOnMount());
    await waitFor(() => expect(view.result.current.status).toBe("ready"));
    return view;
}

function names(store: UseIngredientsResult): string[] {
    return store.ingredients.map(ingredient => ingredient.name);
}

beforeEach(() => {
    mockFetch.mockResolvedValue([MOZZARELLA, PEPPERONI, BASIL]);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("useIngredients: loading", () => {
    it("requests nothing until a consumer asks", () => {
        const { result } = renderHook(() => useIngredients());

        expect(result.current.status).toBe("idle");
        expect(result.current.ingredients).toEqual([]);
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("reads the list once when asked, sorted by name regardless of case", async () => {
        const { result } = renderHook(() => useIngredients());

        act(() => result.current.ensureLoaded());

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(names(result.current)).toEqual(["Basil", "Mozzarella", "pepperoni"]);
        expect(result.current.error).toBeNull();
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("shows the status loading while the first read is out", async () => {
        const read = deferred<IngredientTO[]>();
        mockFetch.mockReturnValue(read.promise);
        const { result } = renderHook(() => useIngredients());

        act(() => result.current.ensureLoaded());

        expect(result.current.status).toBe("loading");
        await act(async () => read.resolve([MOZZARELLA]));
        expect(result.current.status).toBe("ready");
    });

    it("reads once however often it is asked", async () => {
        const { result } = renderHook(() => useIngredients());

        act(() => {
            result.current.ensureLoaded();
            result.current.ensureLoaded();
        });
        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.ensureLoaded());

        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("reads once when an effect that asks runs twice, as StrictMode makes it", async () => {
        let effectRuns = 0;
        const view = renderHook(
            () => {
                const store = useIngredients();
                const { ensureLoaded } = store;
                useEffect(() => {
                    effectRuns += 1;
                    ensureLoaded();
                }, [ensureLoaded]);
                return store;
            },
            { wrapper: ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children) }
        );

        await waitFor(() => expect(view.result.current.status).toBe("ready"));

        expect(effectRuns).toBe(2);
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(names(view.result.current)).toEqual(["Basil", "Mozzarella", "pepperoni"]);
    });

    it("reads again on reload, keeping the rows on screen meanwhile", async () => {
        const { result } = await renderLoaded();
        const second = deferred<IngredientTO[]>();
        mockFetch.mockReturnValue(second.promise);

        let reloading: Promise<void> = Promise.resolve();
        act(() => {
            reloading = result.current.reload();
        });

        expect(result.current.status).toBe("loading");
        expect(names(result.current)).toEqual(["Basil", "Mozzarella", "pepperoni"]);
        await act(async () => {
            second.resolve([MOZZARELLA]);
            await reloading;
        });
        expect(names(result.current)).toEqual(["Mozzarella"]);
        expect(result.current.status).toBe("ready");
    });

    it("reads when reload is the first call, and then does not read again for ensureLoaded", async () => {
        const { result } = renderHook(() => useIngredients());

        await act(async () => result.current.reload());
        act(() => result.current.ensureLoaded());

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(result.current.status).toBe("ready");
    });

    it("does not read again for ensureLoaded after a failed first read, only on reload", async () => {
        mockFetch.mockRejectedValueOnce(new Error("Failed to fetch"));
        const { result } = renderHook(() => useIngredients());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("error"));

        act(() => result.current.ensureLoaded());
        expect(mockFetch).toHaveBeenCalledTimes(1);
        await act(async () => result.current.reload());

        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(result.current.status).toBe("ready");
        expect(result.current.error).toBeNull();
    });

    it("leaves the version alone when the list is read again, because only a write bumps it", async () => {
        const { result } = await renderLoaded();

        await act(async () => result.current.reload());

        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(result.current.version).toBe(0);
    });

    it("drops the answer of an earlier read that lands after a later one", async () => {
        const slow = deferred<IngredientTO[]>();
        mockFetch.mockReturnValueOnce(slow.promise);
        mockFetch.mockResolvedValueOnce([BASIL]);
        const { result } = renderHook(() => useIngredients());
        act(() => result.current.ensureLoaded());
        await act(async () => result.current.reload());
        expect(names(result.current)).toEqual(["Basil"]);

        await act(async () => slow.resolve([MOZZARELLA, PEPPERONI]));

        expect(names(result.current)).toEqual(["Basil"]);
        expect(result.current.status).toBe("ready");
    });

    it("sets the error and keeps the rows when a read fails", async () => {
        const { result } = await renderLoaded();
        mockFetch.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        await act(async () => result.current.reload());

        expect(result.current.status).toBe("error");
        expect(result.current.error).toBe("Request failed (HTTP 500)");
        expect(names(result.current)).toEqual(["Basil", "Mozzarella", "pepperoni"]);
    });

    it("clears the error once a read succeeds", async () => {
        mockFetch.mockRejectedValueOnce(new Error("Failed to fetch"));
        const { result } = renderHook(() => useIngredients());
        await act(async () => result.current.reload());
        expect(result.current.error).toBe("Failed to fetch");

        await act(async () => result.current.reload());

        expect(result.current.error).toBeNull();
        expect(result.current.status).toBe("ready");
    });

    it("words a failure that carries no message with the shared fallback", async () => {
        mockFetch.mockRejectedValue(new Error(""));
        const { result } = renderHook(() => useIngredients());

        await act(async () => result.current.reload());

        expect(result.current.error).toBe("Request failed");
    });

    it("ignores an answer that lands after the hook is gone", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const read = deferred<IngredientTO[]>();
        mockFetch.mockReturnValue(read.promise);
        const { result, unmount } = renderHook(() => useIngredients());
        act(() => result.current.ensureLoaded());
        unmount();

        await act(async () => read.resolve([MOZZARELLA]));

        expect(consoleError).not.toHaveBeenCalled();
    });
});

describe("useIngredients: writes", () => {
    it("appends a created ingredient in name order and bumps the version", async () => {
        const created = makeIngredient({ id: 10, name: "Garlic" });
        mockCreate.mockResolvedValue(created);
        const { result } = await renderLoaded();
        expect(result.current.version).toBe(0);

        let answer: IngredientTO | undefined;
        await act(async () => {
            answer = await result.current.create(REQUEST);
        });

        expect(mockCreate).toHaveBeenCalledWith(REQUEST);
        expect(answer).toEqual(created);
        expect(names(result.current)).toEqual(["Basil", "Garlic", "Mozzarella", "pepperoni"]);
        expect(result.current.version).toBe(1);
    });

    it("replaces an updated ingredient with the server's answer, re-sorted, and bumps the version", async () => {
        const renamed = makeIngredient({ id: 7, name: "Zzz Mozzarella", usedByLines: 9 });
        mockUpdate.mockResolvedValue(renamed);
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.update(7, REQUEST);
        });

        expect(mockUpdate).toHaveBeenCalledWith(7, REQUEST);
        expect(names(result.current)).toEqual(["Basil", "pepperoni", "Zzz Mozzarella"]);
        expect(result.current.ingredients.find(ingredient => ingredient.id === 7)?.usedByLines).toBe(9);
        expect(result.current.version).toBe(1);
    });

    it("removes a deleted ingredient and bumps the version", async () => {
        mockDelete.mockResolvedValue(undefined);
        const { result } = await renderLoaded();

        await act(async () => result.current.remove(8));

        expect(mockDelete).toHaveBeenCalledWith(8);
        expect(names(result.current)).toEqual(["Basil", "Mozzarella"]);
        expect(result.current.version).toBe(1);
    });

    it("counts every successful write in the version", async () => {
        mockCreate.mockResolvedValue(makeIngredient({ id: 10, name: "Garlic" }));
        mockDelete.mockResolvedValue(undefined);
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.create(REQUEST);
            await result.current.remove(10);
        });

        expect(result.current.version).toBe(2);
    });

    it.each([
        { name: "create", run: (store: UseIngredientsResult) => store.create(REQUEST) },
        { name: "update", run: (store: UseIngredientsResult) => store.update(7, REQUEST) },
        { name: "remove", run: (store: UseIngredientsResult) => store.remove(7) },
    ])("leaves the rows and the version alone when a $name is refused, and rejects with the server's error", async ({ run }) => {
        const refusal = new MenuAdminApiError(409, "IN_USE", "Used by 4 recipe lines");
        mockCreate.mockRejectedValue(refusal);
        mockUpdate.mockRejectedValue(refusal);
        mockDelete.mockRejectedValue(refusal);
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(run(result.current)).rejects.toBe(refusal);
        });

        expect(names(result.current)).toEqual(["Basil", "Mozzarella", "pepperoni"]);
        expect(result.current.version).toBe(0);
    });

    it("keeps its actions the same functions across renders", async () => {
        const { result, rerender } = await renderLoaded();
        const before = result.current;

        rerender();

        expect(result.current.ensureLoaded).toBe(before.ensureLoaded);
        expect(result.current.reload).toBe(before.reload);
        expect(result.current.create).toBe(before.create);
        expect(result.current.update).toBe(before.update);
        expect(result.current.remove).toBe(before.remove);
    });
});

describe("useIngredientStore", () => {
    it("throws IngredientStoreMissingError outside a provider", () => {
        jest.spyOn(console, "error").mockImplementation(() => undefined);

        expect(() => renderHook(() => useIngredientStore())).toThrow(IngredientStoreMissingError);
    });

    it("gives every consumer under one provider the same list", async () => {
        mockCreate.mockResolvedValue(makeIngredient({ id: 10, name: "Garlic" }));
        const wrapper = ({ children }: { children: ReactNode }) => createElement(IngredientStoreProvider, null, children);
        const view = renderHook(() => useIngredientStore(), { wrapper });
        expect(view.result.current.status).toBe("idle");

        act(() => view.result.current.ensureLoaded());
        await waitFor(() => expect(view.result.current.status).toBe("ready"));
        await act(async () => {
            await view.result.current.create(REQUEST);
        });

        expect(names(view.result.current)).toContain("Garlic");
    });

    it("shares one read between two consumers of one provider", async () => {
        function useBoth(): [UseIngredientsResult, UseIngredientsResult] {
            return [useIngredientStore(), useIngredientStore()];
        }
        const wrapper = ({ children }: { children: ReactNode }) => createElement(IngredientStoreProvider, null, children);
        const { result } = renderHook(() => useBoth(), { wrapper });

        act(() => {
            result.current[0].ensureLoaded();
            result.current[1].ensureLoaded();
        });
        await waitFor(() => expect(result.current[1].status).toBe("ready"));

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(result.current[0]).toBe(result.current[1]);
    });
});
