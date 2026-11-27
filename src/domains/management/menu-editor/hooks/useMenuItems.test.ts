import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { createElement, StrictMode } from "react";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { RenderHookResult } from "@testing-library/react";
import "../../../../shared/i18n";

import { useMenuItems } from "./useMenuItems";
import type { UseMenuItemsResult } from "./useMenuItems";
import { fetchMenuItems, reorderMenuItems } from "../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../types";
import type { MenuItemGroupSummaryTO } from "../types";
import { BUILT_IN_CATEGORIES, makeGroup, makeGroupSummary, makeSizeDetail } from "../menuEditorFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");

/** The built-ins in their order at deploy (Ramadan … Beverages), then the custom Wraps: what GET /categories answers. */
const ORDER: readonly string[] = [...BUILT_IN_CATEGORIES.map(category => category.category), "Wraps"];

const mockFetchMenuItems = jest.mocked(fetchMenuItems);
const mockReorderMenuItems = jest.mocked(reorderMenuItems);

function summary(groupId: number, category: string, position: number, name = `Item ${groupId}`, overrides: Partial<MenuItemGroupSummaryTO> = {}): MenuItemGroupSummaryTO {
    return makeGroupSummary({ groupId, category, position, name, ...overrides });
}

const MARGHERITA = summary(10, "Pizzas", 1, "Margherita");
const PEPPERONI = summary(11, "Pizzas", 2, "Pepperoni");
const COLA = summary(20, "Beverages", 1, "Cola");
const FRIES = summary(30, "Sides", 1, "Fries");
const OLD_FRIES = summary(31, "Sides", 2, "Old Fries", { archived: true });
const LIVE = [MARGHERITA, PEPPERONI, COLA, FRIES];

const STABLE_ACTIONS: Array<keyof UseMenuItemsResult> = ["setIncludeArchived", "ensureLoaded", "reload", "reorder", "applySaved"];

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (failure: unknown) => void } {
    let resolve: (value: T) => void = () => undefined;
    let reject: (failure: unknown) => void = () => undefined;
    const promise = new Promise<T>((settle, fail) => {
        resolve = settle;
        reject = fail;
    });
    return { promise, resolve, reject };
}

async function renderLoaded(): Promise<RenderHookResult<UseMenuItemsResult, unknown>> {
    const view = renderHook(() => useMenuItems(ORDER));
    act(() => view.result.current.ensureLoaded());
    await waitFor(() => expect(view.result.current.status).toBe("ready"));
    return view;
}

function ids(items: UseMenuItemsResult): number[] {
    return items.groups.map(group => group.groupId);
}

beforeEach(() => {
    mockFetchMenuItems.mockImplementation(async query => (query?.includeArchived === true ? [...LIVE, OLD_FRIES] : LIVE));
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("useMenuItems: loading", () => {
    it("requests nothing until the section asks", () => {
        const { result } = renderHook(() => useMenuItems(ORDER));

        expect(result.current.status).toBe("idle");
        expect(result.current.groups).toEqual([]);
        expect(result.current.includeArchived).toBe(false);
        expect(result.current.error).toBeNull();
        expect(mockFetchMenuItems).not.toHaveBeenCalled();
    });

    it("reads every category in one request, without archived groups, when asked", async () => {
        const { result } = await renderLoaded();

        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
        expect(mockFetchMenuItems).toHaveBeenCalledWith({ includeArchived: false });
        expect(ids(result.current)).toEqual([10, 11, 30, 20]);
        expect(result.current.error).toBeNull();
    });

    it("reads once when asked twice, and once under StrictMode, which runs every effect twice", async () => {
        const wrapper = ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children);
        const { result } = renderHook(() => useMenuItems(ORDER), { wrapper });

        act(() => {
            result.current.ensureLoaded();
            result.current.ensureLoaded();
        });
        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.ensureLoaded());

        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("shows loading while the first read is out", () => {
        mockFetchMenuItems.mockReturnValue(new Promise(() => undefined));
        const { result } = renderHook(() => useMenuItems(ORDER));

        act(() => result.current.ensureLoaded());

        expect(result.current.status).toBe("loading");
    });

    it("asks for nothing more from ensureLoaded once reload has made the first read", async () => {
        const { result } = renderHook(() => useMenuItems(ORDER));

        await act(async () => {
            await result.current.reload();
        });
        act(() => result.current.ensureLoaded());

        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
        expect(result.current.status).toBe("ready");
        expect(ids(result.current)).toEqual([10, 11, 30, 20]);
    });

    it("does not repeat a failed first read by itself: ensureLoaded asks once and reload is the retry", async () => {
        mockFetchMenuItems.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = renderHook(() => useMenuItems(ORDER));
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("error"));

        act(() => result.current.ensureLoaded());
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
        await act(async () => {
            await result.current.reload();
        });

        expect(mockFetchMenuItems).toHaveBeenCalledTimes(2);
        expect(result.current.status).toBe("ready");
        expect(ids(result.current)).toEqual([10, 11, 30, 20]);
    });

    it("keeps the actions the same functions from one render to the next", async () => {
        const { result, rerender } = await renderLoaded();
        const before = { ...result.current };

        act(() => result.current.applySaved(makeGroup({ groupId: 12, name: "Hawaiian", position: 3 })));
        rerender();

        for (const name of STABLE_ACTIONS) {
            expect(result.current[name]).toBe(before[name]);
        }
    });
});

describe("useMenuItems: the order of the list", () => {
    it("lists categories in the given order, then position, whatever order the server answers in", async () => {
        mockFetchMenuItems.mockResolvedValue([
            summary(1, "Beverages", 1),
            summary(2, "Pizzas", 2),
            summary(3, "Sides", 1),
            summary(4, "Pizzas", 1),
            summary(5, "Combo Deals", 1),
            summary(6, "Ramadan", 1),
            summary(7, "Brick Pizzas", 1),
            summary(8, "Wraps", 1),
        ]);

        const { result } = await renderLoaded();

        expect(result.current.groups.map(group => group.category)).toEqual([
            "Ramadan",
            "Brick Pizzas",
            "Combo Deals",
            "Pizzas",
            "Pizzas",
            "Sides",
            "Beverages",
            "Wraps",
        ]);
        expect(ids(result.current).slice(3, 5)).toEqual([4, 2]);
    });

    it("puts a category missing from the order last", async () => {
        mockFetchMenuItems.mockResolvedValue([summary(1, "Desserts", 1), summary(2, "Ramadan", 1), summary(3, "Pizzas", 1)]);

        const { result } = await renderLoaded();

        expect(ids(result.current)).toEqual([2, 3, 1]);
    });

    it("sorts the list again when the order changes, without reading it again", async () => {
        mockFetchMenuItems.mockResolvedValue([summary(1, "Wraps", 1), summary(2, "Ramadan", 1), summary(3, "Pizzas", 1)]);
        const view = renderHook(({ order }: { order: readonly string[] }) => useMenuItems(order), { initialProps: { order: ORDER } });
        act(() => view.result.current.ensureLoaded());
        await waitFor(() => expect(view.result.current.status).toBe("ready"));
        expect(ids(view.result.current)).toEqual([2, 3, 1]);

        view.rerender({ order: ["Wraps", ...ORDER.filter(category => category !== "Wraps")] });

        expect(ids(view.result.current)).toEqual([1, 2, 3]);
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("keeps groups of equal position in the order the server gave them", async () => {
        mockFetchMenuItems.mockResolvedValue([summary(5, "Sides", 1), summary(4, "Sides", 1), summary(6, "Sides", 1)]);

        const { result } = await renderLoaded();

        expect(ids(result.current)).toEqual([5, 4, 6]);
    });
});

describe("useMenuItems: failures", () => {
    it("reports a failed first read, with the server's words, and no rows", async () => {
        mockFetchMenuItems.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = renderHook(() => useMenuItems(ORDER));

        act(() => result.current.ensureLoaded());

        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error).toBe("Request failed (HTTP 500)");
        expect(result.current.groups).toEqual([]);
    });

    it("words a failure that carries no message in our own words", async () => {
        mockFetchMenuItems.mockRejectedValue(new Error(""));
        const { result } = renderHook(() => useMenuItems(ORDER));

        act(() => result.current.ensureLoaded());

        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error).toBe("Request failed");
    });

    it("ignores the failure of a read that a newer read has since replaced", async () => {
        const earlier = deferred<MenuItemGroupSummaryTO[]>();
        const newer = deferred<MenuItemGroupSummaryTO[]>();
        mockFetchMenuItems.mockReturnValueOnce(earlier.promise).mockReturnValueOnce(newer.promise);
        const { result } = renderHook(() => useMenuItems(ORDER));
        act(() => result.current.ensureLoaded());
        act(() => {
            void result.current.reload();
        });

        await act(async () => {
            newer.resolve([MARGHERITA]);
            await newer.promise;
        });
        await act(async () => {
            earlier.reject(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
            await earlier.promise.catch(() => undefined);
        });

        expect(result.current.status).toBe("ready");
        expect(result.current.error).toBeNull();
        expect(ids(result.current)).toEqual([10]);
    });

    it("keeps the rows on screen when a later read fails, and recovers on the next one", async () => {
        const { result } = await renderLoaded();
        mockFetchMenuItems.mockRejectedValueOnce(new MenuAdminApiError(502, null, "Request failed (HTTP 502)"));

        await act(async () => {
            await result.current.reload();
        });

        expect(result.current.status).toBe("error");
        expect(result.current.error).toBe("Request failed (HTTP 502)");
        expect(ids(result.current)).toEqual([10, 11, 30, 20]);
        await act(async () => {
            await result.current.reload();
        });
        expect(result.current.status).toBe("ready");
        expect(result.current.error).toBeNull();
    });
});

describe("useMenuItems: reading again", () => {
    it("keeps the rows on screen while a reload is out", async () => {
        const { result } = await renderLoaded();
        const pending = deferred<MenuItemGroupSummaryTO[]>();
        mockFetchMenuItems.mockReturnValue(pending.promise);

        act(() => {
            void result.current.reload();
        });

        expect(result.current.status).toBe("loading");
        expect(ids(result.current)).toEqual([10, 11, 30, 20]);
        await act(async () => {
            pending.resolve([MARGHERITA]);
            await pending.promise;
        });
        expect(ids(result.current)).toEqual([10]);
    });

    it("reads with archived groups when they are shown, and without them when they are hidden again", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(ids(result.current)).toContain(31));

        expect(mockFetchMenuItems).toHaveBeenLastCalledWith({ includeArchived: true });
        expect(result.current.includeArchived).toBe(true);
        act(() => result.current.setIncludeArchived(false));
        await waitFor(() => expect(ids(result.current)).not.toContain(31));
        expect(mockFetchMenuItems).toHaveBeenLastCalledWith({ includeArchived: false });
    });

    it("keeps the rows on screen while the archived groups are read", async () => {
        const { result } = await renderLoaded();
        mockFetchMenuItems.mockReturnValue(new Promise(() => undefined));

        act(() => result.current.setIncludeArchived(true));

        expect(result.current.status).toBe("loading");
        expect(ids(result.current)).toEqual([10, 11, 30, 20]);
    });

    it("does not read again when the switch is set to what it already is", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.setIncludeArchived(false));

        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("lets only the latest answer land when the switch is flipped twice quickly", async () => {
        const { result } = await renderLoaded();
        const withArchived = deferred<MenuItemGroupSummaryTO[]>();
        const without = deferred<MenuItemGroupSummaryTO[]>();
        mockFetchMenuItems.mockReturnValueOnce(withArchived.promise).mockReturnValueOnce(without.promise);

        act(() => result.current.setIncludeArchived(true));
        act(() => result.current.setIncludeArchived(false));
        await act(async () => {
            without.resolve([MARGHERITA]);
            await without.promise;
        });
        await act(async () => {
            withArchived.resolve([...LIVE, OLD_FRIES]);
            await withArchived.promise;
        });

        expect(ids(result.current)).toEqual([10]);
        expect(result.current.includeArchived).toBe(false);
        expect(result.current.status).toBe("ready");
    });
});

describe("useMenuItems: reorder", () => {
    it("sends the category and the ids in the wanted order", async () => {
        mockReorderMenuItems.mockResolvedValue([PEPPERONI, MARGHERITA]);
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.reorder("Pizzas", [11, 10]);
        });

        expect(mockReorderMenuItems).toHaveBeenCalledTimes(1);
        expect(mockReorderMenuItems).toHaveBeenCalledWith({ category: "Pizzas", groupIds: [11, 10] });
    });

    it("replaces the rows of that category with the answer and touches no other category", async () => {
        mockReorderMenuItems.mockResolvedValue([{ ...PEPPERONI, position: 1 }, { ...MARGHERITA, position: 2 }]);
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.reorder("Pizzas", [11, 10]);
        });

        expect(ids(result.current)).toEqual([11, 10, 30, 20]);
        expect(result.current.groups.find(group => group.groupId === 20)).toBe(COLA);
        expect(result.current.groups.find(group => group.groupId === 30)).toBe(FRIES);
    });

    it("rejects with the server's refusal and leaves the rows as they were", async () => {
        const refusal = new MenuAdminApiError(500, null, "Request failed (HTTP 500)");
        mockReorderMenuItems.mockRejectedValue(refusal);
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(result.current.reorder("Pizzas", [11, 10])).rejects.toBe(refusal);
        });

        expect(ids(result.current)).toEqual([10, 11, 30, 20]);
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("reads the list again when the server says it is not the category's live list (STALE_LIST), and still rejects", async () => {
        const refusal = new MenuAdminApiError(409, "STALE_LIST", "The list changed");
        mockReorderMenuItems.mockRejectedValue(refusal);
        const { result } = await renderLoaded();
        mockFetchMenuItems.mockResolvedValue([MARGHERITA, PEPPERONI, summary(12, "Pizzas", 3, "Hawaiian"), COLA, FRIES]);

        await act(async () => {
            await expect(result.current.reorder("Pizzas", [11, 10])).rejects.toBe(refusal);
        });

        await waitFor(() => expect(ids(result.current)).toEqual([10, 11, 12, 30, 20]));
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(2);
    });

    it("reorders a custom category by its exact name, and keeps it in its place in the order", async () => {
        const wrapA = summary(40, "Wraps", 1, "Chicken Wrap");
        const wrapB = summary(41, "Wraps", 2, "Falafel Wrap");
        mockFetchMenuItems.mockResolvedValue([...LIVE, wrapA, wrapB]);
        mockReorderMenuItems.mockResolvedValue([{ ...wrapB, position: 1 }, { ...wrapA, position: 2 }]);
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.reorder("Wraps", [41, 40]);
        });

        expect(mockReorderMenuItems).toHaveBeenCalledWith({ category: "Wraps", groupIds: [41, 40] });
        expect(ids(result.current)).toEqual([10, 11, 30, 20, 41, 40]);
    });
});

describe("useMenuItems: applySaved", () => {
    it("replaces the row of a group that was saved, with the summary fields of the answer", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.applySaved(makeGroup({ groupId: 11, category: "Pizzas", name: "Pepperoni Deluxe", position: 2, bestSeller: false })));

        const row = result.current.groups.find(group => group.groupId === 11);
        expect(row).toMatchObject({ name: "Pepperoni Deluxe", bestSeller: false });
        expect(ids(result.current)).toEqual([10, 11, 30, 20]);
    });

    it("keeps the recipes, descriptions and branch details out of the list", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.applySaved(makeGroup({ groupId: 11, category: "Pizzas", position: 2 })));

        const row = result.current.groups.find(group => group.groupId === 11);
        expect(row).toBeDefined();
        expect(row).not.toHaveProperty("description");
        expect(row).not.toHaveProperty("branches");
        expect(row).not.toHaveProperty("warnings");
        expect(row?.sizes[0]).not.toHaveProperty("recipe");
        expect(Object.keys(row?.sizes[0] ?? {}).sort()).toEqual(["cost", "keetaPrice", "menuItemId", "price", "size"]);
    });

    it("appends a group that was created, in its category by position", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.applySaved(makeGroup({ groupId: 12, category: "Pizzas", name: "Hawaiian", position: 3 })));

        expect(ids(result.current)).toEqual([10, 11, 12, 30, 20]);
    });

    it("puts a created group ahead of the others when its position is first", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.applySaved(makeGroup({ groupId: 12, category: "Sides", name: "Wings", position: 0 })));

        expect(ids(result.current)).toEqual([10, 11, 12, 30, 20]);
    });

    it("moves a group whose position changed", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.applySaved(makeGroup({ groupId: 11, category: "Pizzas", name: "Pepperoni", position: 0 })));

        expect(ids(result.current)).toEqual([11, 10, 30, 20]);
    });

    it("takes an archived group out of a list that hides archived groups", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.applySaved(makeGroup({ groupId: 11, category: "Pizzas", name: "Pepperoni", position: 2, archived: true })));

        expect(ids(result.current)).toEqual([10, 30, 20]);
    });

    it("keeps an archived group in a list that shows archived groups, with its flag", async () => {
        const { result } = await renderLoaded();
        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(ids(result.current)).toContain(31));

        act(() => result.current.applySaved(makeGroup({ groupId: 11, category: "Pizzas", name: "Pepperoni", position: 2, archived: true })));

        expect(result.current.groups.find(group => group.groupId === 11)?.archived).toBe(true);
        expect(ids(result.current)).toEqual([10, 11, 30, 31, 20]);
    });

    it("brings a restored group back into the list", async () => {
        const { result } = await renderLoaded();
        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(ids(result.current)).toContain(31));

        act(() => result.current.applySaved(makeGroup({ groupId: 31, category: "Sides", name: "Old Fries", position: 2, archived: false })));

        expect(result.current.groups.find(group => group.groupId === 31)?.archived).toBe(false);
    });

    it("keeps the cost totals of each size, which the list shows as food cost", async () => {
        const { result } = await renderLoaded();
        const group = makeGroup({ groupId: 12, category: "Sides", name: "Wings", position: 3, sizes: [makeSizeDetail({ menuItemId: 121, size: null })] });

        act(() => result.current.applySaved(group));

        const row = result.current.groups.find(candidate => candidate.groupId === 12);
        expect(row?.sizes[0].cost).toEqual(group.sizes[0].cost);
    });
});
