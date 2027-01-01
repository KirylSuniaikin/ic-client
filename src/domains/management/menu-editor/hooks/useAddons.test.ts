import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { createElement, StrictMode, useEffect } from "react";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useAddons } from "./useAddons";
import type { UseAddonsResult } from "./useAddons";
import {
    archiveExtra,
    archiveTopping,
    createExtra,
    createTopping,
    fetchExtras,
    fetchToppings,
    reorderExtras,
    reorderToppings,
    restoreExtra,
    restoreTopping,
    updateExtra,
    updateTopping,
    uploadMenuPhoto,
} from "../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../types";
import type { ExtraGroupRequest, ExtraGroupTO, ToppingRequest, ToppingTO } from "../types";
import { makeExtraGroup, makeMenuPhoto, makeTopping } from "../menuEditorFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");

const mockFetchExtras = jest.mocked(fetchExtras);
const mockFetchToppings = jest.mocked(fetchToppings);
const mockCreateExtra = jest.mocked(createExtra);
const mockUpdateExtra = jest.mocked(updateExtra);
const mockArchiveExtra = jest.mocked(archiveExtra);
const mockRestoreExtra = jest.mocked(restoreExtra);
const mockReorderExtras = jest.mocked(reorderExtras);
const mockCreateTopping = jest.mocked(createTopping);
const mockUpdateTopping = jest.mocked(updateTopping);
const mockArchiveTopping = jest.mocked(archiveTopping);
const mockRestoreTopping = jest.mocked(restoreTopping);
const mockReorderToppings = jest.mocked(reorderToppings);
const mockUploadPhoto = jest.mocked(uploadMenuPhoto);

const CHEESE = makeExtraGroup({ groupId: 20, name: "Extra Cheese", position: 1 });
const BACON = makeExtraGroup({ groupId: 21, name: "Bacon", position: 2 });
const RANCH = makeTopping({ id: 30, name: "Ranch Drizzle", position: 1 });
const GARLIC = makeTopping({ id: 31, name: "Garlic Drizzle", position: 2 });
const OLD_BACON = makeExtraGroup({ groupId: 22, name: "Old Bacon", position: 3, archived: true });
const OLD_RANCH = makeTopping({ id: 32, name: "Old Ranch", position: 3, archived: true });

const STABLE_ACTIONS: Array<keyof UseAddonsResult> = [
    "setIncludeArchived",
    "ensureLoaded",
    "reload",
    "reorderExtras",
    "reorderToppings",
    "saveExtra",
    "archiveExtra",
    "restoreExtra",
    "saveTopping",
    "archiveTopping",
    "restoreTopping",
    "uploadPhoto",
];

const EXTRA_REQUEST: ExtraGroupRequest = {
    name: "Jalapenos",
    nameAr: null,
    photoId: null,
    clearPhoto: false,
    sizes: [{ extraId: null, size: "S", price: 0.3, keetaPrice: 0.35, available: false }],
};
const TOPPING_REQUEST: ToppingRequest = {
    name: "Pesto Drizzle",
    nameAr: null,
    price: 0.3,
    keetaPrice: 0.35,
    available: false,
    photoId: null,
    clearPhoto: false,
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

async function renderLoaded() {
    const view = renderHook(() => useAddons());
    act(() => view.result.current.ensureLoaded());
    await waitFor(() => expect(view.result.current.status).toBe("ready"));
    return view;
}

function extraIds(addons: UseAddonsResult): number[] {
    return addons.extras.map(extra => extra.groupId);
}

function toppingIds(addons: UseAddonsResult): number[] {
    return addons.toppings.map(topping => topping.id);
}

beforeEach(() => {
    mockFetchExtras.mockImplementation(async (includeArchived?: boolean) => (includeArchived === true ? [CHEESE, BACON, OLD_BACON] : [CHEESE, BACON]));
    mockFetchToppings.mockImplementation(async (includeArchived?: boolean) => (includeArchived === true ? [RANCH, GARLIC, OLD_RANCH] : [RANCH, GARLIC]));
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("useAddons: loading", () => {
    it("requests nothing until the section asks", () => {
        const { result } = renderHook(() => useAddons());

        expect(result.current.status).toBe("idle");
        expect(result.current.extras).toEqual([]);
        expect(result.current.toppings).toEqual([]);
        expect(result.current.includeArchived).toBe(false);
        expect(mockFetchExtras).not.toHaveBeenCalled();
        expect(mockFetchToppings).not.toHaveBeenCalled();
    });

    it("reads the extras and the drizzles together, without archived rows, when asked", async () => {
        const { result } = await renderLoaded();

        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        expect(mockFetchExtras).toHaveBeenCalledWith(false);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
        expect(mockFetchToppings).toHaveBeenCalledWith(false);
        expect(extraIds(result.current)).toEqual([20, 21]);
        expect(toppingIds(result.current)).toEqual([30, 31]);
        expect(result.current.error).toBeNull();
    });

    it("lists both in position order, whatever order the server answered in", async () => {
        mockFetchExtras.mockResolvedValue([BACON, CHEESE]);
        mockFetchToppings.mockResolvedValue([GARLIC, RANCH]);

        const { result } = await renderLoaded();

        expect(extraIds(result.current)).toEqual([20, 21]);
        expect(toppingIds(result.current)).toEqual([30, 31]);
    });

    it("keeps the server's order for rows that share a position", async () => {
        mockFetchExtras.mockResolvedValue([
            makeExtraGroup({ groupId: 5, position: 0 }),
            makeExtraGroup({ groupId: 3, position: 0 }),
            makeExtraGroup({ groupId: 4, position: 0 }),
        ]);

        const { result } = await renderLoaded();

        expect(extraIds(result.current)).toEqual([5, 3, 4]);
    });

    it("shows the status loading while the first read is out", async () => {
        const extrasRead = deferred<ExtraGroupTO[]>();
        mockFetchExtras.mockReturnValue(extrasRead.promise);
        const { result } = renderHook(() => useAddons());

        act(() => result.current.ensureLoaded());

        expect(result.current.status).toBe("loading");
        await act(async () => extrasRead.resolve([CHEESE]));
        expect(result.current.status).toBe("ready");
    });

    it("reads once however often it is asked", async () => {
        const { result } = renderHook(() => useAddons());

        act(() => {
            result.current.ensureLoaded();
            result.current.ensureLoaded();
        });
        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.ensureLoaded());

        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
    });

    it("reads once when an effect that asks runs twice, as StrictMode makes it", async () => {
        const view = renderHook(
            () => {
                const addons = useAddons();
                const { ensureLoaded } = addons;
                useEffect(() => {
                    ensureLoaded();
                }, [ensureLoaded]);
                return addons;
            },
            { wrapper: ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children) }
        );

        await waitFor(() => expect(view.result.current.status).toBe("ready"));

        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
    });

    it("reads both again on reload, keeping the rows on screen meanwhile", async () => {
        const { result } = await renderLoaded();
        const second = deferred<ExtraGroupTO[]>();
        mockFetchExtras.mockReturnValue(second.promise);

        let reloading: Promise<void> = Promise.resolve();
        act(() => {
            reloading = result.current.reload();
        });

        expect(result.current.status).toBe("loading");
        expect(extraIds(result.current)).toEqual([20, 21]);
        await act(async () => {
            second.resolve([BACON]);
            await reloading;
        });
        expect(extraIds(result.current)).toEqual([21]);
        expect(result.current.status).toBe("ready");
        expect(mockFetchToppings).toHaveBeenCalledTimes(2);
    });

    it("sets the error and keeps the rows when either read fails", async () => {
        const { result } = await renderLoaded();
        mockFetchToppings.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        await act(async () => result.current.reload());

        expect(result.current.status).toBe("error");
        expect(result.current.error).toBe("Request failed (HTTP 500)");
        expect(extraIds(result.current)).toEqual([20, 21]);
        expect(toppingIds(result.current)).toEqual([30, 31]);
    });

    it("does not read again for ensureLoaded after a failed first read, only on reload, which clears the error", async () => {
        mockFetchExtras.mockRejectedValueOnce(new Error("Failed to fetch"));
        const { result } = renderHook(() => useAddons());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error).toBe("Failed to fetch");

        act(() => result.current.ensureLoaded());
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        await act(async () => result.current.reload());

        expect(result.current.status).toBe("ready");
        expect(result.current.error).toBeNull();
    });

    it("words a failure that carries no message with the shared fallback", async () => {
        mockFetchExtras.mockRejectedValue(new Error(""));
        const { result } = renderHook(() => useAddons());

        await act(async () => result.current.reload());

        expect(result.current.error).toBe("Request failed");
    });

    it("drops the answer of an earlier read that lands after a later one", async () => {
        const slow = deferred<ExtraGroupTO[]>();
        mockFetchExtras.mockReturnValueOnce(slow.promise);
        mockFetchExtras.mockResolvedValueOnce([BACON]);
        const { result } = renderHook(() => useAddons());
        act(() => result.current.ensureLoaded());
        await act(async () => result.current.reload());
        expect(extraIds(result.current)).toEqual([21]);

        await act(async () => slow.resolve([CHEESE, BACON]));

        expect(extraIds(result.current)).toEqual([21]);
        expect(result.current.status).toBe("ready");
    });

    it("ignores an answer that lands after the hook is gone", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const read = deferred<ExtraGroupTO[]>();
        mockFetchExtras.mockReturnValue(read.promise);
        const { result, unmount } = renderHook(() => useAddons());
        act(() => result.current.ensureLoaded());
        unmount();

        await act(async () => read.resolve([CHEESE]));

        expect(consoleError).not.toHaveBeenCalled();
    });
});

describe("useAddons: archived rows", () => {
    it("reads both lists again with archived rows when they are switched on", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(result.current.status).toBe("ready"));

        expect(result.current.includeArchived).toBe(true);
        expect(mockFetchExtras).toHaveBeenLastCalledWith(true);
        expect(mockFetchToppings).toHaveBeenLastCalledWith(true);
        expect(extraIds(result.current)).toEqual([20, 21, 22]);
        expect(toppingIds(result.current)).toEqual([30, 31, 32]);
    });

    it("reads them again without archived rows when they are switched off", async () => {
        const { result } = await renderLoaded();
        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(extraIds(result.current)).toEqual([20, 21, 22]));

        act(() => result.current.setIncludeArchived(false));
        await waitFor(() => expect(extraIds(result.current)).toEqual([20, 21]));

        expect(result.current.includeArchived).toBe(false);
        expect(mockFetchExtras).toHaveBeenLastCalledWith(false);
    });

    it("keeps the rows on screen until the new answer lands", async () => {
        const { result } = await renderLoaded();
        const archivedRead = deferred<ExtraGroupTO[]>();
        mockFetchExtras.mockReturnValue(archivedRead.promise);

        act(() => result.current.setIncludeArchived(true));

        expect(result.current.status).toBe("loading");
        expect(extraIds(result.current)).toEqual([20, 21]);
        await act(async () => archivedRead.resolve([CHEESE, BACON, OLD_BACON]));
        expect(extraIds(result.current)).toEqual([20, 21, 22]);
    });

    it("lets only the latest answer land when the switch is flipped twice quickly", async () => {
        const { result } = await renderLoaded();
        const archivedRead = deferred<ExtraGroupTO[]>();
        mockFetchExtras.mockReturnValueOnce(archivedRead.promise);
        mockFetchExtras.mockResolvedValueOnce([BACON]);

        act(() => result.current.setIncludeArchived(true));
        act(() => result.current.setIncludeArchived(false));
        await waitFor(() => expect(extraIds(result.current)).toEqual([21]));
        await act(async () => archivedRead.resolve([CHEESE, BACON, OLD_BACON]));

        expect(extraIds(result.current)).toEqual([21]);
        expect(result.current.includeArchived).toBe(false);
        expect(result.current.status).toBe("ready");
    });

    it("reads nothing when the switch is set to the value it already has", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.setIncludeArchived(false));

        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
    });

    it("counts a switch flipped before the first read as that read, so ensureLoaded does not repeat it", async () => {
        const { result } = renderHook(() => useAddons());

        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.ensureLoaded());

        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        expect(mockFetchExtras).toHaveBeenCalledWith(true);
    });

    it("reloads with the switch as it stands", async () => {
        const { result } = await renderLoaded();
        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(result.current.status).toBe("ready"));

        await act(async () => result.current.reload());

        expect(mockFetchExtras).toHaveBeenLastCalledWith(true);
    });
});

describe("useAddons: reordering", () => {
    it("sends the ids and replaces the extras with the server's answer", async () => {
        mockReorderExtras.mockResolvedValue([{ ...BACON, position: 1 }, { ...CHEESE, position: 2 }]);
        const { result } = await renderLoaded();

        await act(async () => result.current.reorderExtras([21, 20]));

        expect(mockReorderExtras).toHaveBeenCalledWith([21, 20]);
        expect(extraIds(result.current)).toEqual([21, 20]);
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
    });

    it("sends the ids and replaces the drizzles with the server's answer", async () => {
        mockReorderToppings.mockResolvedValue([{ ...GARLIC, position: 1 }, { ...RANCH, position: 2 }]);
        const { result } = await renderLoaded();

        await act(async () => result.current.reorderToppings([31, 30]));

        expect(mockReorderToppings).toHaveBeenCalledWith([31, 30]);
        expect(toppingIds(result.current)).toEqual([31, 30]);
    });

    it("rejects with the server's refusal and leaves the list as it was", async () => {
        const refusal = new MenuAdminApiError(422, "INVALID", "The list is not valid");
        mockReorderExtras.mockRejectedValue(refusal);
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(result.current.reorderExtras([21, 20])).rejects.toBe(refusal);
        });

        expect(extraIds(result.current)).toEqual([20, 21]);
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
    });

    it("also reads the lists again when the server says the list is stale, and still rejects", async () => {
        const refusal = new MenuAdminApiError(409, "STALE_LIST", "The list is out of date");
        mockReorderExtras.mockRejectedValue(refusal);
        const { result } = await renderLoaded();
        mockFetchExtras.mockResolvedValue([BACON, CHEESE, makeExtraGroup({ groupId: 23, name: "Mushrooms", position: 3 })]);

        await act(async () => {
            await expect(result.current.reorderExtras([21, 20])).rejects.toBe(refusal);
        });

        await waitFor(() => expect(extraIds(result.current)).toEqual([20, 21, 23]));
        expect(mockFetchExtras).toHaveBeenCalledTimes(2);
        expect(mockFetchToppings).toHaveBeenCalledTimes(2);
    });

    it("does the same for a stale drizzle list", async () => {
        const refusal = new MenuAdminApiError(409, "STALE_LIST", "The list is out of date");
        mockReorderToppings.mockRejectedValue(refusal);
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(result.current.reorderToppings([31, 30])).rejects.toBe(refusal);
        });

        await waitFor(() => expect(mockFetchToppings).toHaveBeenCalledTimes(2));
        expect(toppingIds(result.current)).toEqual([30, 31]);
    });
});

describe("useAddons: writing extras", () => {
    it("creates an extra, puts it last in position order and answers with it", async () => {
        const created = makeExtraGroup({ groupId: 25, name: "Jalapenos", position: 3 });
        mockCreateExtra.mockResolvedValue(created);
        const { result } = await renderLoaded();

        let answer: ExtraGroupTO | undefined;
        await act(async () => {
            answer = await result.current.saveExtra(null, EXTRA_REQUEST);
        });

        expect(mockCreateExtra).toHaveBeenCalledWith(EXTRA_REQUEST);
        expect(mockUpdateExtra).not.toHaveBeenCalled();
        expect(answer).toEqual(created);
        expect(extraIds(result.current)).toEqual([20, 21, 25]);
    });

    it("replaces an updated extra in place with the server's answer", async () => {
        const renamed = makeExtraGroup({ groupId: 20, name: "Extra Cheddar", position: 1 });
        mockUpdateExtra.mockResolvedValue(renamed);
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.saveExtra(20, EXTRA_REQUEST);
        });

        expect(mockUpdateExtra).toHaveBeenCalledWith(20, EXTRA_REQUEST);
        expect(mockCreateExtra).not.toHaveBeenCalled();
        expect(result.current.extras.map(extra => extra.name)).toEqual(["Extra Cheddar", "Bacon"]);
    });

    it("takes an archived extra off the list while archived rows are hidden", async () => {
        mockArchiveExtra.mockResolvedValue({ ...CHEESE, archived: true });
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.archiveExtra(20);
        });

        expect(mockArchiveExtra).toHaveBeenCalledWith(20);
        expect(extraIds(result.current)).toEqual([21]);
    });

    it("keeps an archived extra on the list, marked, while archived rows are shown", async () => {
        mockArchiveExtra.mockResolvedValue({ ...CHEESE, archived: true });
        const { result } = await renderLoaded();
        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(extraIds(result.current)).toEqual([20, 21, 22]));

        await act(async () => {
            await result.current.archiveExtra(20);
        });

        expect(extraIds(result.current)).toEqual([20, 21, 22]);
        expect(result.current.extras[0].archived).toBe(true);
    });

    it("shows a restored extra in place while archived rows are shown", async () => {
        mockRestoreExtra.mockResolvedValue({ ...OLD_BACON, archived: false });
        const { result } = await renderLoaded();
        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(extraIds(result.current)).toEqual([20, 21, 22]));

        await act(async () => {
            await result.current.restoreExtra(22);
        });

        expect(mockRestoreExtra).toHaveBeenCalledWith(22);
        expect(extraIds(result.current)).toEqual([20, 21, 22]);
        expect(result.current.extras[2].archived).toBe(false);
    });

    it("lists a restored extra in position order even when the list did not hold it", async () => {
        mockRestoreExtra.mockResolvedValue({ ...OLD_BACON, archived: false, position: 1.5 });
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.restoreExtra(22);
        });

        expect(extraIds(result.current)).toEqual([20, 22, 21]);
    });

    it.each([
        { name: "save", run: (addons: UseAddonsResult) => addons.saveExtra(null, EXTRA_REQUEST) },
        { name: "update", run: (addons: UseAddonsResult) => addons.saveExtra(20, EXTRA_REQUEST) },
        { name: "archive", run: (addons: UseAddonsResult) => addons.archiveExtra(20) },
        { name: "restore", run: (addons: UseAddonsResult) => addons.restoreExtra(22) },
    ])("leaves the list alone when an extra's $name is refused, and rejects with the server's error", async ({ run }) => {
        const refusal = new MenuAdminApiError(409, "NAME_TAKEN", "The name is taken");
        mockCreateExtra.mockRejectedValue(refusal);
        mockUpdateExtra.mockRejectedValue(refusal);
        mockArchiveExtra.mockRejectedValue(refusal);
        mockRestoreExtra.mockRejectedValue(refusal);
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(run(result.current)).rejects.toBe(refusal);
        });

        expect(extraIds(result.current)).toEqual([20, 21]);
    });
});

describe("useAddons: writing drizzles", () => {
    it("creates a drizzle, puts it last in position order and answers with it", async () => {
        const created = makeTopping({ id: 35, name: "Pesto Drizzle", position: 3 });
        mockCreateTopping.mockResolvedValue(created);
        const { result } = await renderLoaded();

        let answer: ToppingTO | undefined;
        await act(async () => {
            answer = await result.current.saveTopping(null, TOPPING_REQUEST);
        });

        expect(mockCreateTopping).toHaveBeenCalledWith(TOPPING_REQUEST);
        expect(mockUpdateTopping).not.toHaveBeenCalled();
        expect(answer).toEqual(created);
        expect(toppingIds(result.current)).toEqual([30, 31, 35]);
    });

    it("replaces an updated drizzle in place with the server's answer", async () => {
        mockUpdateTopping.mockResolvedValue(makeTopping({ id: 31, name: "Garlic Aioli", position: 2 }));
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.saveTopping(31, TOPPING_REQUEST);
        });

        expect(mockUpdateTopping).toHaveBeenCalledWith(31, TOPPING_REQUEST);
        expect(result.current.toppings.map(topping => topping.name)).toEqual(["Ranch Drizzle", "Garlic Aioli"]);
    });

    it("takes an archived drizzle off the list while archived rows are hidden, and keeps it when they are shown", async () => {
        mockArchiveTopping.mockResolvedValue({ ...RANCH, archived: true });
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.archiveTopping(30);
        });
        expect(mockArchiveTopping).toHaveBeenCalledWith(30);
        expect(toppingIds(result.current)).toEqual([31]);

        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(toppingIds(result.current)).toEqual([30, 31, 32]));
        await act(async () => {
            await result.current.archiveTopping(30);
        });
        expect(toppingIds(result.current)).toEqual([30, 31, 32]);
        expect(result.current.toppings[0].archived).toBe(true);
    });

    it("shows a restored drizzle, in position order", async () => {
        mockRestoreTopping.mockResolvedValue({ ...OLD_RANCH, archived: false, position: 0.5 });
        const { result } = await renderLoaded();

        await act(async () => {
            await result.current.restoreTopping(32);
        });

        expect(mockRestoreTopping).toHaveBeenCalledWith(32);
        expect(toppingIds(result.current)).toEqual([32, 30, 31]);
    });

    it.each([
        { name: "save", run: (addons: UseAddonsResult) => addons.saveTopping(null, TOPPING_REQUEST) },
        { name: "update", run: (addons: UseAddonsResult) => addons.saveTopping(30, TOPPING_REQUEST) },
        { name: "archive", run: (addons: UseAddonsResult) => addons.archiveTopping(30) },
        { name: "restore", run: (addons: UseAddonsResult) => addons.restoreTopping(32) },
    ])("leaves the list alone when a drizzle's $name is refused, and rejects with the server's error", async ({ run }) => {
        const refusal = new MenuAdminApiError(422, "INVALID", "A rule was broken");
        mockCreateTopping.mockRejectedValue(refusal);
        mockUpdateTopping.mockRejectedValue(refusal);
        mockArchiveTopping.mockRejectedValue(refusal);
        mockRestoreTopping.mockRejectedValue(refusal);
        const { result } = await renderLoaded();

        await act(async () => {
            await expect(run(result.current)).rejects.toBe(refusal);
        });

        expect(toppingIds(result.current)).toEqual([30, 31]);
    });
});

describe("useAddons: photos and stability", () => {
    it("uploads a photo through the menu photo endpoint and answers with it", async () => {
        const photo = makeMenuPhoto({ id: 77, warnings: ["Smaller than 600 × 450"] });
        mockUploadPhoto.mockResolvedValue(photo);
        const { result } = renderHook(() => useAddons());
        const file = new File(["bytes"], "cheese.jpg", { type: "image/jpeg" });

        let answer: unknown;
        await act(async () => {
            answer = await result.current.uploadPhoto(file, false);
        });

        expect(mockUploadPhoto).toHaveBeenCalledWith(file, false);
        expect(answer).toEqual(photo);
    });

    it("rejects with the server's refusal of a photo", async () => {
        const refusal = new MenuAdminApiError(409, "PHOTO_HOSTING_OFF", "Photo hosting is not set up");
        mockUploadPhoto.mockRejectedValue(refusal);
        const { result } = renderHook(() => useAddons());

        await act(async () => {
            await expect(result.current.uploadPhoto(new File(["x"], "x.png"), false)).rejects.toBe(refusal);
        });
    });

    it("keeps its actions the same functions across renders and loads", async () => {
        const { result, rerender } = await renderLoaded();
        const before = result.current;

        rerender();
        await act(async () => result.current.reload());

        for (const name of STABLE_ACTIONS) {
            expect(result.current[name]).toBe(before[name]);
        }
    });
});
