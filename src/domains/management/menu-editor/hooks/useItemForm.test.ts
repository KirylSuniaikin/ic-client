import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { createElement } from "react";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useItemForm } from "./useItemForm";
import type { ItemWriteKind, UseItemFormResult } from "./useItemForm";
import { IngredientStoreProvider, useIngredientStore } from "../context/IngredientStoreContext";
import {
    archiveMenuItem,
    createMenuItem,
    fetchIngredients,
    fetchMenuItem,
    restoreMenuItem,
    updateMenuItem,
    uploadMenuPhoto,
} from "../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../types";
import type { ItemGroupSaveRequest, MenuItemGroupTO } from "../types";
import type { MenuCategory } from "../utils/menuRules";
import { makeGroup, makeIngredient, makeMenuPhoto, makeSizeDetail } from "../menuEditorFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");

const mockFetch = jest.mocked(fetchMenuItem);
const mockCreate = jest.mocked(createMenuItem);
const mockUpdate = jest.mocked(updateMenuItem);
const mockArchive = jest.mocked(archiveMenuItem);
const mockRestore = jest.mocked(restoreMenuItem);
const mockUpload = jest.mocked(uploadMenuPhoto);
const mockFetchIngredients = jest.mocked(fetchIngredients);

// The form reads the shared ingredient store (to keep it fresh after a save), so it needs the provider above it.
function Providers({ children }: { children: ReactNode }) {
    return createElement(IngredientStoreProvider, null, children);
}

const STORED = makeGroup();
const ARCHIVED = makeGroup({ groupId: 13, archived: true, visibleBranchIds: [] });
const LOCKED = makeGroup({ groupId: 12, name: "Margherita", nameLocked: true, archivable: false });

/** What the server answers to the create of the Truffle Pizza the tests type in. */
const CREATED = makeGroup({
    groupId: 77,
    name: "Truffle Pizza",
    nameAr: null,
    description: null,
    bestSeller: false,
    position: 9,
    visibleBranchIds: [],
    sizes: [
        makeSizeDetail({ menuItemId: 771, size: "S", price: 3.5, keetaPrice: 3.9, recipe: [] }),
        makeSizeDetail({ menuItemId: 772, size: "M", price: 4.5, keetaPrice: 4.95, recipe: [] }),
        makeSizeDetail({ menuItemId: 773, size: "L", price: 5.5, keetaPrice: 5.99, recipe: [] }),
    ],
    branches: [],
    warnings: [{ code: "KEETA_PENDING", message: "Keeta picks this item up at the next sync." }],
});

interface Options {
    groupId?: number | null;
    initialCategory?: MenuCategory;
}

function setup({ groupId = null, initialCategory = "Pizzas" }: Options = {}) {
    const onSaved = jest.fn<void, [MenuItemGroupTO, ItemWriteKind]>();
    const onArchived = jest.fn<void, []>();
    const view = renderHook(() => useItemForm({ groupId, initialCategory, onSaved, onArchived }), { wrapper: Providers });
    return { ...view, onSaved, onArchived };
}

/** A form that can be pointed at another group after it mounted, as when the editor is reused for the next item. */
function setupRepointable(firstGroupId: number) {
    const onSaved = jest.fn<void, [MenuItemGroupTO, ItemWriteKind]>();
    const onArchived = jest.fn<void, []>();
    const view = renderHook(
        ({ groupId }: { groupId: number }) => useItemForm({ groupId, initialCategory: "Pizzas", onSaved, onArchived }),
        { initialProps: { groupId: firstGroupId }, wrapper: Providers }
    );
    return { ...view, onSaved, onArchived };
}

async function setupLoaded(groupId = 10): Promise<ReturnType<typeof setup>> {
    const view = setup({ groupId });
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    return view;
}

function fillNewPizza(form: { current: UseItemFormResult }): void {
    act(() => {
        form.current.setField("name", "  Truffle   Pizza ");
        form.current.setSizeField("S", "price", "3,5");
        form.current.setSizeField("S", "keetaPrice", "3.9");
        form.current.setSizeField("M", "price", "4.5");
        form.current.setSizeField("M", "keetaPrice", "4.950");
        form.current.setSizeField("L", "price", "5.5");
        form.current.setSizeField("L", "keetaPrice", "5.99");
    });
}

async function submit(form: { current: UseItemFormResult }): Promise<void> {
    await act(async () => {
        await form.current.submit();
    });
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (failure: unknown) => void } {
    let resolve: (value: T) => void = () => undefined;
    let reject: (failure: unknown) => void = () => undefined;
    const promise = new Promise<T>((settle, fail) => {
        resolve = settle;
        reject = fail;
    });
    return { promise, resolve, reject };
}

function bodyOf(call: number, mock: typeof mockCreate): ItemGroupSaveRequest {
    return mock.mock.calls[call][0];
}

const MOZZARELLA = makeIngredient({ id: 7, name: "Mozzarella" });
const PEPPERONI_INGREDIENT = makeIngredient({ id: 8, name: "Pepperoni", defaultDeletable: true });
const OLIVES = makeIngredient({ id: 9, name: "Olives", unit: "PIECES", label: "Black olives", defaultDeletable: true });

/** The form and the ingredient store it keeps fresh, in one render, for what a save does to the store. */
function setupWithStore({ groupId = null, initialCategory = "Pizzas" }: Options = {}) {
    const onSaved = jest.fn<void, [MenuItemGroupTO, ItemWriteKind]>();
    const onArchived = jest.fn<void, []>();
    const view = renderHook(
        () => ({ form: useItemForm({ groupId, initialCategory, onSaved, onArchived }), store: useIngredientStore() }),
        { wrapper: Providers }
    );
    return { ...view, onSaved, onArchived };
}

/** A line of the Pepperoni pizza's recipe as the update body carries it: shown to customers, removable or not. */
function recipeLine(componentId: number, amount: number, deletable: boolean) {
    return { componentId, amount, deletable, showToCustomer: true };
}

beforeEach(() => {
    mockFetch.mockImplementation(async groupId => {
        if (groupId === 12) return LOCKED;
        if (groupId === 13) return ARCHIVED;
        return STORED;
    });
    mockCreate.mockResolvedValue(CREATED);
    mockUpdate.mockImplementation(async (groupId, request) => makeGroup({ groupId, name: request.name }));
    mockArchive.mockImplementation(async groupId => makeGroup({ groupId, archived: true, visibleBranchIds: [] }));
    mockRestore.mockImplementation(async groupId => makeGroup({ groupId, archived: false, visibleBranchIds: [] }));
    mockUpload.mockResolvedValue(makeMenuPhoto({ id: 41, warnings: ["Smaller than 600 × 450"] }));
    mockFetchIngredients.mockResolvedValue([MOZZARELLA, PEPPERONI_INGREDIENT]);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("useItemForm: reading a stored item", () => {
    it("reads the group once and shows its form, clean", async () => {
        const { result } = setup({ groupId: 10 });
        expect(result.current.loading).toBe(true);

        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch).toHaveBeenCalledWith(10);
        expect(result.current.group).toBe(STORED);
        expect(result.current.loadError).toBeNull();
        expect(result.current.draft).toMatchObject({ name: "Pepperoni", category: "Pizzas", visibleBranchIds: ["branch-a"] });
        expect(result.current.dirty).toBe(false);
        expect(result.current.readOnly).toBe(false);
    });

    it("reports a failed read with the server's words and recovers on Retry", async () => {
        mockFetch.mockRejectedValueOnce(new MenuAdminApiError(404, null, "No such item"));
        const { result } = setup({ groupId: 10 });

        await waitFor(() => expect(result.current.loadError).toBe("No such item"));
        expect(result.current.loading).toBe(false);
        expect(result.current.group).toBeNull();

        act(() => result.current.retryLoad());
        expect(result.current.loading).toBe(true);
        await waitFor(() => expect(result.current.group).toBe(STORED));
        expect(result.current.loadError).toBeNull();
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("does not save onto a group it could not read", async () => {
        mockFetch.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = setup({ groupId: 10 });
        await waitFor(() => expect(result.current.loadError).not.toBeNull());

        await submit(result);

        expect(mockCreate).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("shows the item it was last pointed at when the read of an earlier one answers late", async () => {
        const earlier = deferred<MenuItemGroupTO>();
        mockFetch.mockReturnValueOnce(earlier.promise);
        const { result, rerender } = setupRepointable(10);

        rerender({ groupId: 12 });
        await waitFor(() => expect(result.current.group).toBe(LOCKED));
        await act(async () => {
            earlier.resolve(STORED);
            await earlier.promise;
        });

        expect(result.current.group).toBe(LOCKED);
        expect(result.current.draft.name).toBe("Margherita");
        expect(result.current.loading).toBe(false);
        expect(result.current.dirty).toBe(false);
    });

    it("ignores the failure of a read it has since moved on from", async () => {
        const earlier = deferred<MenuItemGroupTO>();
        mockFetch.mockReturnValueOnce(earlier.promise);
        const { result, rerender } = setupRepointable(10);

        rerender({ groupId: 12 });
        await waitFor(() => expect(result.current.group).toBe(LOCKED));
        await act(async () => {
            earlier.reject(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
            await earlier.promise.catch(() => undefined);
        });

        expect(result.current.loadError).toBeNull();
        expect(result.current.group).toBe(LOCKED);
        expect(result.current.loading).toBe(false);
    });

    it("marks an archived group read-only and sends nothing when Save is pressed", async () => {
        const { result } = await setupLoaded(13);

        expect(result.current.readOnly).toBe(true);
        await submit(result);

        expect(mockUpdate).not.toHaveBeenCalled();
    });
});

describe("useItemForm: a new item", () => {
    it("reads nothing, starts in the category it was given, empty and clean", () => {
        const { result } = setup({ initialCategory: "Sides" });

        expect(result.current.loading).toBe(false);
        expect(result.current.group).toBeNull();
        expect(mockFetch).not.toHaveBeenCalled();
        expect(result.current.draft).toMatchObject({ category: "Sides", name: "", visibleBranchIds: [] });
        expect(result.current.draft.sizes.map(row => row.key)).toEqual(["single"]);
        expect(result.current.dirty).toBe(false);
    });

    it("rebuilds the sizes when the category is changed", () => {
        const { result } = setup();

        act(() => result.current.setCategory("Beverages"));

        expect(result.current.draft.category).toBe("Beverages");
        expect(result.current.draft.sizes.map(row => row.key)).toEqual(["single"]);
        expect(result.current.dirty).toBe(true);
    });

    it("sends the exact create body once the owner has typed the item in", async () => {
        const { result } = setup();
        fillNewPizza(result);
        act(() => {
            result.current.setField("nameAr", " بيتزا ترافل ");
            result.current.setField("bestSeller", true);
        });

        await submit(result);

        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(bodyOf(0, mockCreate)).toEqual({
            category: "Pizzas",
            name: "Truffle Pizza",
            nameAr: "بيتزا ترافل",
            description: null,
            descriptionAr: null,
            bestSeller: true,
            photoId: null,
            clearPhoto: false,
            sizes: [
                { menuItemId: null, size: "S", price: 3.5, keetaPrice: 3.9, recipe: [] },
                { menuItemId: null, size: "M", price: 4.5, keetaPrice: 4.95, recipe: [] },
                { menuItemId: null, size: "L", price: 5.5, keetaPrice: 5.99, recipe: [] },
            ],
            visibleBranchIds: [],
            onKeeta: true,
        });
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("sends no request when the form has errors, and shows them once Save was pressed", async () => {
        const { result } = setup();
        expect(result.current.attempted).toBe(false);

        await submit(result);

        expect(mockCreate).not.toHaveBeenCalled();
        expect(result.current.attempted).toBe(true);
        expect(result.current.errors.name).toBe("required");
        expect(result.current.errors.sizes.S?.price).toBe("required");
        expect(result.current.submitting).toBe(false);
    });

    it("sends the request once the errors are fixed", async () => {
        const { result } = setup();
        await submit(result);
        fillNewPizza(result);

        await submit(result);

        expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it("keeps editing the group it created, without reading it back", async () => {
        const { result, onSaved } = setup();
        fillNewPizza(result);

        await submit(result);

        expect(mockFetch).not.toHaveBeenCalled();
        expect(result.current.group).toBe(CREATED);
        expect(onSaved).toHaveBeenCalledTimes(1);
        expect(onSaved).toHaveBeenCalledWith(CREATED, "created");
        expect(result.current.draft.sizes.map(row => row.menuItemId)).toEqual([771, 772, 773]);
        expect(result.current.dirty).toBe(false);
        expect(result.current.attempted).toBe(false);
        expect(result.current.submitting).toBe(false);
    });

    it("says it was created, and shows what the server remarked", async () => {
        const { result } = setup();
        fillNewPizza(result);

        await submit(result);

        expect(result.current.notice).toBe("created");
        expect(result.current.warnings).toEqual([{ code: "KEETA_PENDING", message: "Keeta picks this item up at the next sync." }]);
    });

    it("saves the next Save as an update of the group it created, with the new row ids", async () => {
        mockUpdate.mockResolvedValue(makeGroup({ groupId: 77, name: "Truffle Pizza", visibleBranchIds: ["branch-a"] }));
        const { result, onSaved } = setup();
        fillNewPizza(result);
        await submit(result);
        act(() => {
            result.current.setSizeField("M", "price", "4.6");
            result.current.toggleBranch("branch-a", true);
        });

        await submit(result);

        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockUpdate.mock.calls[0][0]).toBe(77);
        const body = mockUpdate.mock.calls[0][1];
        expect(body.sizes.map(row => [row.menuItemId, row.price])).toEqual([[771, 3.5], [772, 4.6], [773, 5.5]]);
        expect(body.visibleBranchIds).toEqual(["branch-a"]);
        expect(onSaved).toHaveBeenLastCalledWith(expect.objectContaining({ groupId: 77 }), "updated");
    });

    it("says Saved. for the next save, which is an update, and withdraws the earlier Created.", async () => {
        mockUpdate.mockResolvedValue(makeGroup({ groupId: 77, name: "Truffle Pizza", visibleBranchIds: ["branch-a"] }));
        const { result } = setup();
        fillNewPizza(result);
        await submit(result);
        expect(result.current.notice).toBe("created");
        act(() => result.current.toggleBranch("branch-a", true));

        await submit(result);

        expect(result.current.notice).toBe("saved");
    });

    it("keeps the category it was created in, since the category is fixed once the item exists", async () => {
        const { result } = setup();
        fillNewPizza(result);
        await submit(result);

        act(() => result.current.setCategory("Sides"));

        expect(result.current.draft.category).toBe("Pizzas");
        expect(result.current.draft.sizes.map(row => row.key)).toEqual(["S", "M", "L"]);
        expect(result.current.dirty).toBe(false);
    });

    it("shows only what the latest write remarked on", async () => {
        mockUpdate.mockResolvedValue(makeGroup({ groupId: 77, name: "Truffle Pizza", warnings: [] }));
        const { result } = setup();
        fillNewPizza(result);
        await submit(result);
        expect(result.current.warnings).toHaveLength(1);
        act(() => result.current.setField("description", "Black truffle"));

        await submit(result);

        expect(result.current.warnings).toEqual([]);
    });

    it("sends the item hidden even when a branch was switched on before it existed", async () => {
        const { result } = setup();
        fillNewPizza(result);
        act(() => result.current.toggleBranch("branch-a", true));

        await submit(result);

        expect(bodyOf(0, mockCreate).visibleBranchIds).toEqual([]);
    });

    it("ignores a second Save while the first is in flight", async () => {
        const pending = deferred<MenuItemGroupTO>();
        mockCreate.mockReturnValue(pending.promise);
        const { result } = setup();
        fillNewPizza(result);

        let first: Promise<void> = Promise.resolve();
        act(() => {
            first = result.current.submit();
        });
        expect(result.current.submitting).toBe(true);
        await submit(result);
        await act(async () => {
            pending.resolve(CREATED);
            await first;
        });

        expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it("puts a taken name on the name field, not in the general error, and clears it when the name is edited", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An item called Truffle Pizza already exists"));
        const { result, onSaved } = setup();
        fillNewPizza(result);

        await submit(result);

        expect(result.current.nameServerError).toBe("An item called Truffle Pizza already exists");
        expect(result.current.submitError).toBeNull();
        expect(result.current.submitting).toBe(false);
        expect(onSaved).not.toHaveBeenCalled();
        act(() => result.current.setField("name", "Truffle Pizza 2"));
        expect(result.current.nameServerError).toBeNull();
    });

    it("shows any other refusal in the general error and stays dirty and unsaved", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "Pizzas need S, M and L"));
        const { result, onSaved } = setup();
        fillNewPizza(result);

        await submit(result);

        expect(result.current.submitError).toBe("Pizzas need S, M and L");
        expect(result.current.nameServerError).toBeNull();
        expect(result.current.dirty).toBe(true);
        expect(result.current.group).toBeNull();
        expect(onSaved).not.toHaveBeenCalled();
    });

    it("clears the earlier refusal when it tries again", async () => {
        mockCreate.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = setup();
        fillNewPizza(result);
        await submit(result);
        expect(result.current.submitError).toBe("Request failed (HTTP 500)");

        await submit(result);

        expect(result.current.submitError).toBeNull();
        expect(result.current.group).toBe(CREATED);
    });

    it("tells the list about a create that finished after the editor was closed", async () => {
        const pending = deferred<MenuItemGroupTO>();
        mockCreate.mockReturnValue(pending.promise);
        const { result, onSaved, unmount } = setup();
        fillNewPizza(result);
        let saving: Promise<void> = Promise.resolve();
        act(() => {
            saving = result.current.submit();
        });

        unmount();
        await act(async () => {
            pending.resolve(CREATED);
            await saving;
        });

        expect(onSaved).toHaveBeenCalledWith(CREATED, "created");
    });

    it("shows the created notice only while the form is as it was saved", async () => {
        const { result } = setup();
        fillNewPizza(result);
        await submit(result);
        expect(result.current.notice).toBe("created");

        act(() => result.current.setField("description", "Black truffle"));
        expect(result.current.notice).toBeNull();

        act(() => result.current.setField("description", ""));
        expect(result.current.notice).toBe("created");
    });
});

describe("useItemForm: a stored item", () => {
    it("sends the exact update body with the recipe it read and the branches it has", async () => {
        const { result, onSaved } = await setupLoaded();
        act(() => result.current.setSizeField("M", "price", "4.6"));

        await submit(result);

        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockUpdate.mock.calls[0][0]).toBe(10);
        expect(mockUpdate.mock.calls[0][1]).toEqual({
            category: "Pizzas",
            name: "Pepperoni",
            nameAr: "بيبروني",
            description: "Beef pepperoni and mozzarella",
            descriptionAr: null,
            bestSeller: true,
            photoId: null,
            clearPhoto: false,
            sizes: [
                { menuItemId: 101, size: "S", price: 3.5, keetaPrice: 3.9, recipe: [recipeLine(7, 90, false), recipeLine(8, 40, true)] },
                { menuItemId: 102, size: "M", price: 4.6, keetaPrice: 4.95, recipe: [recipeLine(7, 120, false), recipeLine(8, 55, true)] },
                { menuItemId: 103, size: "L", price: 5.5, keetaPrice: 5.99, recipe: [recipeLine(7, 160, false), recipeLine(8, 75, true)] },
            ],
            visibleBranchIds: ["branch-a"],
            onKeeta: true,
        });
        expect(mockCreate).not.toHaveBeenCalled();
        expect(onSaved).toHaveBeenCalledTimes(1);
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ groupId: 10 }), "updated");
    });

    it("re-bases on the server's answer: clean again, saying Saved, with its warnings", async () => {
        const answer = makeGroup({ name: "Pepperoni Deluxe", warnings: [{ code: "RENAMED", message: "Renamed on 12 past orders." }] });
        mockUpdate.mockResolvedValue(answer);
        const { result } = await setupLoaded();
        act(() => result.current.setField("name", "Pepperoni Deluxe"));
        expect(result.current.dirty).toBe(true);

        await submit(result);

        expect(result.current.group).toBe(answer);
        expect(result.current.draft.name).toBe("Pepperoni Deluxe");
        expect(result.current.dirty).toBe(false);
        expect(result.current.notice).toBe("saved");
        expect(result.current.warnings).toEqual([{ code: "RENAMED", message: "Renamed on 12 past orders." }]);
        expect(result.current.renamed).toBe(false);
    });

    it("notices a changed name until it is typed back", async () => {
        const { result } = await setupLoaded();
        expect(result.current.renamed).toBe(false);

        act(() => result.current.setField("name", "Pepperoni X"));
        expect(result.current.renamed).toBe(true);

        act(() => result.current.setField("name", "Pepperoni"));
        expect(result.current.renamed).toBe(false);
    });

    it("leaves the name of a locked group alone", async () => {
        const { result } = await setupLoaded(12);

        act(() => result.current.setField("name", "Margarita"));

        expect(result.current.draft.name).toBe("Margherita");
        expect(result.current.renamed).toBe(false);
        expect(result.current.dirty).toBe(false);
    });

    it("sends the branches that are switched on, sorted, after the owner toggled them", async () => {
        const { result } = await setupLoaded();

        act(() => {
            result.current.toggleBranch("branch-b", true);
            result.current.toggleBranch("branch-a", false);
            result.current.toggleBranch("branch-a", true);
        });
        await submit(result);

        expect(mockUpdate.mock.calls[0][1].visibleBranchIds).toEqual(["branch-a", "branch-b"]);
    });

    it("does not change the category of a stored item", async () => {
        const { result } = await setupLoaded();

        act(() => result.current.setCategory("Sides"));

        expect(result.current.draft.category).toBe("Pizzas");
        expect(result.current.dirty).toBe(false);
    });

    it("shows a refusal of the save at the top and keeps the edits", async () => {
        mockUpdate.mockRejectedValue(new MenuAdminApiError(409, "ARCHIVED", "This item was archived elsewhere"));
        const { result, onSaved } = await setupLoaded();
        act(() => result.current.setField("description", "Spicy"));

        await submit(result);

        expect(result.current.submitError).toBe("This item was archived elsewhere");
        expect(result.current.draft.description).toBe("Spicy");
        expect(result.current.dirty).toBe(true);
        expect(onSaved).not.toHaveBeenCalled();
    });

    it("blocks a Save whose price is not a figure", async () => {
        const { result } = await setupLoaded();
        act(() => result.current.setSizeField("S", "price", "abc"));

        await submit(result);

        expect(mockUpdate).not.toHaveBeenCalled();
        expect(result.current.errors.sizes.S?.price).toBe("notNumber");
    });

    it("blocks a Save that empties a Keeta price the item already has, since the server would read it as leave it", async () => {
        const { result } = await setupLoaded();
        act(() => result.current.setSizeField("S", "keetaPrice", ""));

        await submit(result);

        expect(mockUpdate).not.toHaveBeenCalled();
        expect(result.current.attempted).toBe(true);
        expect(result.current.errors.sizes.S?.keetaPrice).toBe("required");
    });

    it("saves an item that never had a Keeta price without one, sending null", async () => {
        mockFetch.mockResolvedValue(
            makeGroup({ sizes: [makeSizeDetail({ menuItemId: 101, size: "S", keetaPrice: null }), makeGroup().sizes[1], makeGroup().sizes[2]] })
        );
        const { result } = await setupLoaded();
        act(() => result.current.setField("description", "Spicy"));

        await submit(result);

        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockUpdate.mock.calls[0][1].sizes[0].keetaPrice).toBeNull();
    });

    it("leaves the name of a locked group as it is stored in the body, whatever was tried", async () => {
        const { result } = await setupLoaded(12);
        act(() => {
            result.current.setField("name", "Margarita");
            result.current.setField("description", "Classic");
        });

        await submit(result);

        expect(mockUpdate.mock.calls[0][1].name).toBe("Margherita");
    });
});

describe("useItemForm: archive and restore", () => {
    it("asks first, and cancelling sends nothing", async () => {
        const { result } = await setupLoaded();

        act(() => result.current.askArchive());
        expect(result.current.confirming).toBe("archive");
        act(() => result.current.cancelConfirm());

        expect(result.current.confirming).toBeNull();
        expect(mockArchive).not.toHaveBeenCalled();
    });

    it("archives, reports the write to the list and then asks the editor to close", async () => {
        const { result, onSaved, onArchived } = await setupLoaded();
        act(() => result.current.askArchive());

        await act(async () => {
            await result.current.confirmAction();
        });

        expect(mockArchive).toHaveBeenCalledWith(10);
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ groupId: 10, archived: true }), "archived");
        expect(onArchived).toHaveBeenCalledTimes(1);
        expect(onSaved.mock.invocationCallOrder[0]).toBeLessThan(onArchived.mock.invocationCallOrder[0]);
    });

    it("keeps the confirm open with the server's refusal when the archive is refused", async () => {
        mockArchive.mockRejectedValue(new MenuAdminApiError(409, "NOT_ARCHIVABLE", "Combos cannot be archived"));
        const { result, onSaved, onArchived } = await setupLoaded();
        act(() => result.current.askArchive());

        await act(async () => {
            await result.current.confirmAction();
        });

        expect(result.current.confirming).toBe("archive");
        expect(result.current.actionError).toBe("Combos cannot be archived");
        expect(result.current.submitting).toBe(false);
        expect(onSaved).not.toHaveBeenCalled();
        expect(onArchived).not.toHaveBeenCalled();
    });

    it("clears the refusal when the confirm is asked again", async () => {
        mockArchive.mockRejectedValueOnce(new MenuAdminApiError(409, "NOT_ARCHIVABLE", "Combos cannot be archived"));
        const { result } = await setupLoaded();
        act(() => result.current.askArchive());
        await act(async () => {
            await result.current.confirmAction();
        });

        act(() => result.current.cancelConfirm());
        act(() => result.current.askArchive());

        expect(result.current.actionError).toBeNull();
    });

    it("restores an archived group, keeps the editor open and re-bases on the answer", async () => {
        const { result, onSaved, onArchived } = await setupLoaded(13);
        expect(result.current.readOnly).toBe(true);
        act(() => result.current.askRestore());
        expect(result.current.confirming).toBe("restore");

        await act(async () => {
            await result.current.confirmAction();
        });

        expect(mockRestore).toHaveBeenCalledWith(13);
        expect(result.current.group).toEqual(expect.objectContaining({ archived: false }));
        expect(result.current.readOnly).toBe(false);
        expect(result.current.confirming).toBeNull();
        expect(result.current.dirty).toBe(false);
        expect(result.current.notice).toBeNull();
        expect(result.current.submitting).toBe(false);
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ archived: false }), "restored");
        expect(onArchived).not.toHaveBeenCalled();
    });

    it("keeps the confirm open with the server's refusal when the restore is refused, and the group archived", async () => {
        mockRestore.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "Another item now has this name"));
        const { result, onSaved } = await setupLoaded(13);
        act(() => result.current.askRestore());

        await act(async () => {
            await result.current.confirmAction();
        });

        expect(result.current.confirming).toBe("restore");
        expect(result.current.actionError).toBe("Another item now has this name");
        expect(result.current.readOnly).toBe(true);
        expect(result.current.submitting).toBe(false);
        expect(onSaved).not.toHaveBeenCalled();
    });

    it("tells the list about a restore that finished after the editor was closed", async () => {
        const pending = deferred<MenuItemGroupTO>();
        mockRestore.mockReturnValue(pending.promise);
        const { result, onSaved, unmount } = await setupLoaded(13);
        act(() => result.current.askRestore());
        let restoring: Promise<void> = Promise.resolve();
        act(() => {
            restoring = result.current.confirmAction();
        });

        unmount();
        await act(async () => {
            pending.resolve(makeGroup({ groupId: 13, archived: false, visibleBranchIds: [] }));
            await restoring;
        });

        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ groupId: 13, archived: false }), "restored");
    });

    it("can save again once the group is restored", async () => {
        const { result } = await setupLoaded(13);
        act(() => result.current.askRestore());
        await act(async () => {
            await result.current.confirmAction();
        });
        act(() => result.current.setField("description", "Back on"));

        await submit(result);

        expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    it("does nothing when there is nothing to confirm", async () => {
        const { result } = await setupLoaded();

        await act(async () => {
            await result.current.confirmAction();
        });

        expect(mockArchive).not.toHaveBeenCalled();
        expect(mockRestore).not.toHaveBeenCalled();
    });
});

describe("useItemForm: the photo", () => {
    it("uploads at once, returns what the server answered and sends the id with the next save", async () => {
        const { result } = await setupLoaded();
        const file = new File(["jpeg"], "pepperoni.jpg", { type: "image/jpeg" });

        let uploaded: Awaited<ReturnType<UseItemFormResult["uploadPhoto"]>> | null = null;
        await act(async () => {
            uploaded = await result.current.uploadPhoto(file);
        });

        expect(mockUpload).toHaveBeenCalledWith(file);
        expect(uploaded).toEqual(expect.objectContaining({ id: 41, warnings: ["Smaller than 600 × 450"] }));
        expect(result.current.draft.photo).toEqual({ photoId: 41, url: "https://api.example.com/api/public/menu-photos/41.jpg", clear: false });
        expect(result.current.dirty).toBe(true);
        await submit(result);
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: 41, clearPhoto: false });
    });

    it("rejects with the server's refusal and leaves the photo as it was", async () => {
        const refusal = new MenuAdminApiError(400, "PHOTO_HOSTING_OFF", "Photo hosting is off");
        mockUpload.mockRejectedValue(refusal);
        const { result } = await setupLoaded();

        await act(async () => {
            await expect(result.current.uploadPhoto(new File(["x"], "x.jpg"))).rejects.toBe(refusal);
        });

        expect(result.current.draft.photo).toEqual({ photoId: null, url: null, clear: false });
        expect(result.current.dirty).toBe(false);
    });

    it("sends clearPhoto when the photo is removed", async () => {
        const { result } = await setupLoaded();

        act(() => result.current.removePhoto());
        await submit(result);

        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: true });
    });

    it("lets an upload after a removal win, and a removal after an upload win", async () => {
        const { result } = await setupLoaded();

        act(() => result.current.removePhoto());
        await act(async () => {
            await result.current.uploadPhoto(new File(["x"], "x.jpg"));
        });
        expect(result.current.draft.photo).toMatchObject({ photoId: 41, clear: false });

        act(() => result.current.removePhoto());
        expect(result.current.draft.photo).toMatchObject({ photoId: null, clear: true });
    });

    it("is part of what makes the form unsaved", async () => {
        const { result } = await setupLoaded();
        expect(result.current.dirty).toBe(false);

        act(() => result.current.removePhoto());

        expect(result.current.dirty).toBe(true);
    });
});

describe("useItemForm: the recipe", () => {
    it("adds an ingredient as a row with its defaults and no amounts, and the form becomes unsaved", async () => {
        const { result } = await setupLoaded();
        expect(result.current.dirty).toBe(false);

        act(() => result.current.addIngredient(OLIVES));

        expect(result.current.draft.recipe.rows.map(row => row.componentId)).toEqual([7, 8, 9]);
        expect(result.current.draft.recipe.rows[2]).toEqual({
            componentId: 9,
            name: "Olives",
            label: "Black olives",
            unit: "PIECES",
            deletable: true,
            showToCustomer: true,
            amounts: {},
        });
        expect(result.current.dirty).toBe(true);
    });

    it("does not add an ingredient the recipe already has, and the form stays clean", async () => {
        const { result } = await setupLoaded();
        const before = result.current.draft;

        act(() => result.current.addIngredient(MOZZARELLA));

        expect(result.current.draft).toBe(before);
        expect(result.current.dirty).toBe(false);
    });

    it("holds the save of an ingredient with no amount in any size, and shows the row's problem once Save was pressed", async () => {
        const { result } = await setupLoaded();
        act(() => result.current.addIngredient(OLIVES));

        await submit(result);

        expect(mockUpdate).not.toHaveBeenCalled();
        expect(result.current.attempted).toBe(true);
        expect(result.current.errors.recipe.get(9)).toEqual({ empty: true, invalid: [] });
    });

    it("sends the new ingredient in the sizes it was given an amount for, after the rows it joined, once it is filled in", async () => {
        const { result } = await setupLoaded();
        act(() => {
            result.current.addIngredient(OLIVES);
            result.current.commitAmount(9, "M", "12");
        });

        await submit(result);

        expect(mockUpdate).toHaveBeenCalledTimes(1);
        const recipes = mockUpdate.mock.calls[0][1].sizes.map(row => row.recipe);
        expect(recipes[0]).toEqual([recipeLine(7, 90, false), recipeLine(8, 40, true)]);
        expect(recipes[1]).toEqual([recipeLine(7, 120, false), recipeLine(8, 55, true), recipeLine(9, 12, true)]);
        expect(recipes[2]).toEqual([recipeLine(7, 160, false), recipeLine(8, 75, true)]);
    });

    it("takes a removed ingredient out of every size", async () => {
        const { result } = await setupLoaded();

        act(() => result.current.removeIngredient(8));
        await submit(result);

        expect(mockUpdate.mock.calls[0][1].sizes.map(row => row.recipe)).toEqual([
            [recipeLine(7, 90, false)],
            [recipeLine(7, 120, false)],
            [recipeLine(7, 160, false)],
        ]);
    });

    it("commits an amount as the owner typed it, trimmed, a comma read as the decimal point", async () => {
        const { result } = await setupLoaded();

        act(() => result.current.commitAmount(7, "S", " 95,5 "));

        expect(result.current.draft.recipe.rows[0].amounts.S).toBe("95,5");
        await submit(result);
        expect(mockUpdate.mock.calls[0][1].sizes[0].recipe[0]).toEqual(recipeLine(7, 95.5, false));
    });

    it("takes a size out of an ingredient's use when its amount is emptied, in that size only", async () => {
        const { result } = await setupLoaded();

        act(() => result.current.commitAmount(8, "L", ""));
        await submit(result);

        expect(mockUpdate.mock.calls[0][1].sizes.map(row => row.recipe.map(line => line.componentId))).toEqual([[7, 8], [7, 8], [7]]);
    });

    it("blocks a Save whose amount is not a figure above 0 with at most four decimals", async () => {
        const { result } = await setupLoaded();

        for (const text of ["0", "-2", "lots", "1.23456"]) {
            act(() => result.current.commitAmount(7, "S", text));
            await submit(result);
            expect(result.current.errors.recipe.get(7)?.invalid).toEqual(["S"]);
        }

        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("hiding an ingredient also takes away the customer's say in removing it, on every size", async () => {
        const { result } = await setupLoaded();

        act(() => result.current.setShown(8, false));
        await submit(result);

        for (const row of mockUpdate.mock.calls[0][1].sizes) {
            expect(row.recipe[1]).toEqual({ componentId: 8, amount: expect.any(Number), deletable: false, showToCustomer: false });
        }
    });

    it("lets the customer remove a shown ingredient, and ignores the switch while the ingredient is hidden", async () => {
        const { result } = await setupLoaded();

        act(() => result.current.setRemovable(7, true));
        expect(result.current.draft.recipe.rows[0].deletable).toBe(true);

        act(() => {
            result.current.setShown(7, false);
            result.current.setRemovable(7, true);
        });
        expect(result.current.draft.recipe.rows[0]).toMatchObject({ showToCustomer: false, deletable: false });
    });

    it("leaves the rows an edit did not touch as the very same objects, which is what keeps their memoized cells quiet", async () => {
        const { result } = await setupLoaded();
        const before = result.current.draft.recipe.rows;

        act(() => result.current.commitAmount(7, "S", "95"));
        act(() => result.current.setShown(8, false));
        act(() => result.current.addIngredient(OLIVES));

        const after = result.current.draft.recipe.rows;
        expect(after[0]).not.toBe(before[0]);
        expect(after[1]).not.toBe(before[1]);
        act(() => result.current.commitAmount(9, "S", "5"));
        expect(result.current.draft.recipe.rows[0]).toBe(after[0]);
        expect(result.current.draft.recipe.rows[1]).toBe(after[1]);
    });

    it("keeps the draft itself when an edit changes nothing", async () => {
        const { result } = await setupLoaded();
        const before = result.current.draft;

        act(() => {
            result.current.commitAmount(7, "S", "90");
            result.current.commitAmount(7, "S", " 90 ");
            result.current.setShown(7, true);
            result.current.setRemovable(7, false);
            result.current.removeIngredient(99);
        });

        expect(result.current.draft).toBe(before);
        expect(result.current.dirty).toBe(false);
    });

    it("keeps the ingredients but drops the amounts of the sizes that are gone when a new item changes category", () => {
        const { result } = setup();
        act(() => {
            result.current.addIngredient(MOZZARELLA);
            result.current.commitAmount(7, "S", "90");
            result.current.commitAmount(7, "M", "120");
        });

        act(() => result.current.setCategory("Sides"));

        expect(result.current.draft.recipe.rows.map(row => [row.componentId, row.amounts])).toEqual([[7, {}]]);
        expect(result.current.errors.recipe.get(7)).toEqual({ empty: true, invalid: [] });
    });

    it("sends the exact create body with the recipe the owner built", async () => {
        const { result } = setup();
        fillNewPizza(result);
        act(() => {
            result.current.addIngredient(MOZZARELLA);
            result.current.addIngredient(PEPPERONI_INGREDIENT);
            result.current.commitAmount(7, "S", "90");
            result.current.commitAmount(7, "M", "120");
            result.current.commitAmount(7, "L", "160");
            result.current.commitAmount(8, "M", "55");
            result.current.setShown(8, true);
        });

        await submit(result);

        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(bodyOf(0, mockCreate).sizes).toEqual([
            { menuItemId: null, size: "S", price: 3.5, keetaPrice: 3.9, recipe: [recipeLine(7, 90, false)] },
            { menuItemId: null, size: "M", price: 4.5, keetaPrice: 4.95, recipe: [recipeLine(7, 120, false), recipeLine(8, 55, true)] },
            { menuItemId: null, size: "L", price: 5.5, keetaPrice: 5.99, recipe: [recipeLine(7, 160, false)] },
        ]);
    });

    it("sends no recipe for a combo, whatever the owner's grid would hold", async () => {
        mockFetch.mockResolvedValue(makeGroup({ category: "Combo Deals", name: "Pizza Combo", nameLocked: true, archivable: false }));
        const { result } = await setupLoaded();
        act(() => result.current.setField("description", "Two pizzas and a drink"));

        await submit(result);

        expect(mockUpdate.mock.calls[0][1].sizes.every(row => row.recipe.length === 0)).toBe(true);
        expect(result.current.errors.recipe.size).toBe(0);
    });

    it("re-bases the recipe on the server's answer after a save: the grid shows what is stored, and the form is clean", async () => {
        const { result } = await setupLoaded();
        // The server stores 125.5 for what the owner typed as 125,5, and echoes it in its own spelling.
        mockUpdate.mockResolvedValue(
            makeGroup({
                sizes: STORED.sizes.map(size =>
                    size.size === "M" ? { ...size, recipe: size.recipe.map(line => (line.componentId === 7 ? { ...line, amount: 125.5 } : line)) } : size
                ),
            })
        );
        act(() => result.current.commitAmount(7, "M", "125,5"));
        expect(result.current.draft.recipe.rows[0].amounts.M).toBe("125,5");

        await submit(result);

        expect(result.current.draft.recipe.rows[0].amounts.M).toBe("125.5");
        expect(result.current.dirty).toBe(false);
        expect(result.current.notice).toBe("saved");
    });

    it("keeps the recipe actions the same functions across renders and edits, which is what keeps the memoized rows quiet", async () => {
        const { result, rerender } = await setupLoaded();
        const before = {
            addIngredient: result.current.addIngredient,
            removeIngredient: result.current.removeIngredient,
            commitAmount: result.current.commitAmount,
            setShown: result.current.setShown,
            setRemovable: result.current.setRemovable,
        };

        rerender();
        act(() => result.current.commitAmount(7, "S", "95"));
        act(() => result.current.setSizeField("M", "price", "4.6"));
        act(() => result.current.setField("description", "Spicy"));
        act(() => {
            result.current.addIngredient(OLIVES);
            result.current.commitAmount(9, "M", "12");
        });
        await submit(result);

        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(result.current.addIngredient).toBe(before.addIngredient);
        expect(result.current.removeIngredient).toBe(before.removeIngredient);
        expect(result.current.commitAmount).toBe(before.commitAmount);
        expect(result.current.setShown).toBe(before.setShown);
        expect(result.current.setRemovable).toBe(before.setRemovable);
    });
});

describe("useItemForm: the cost request", () => {
    it("is null for a new item with no recipe line, and for a combo", async () => {
        expect(setup().result.current.costRequest).toBeNull();

        mockFetch.mockResolvedValue(makeGroup({ category: "Combo Deals", name: "Pizza Combo", nameLocked: true }));
        const combo = await setupLoaded();
        expect(combo.result.current.costRequest).toBeNull();
    });

    it("asks about a stored item as it is stored, the prices included", async () => {
        const { result } = await setupLoaded();

        expect(result.current.costRequest).toEqual({
            sizes: [
                { key: "S", price: 3.5, keetaPrice: 3.9, lines: [{ componentId: 7, amount: 90 }, { componentId: 8, amount: 40 }] },
                { key: "M", price: 4.5, keetaPrice: 4.95, lines: [{ componentId: 7, amount: 120 }, { componentId: 8, amount: 55 }] },
                { key: "L", price: 5.5, keetaPrice: 5.99, lines: [{ componentId: 7, amount: 160 }, { componentId: 8, amount: 75 }] },
            ],
        });
    });

    it("follows the prices and the amounts as they are committed", async () => {
        const { result } = await setupLoaded();

        act(() => {
            result.current.setSizeField("M", "price", "4,6");
            result.current.commitAmount(8, "M", "60");
        });

        expect(result.current.costRequest?.sizes[1]).toEqual({
            key: "M",
            price: 4.6,
            keetaPrice: 4.95,
            lines: [{ componentId: 7, amount: 120 }, { componentId: 8, amount: 60 }],
        });
    });

    it("leaves a size out until it has a good line", () => {
        const { result } = setup();

        act(() => {
            result.current.addIngredient(MOZZARELLA);
            result.current.commitAmount(7, "M", "120");
        });

        expect(result.current.costRequest?.sizes.map(row => row.key)).toEqual(["M"]);
    });

    it("is the very same object across renders that change nothing, so what watches it is not woken", async () => {
        const { result, rerender } = await setupLoaded();
        const first = result.current.costRequest;

        rerender();
        rerender();

        expect(result.current.costRequest).toBe(first);
    });

    it("is a new object once the draft changes", async () => {
        const { result } = await setupLoaded();
        const first = result.current.costRequest;

        act(() => result.current.commitAmount(7, "S", "95"));

        expect(result.current.costRequest).not.toBe(first);
    });
});

describe("useItemForm: the ingredient store after a write", () => {
    /** The form on a stored item and the store, already read once, with the request counter reset. */
    async function withReadStore(groupId = 10) {
        const view = setupWithStore({ groupId });
        await waitFor(() => expect(view.result.current.form.loading).toBe(false));
        act(() => view.result.current.store.ensureLoaded());
        await waitFor(() => expect(view.result.current.store.status).toBe("ready"));
        mockFetchIngredients.mockClear();
        return view;
    }

    it("reads the ingredients again after a save, when they have been read", async () => {
        const { result } = await withReadStore();
        act(() => result.current.form.setField("description", "Spicy"));

        await act(async () => {
            await result.current.form.submit();
        });

        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(result.current.store.status).toBe("ready"));
    });

    it("reads them again after a create", async () => {
        const view = setupWithStore();
        act(() => view.result.current.store.ensureLoaded());
        await waitFor(() => expect(view.result.current.store.status).toBe("ready"));
        mockFetchIngredients.mockClear();
        act(() => {
            view.result.current.form.setField("name", "Truffle Pizza");
            for (const key of ["S", "M", "L"] as const) {
                view.result.current.form.setSizeField(key, "price", "3.5");
                view.result.current.form.setSizeField(key, "keetaPrice", "3.9");
            }
        });

        await act(async () => {
            await view.result.current.form.submit();
        });

        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
    });

    it("reads them again after a restore", async () => {
        const { result } = await withReadStore(13);
        act(() => result.current.form.askRestore());

        await act(async () => {
            await result.current.form.confirmAction();
        });

        expect(mockRestore).toHaveBeenCalledWith(13);
        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
    });

    it("does not read them when nobody has: a store that was never loaded stays idle", async () => {
        const { result } = setupWithStore({ groupId: 10 });
        await waitFor(() => expect(result.current.form.loading).toBe(false));
        act(() => result.current.form.setField("description", "Spicy"));

        await act(async () => {
            await result.current.form.submit();
        });

        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockFetchIngredients).not.toHaveBeenCalled();
        expect(result.current.store.status).toBe("idle");
    });

    it.each(["loading", "error"] as const)("does not read them again while the list is %s: only a list that has been read is kept fresh", async status => {
        if (status === "loading") mockFetchIngredients.mockReturnValue(new Promise(() => undefined));
        else mockFetchIngredients.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = setupWithStore({ groupId: 10 });
        await waitFor(() => expect(result.current.form.loading).toBe(false));
        act(() => result.current.store.ensureLoaded());
        await waitFor(() => expect(result.current.store.status).toBe(status));
        mockFetchIngredients.mockClear();
        act(() => result.current.form.setField("description", "Spicy"));

        await act(async () => {
            await result.current.form.submit();
        });

        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockFetchIngredients).not.toHaveBeenCalled();
        expect(result.current.store.status).toBe(status);
    });

    it("does not read them for a save that was refused, or for an archive", async () => {
        const { result } = await withReadStore();
        mockUpdate.mockRejectedValueOnce(new MenuAdminApiError(409, "ARCHIVED", "This item was archived elsewhere"));
        act(() => result.current.form.setField("description", "Spicy"));
        await act(async () => {
            await result.current.form.submit();
        });
        act(() => result.current.form.askArchive());
        await act(async () => {
            await result.current.form.confirmAction();
        });

        expect(mockArchive).toHaveBeenCalledTimes(1);
        expect(mockFetchIngredients).not.toHaveBeenCalled();
    });

    it("is not an ingredient write: the version the cost panel watches stays where it was", async () => {
        const { result } = await withReadStore();
        const version = result.current.store.version;
        act(() => result.current.form.setField("description", "Spicy"));

        await act(async () => {
            await result.current.form.submit();
        });
        await waitFor(() => expect(result.current.store.status).toBe("ready"));

        expect(result.current.store.version).toBe(version);
    });
});
