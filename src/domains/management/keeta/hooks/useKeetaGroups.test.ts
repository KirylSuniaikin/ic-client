import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaGroupList, useKeetaGroupLoad, useKeetaGroupSheet, useKeetaGroups } from "./useKeetaGroups";
import type { UseKeetaGroupsResult } from "./useKeetaGroups";
import {
    createKeetaGroup,
    createKeetaOption,
    deleteKeetaGroup,
    deleteKeetaOption,
    fetchKeetaGroup,
    fetchKeetaGroupUsage,
    fetchKeetaGroups,
    reorderKeetaOptions,
    replaceKeetaGroupProducts,
    replaceKeetaOptionGroups,
    setKeetaOptionRelatedProduct,
    updateKeetaGroup,
    updateKeetaOption,
} from "../../../../shared/api/keeta";
import { KeetaApiError } from "../types";
import type { GroupRequest, KeetaGroupDetailTO, KeetaGroupSummaryTO } from "../types";
import { makeGroup } from "../keetaCatalogFixtures.testutil";
import { makeGroupDetail, makeOption, makeUsage } from "../keetaGroupFixtures.testutil";

jest.mock("../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);
const mockLoadGroup = jest.mocked(fetchKeetaGroup);
const mockCreateGroup = jest.mocked(createKeetaGroup);
const mockUpdateGroup = jest.mocked(updateKeetaGroup);
const mockUsage = jest.mocked(fetchKeetaGroupUsage);
const mockDeleteGroup = jest.mocked(deleteKeetaGroup);
const mockCreateOption = jest.mocked(createKeetaOption);
const mockUpdateOption = jest.mocked(updateKeetaOption);
const mockReorder = jest.mocked(reorderKeetaOptions);
const mockDeleteOption = jest.mocked(deleteKeetaOption);
const mockRelated = jest.mocked(setKeetaOptionRelatedProduct);
const mockNested = jest.mocked(replaceKeetaOptionGroups);
const mockGroupProducts = jest.mocked(replaceKeetaGroupProducts);

const REQUEST: GroupRequest = { name: "Sauces", nameAr: null, minNumber: 0, maxNumber: null, repeatable: 0 };
const reloadGroups = jest.fn<Promise<void>, []>();

const CUSTOM = makeGroup({ id: 41, role: "CUSTOM", displayName: "Sauce choice" });
const EXTRAS = makeGroup({ id: 3, role: "EXTRAS_M", displayName: "Extras" });

// A .ts file, so no JSX: the read-once assertion runs under StrictMode, whose effects run twice.
function strict({ children }: { children: React.ReactNode }): React.JSX.Element {
    return React.createElement(React.StrictMode, null, children);
}

beforeEach(() => {
    reloadGroups.mockResolvedValue(undefined);
});

describe("useKeetaGroupList", () => {
    it("reads nothing until asked", () => {
        const { result } = renderHook(() => useKeetaGroupList());

        expect(mockGroups).not.toHaveBeenCalled();
        expect(result.current.status).toBe("idle");
    });

    it("reads the list once, even from an effect run twice, and sorts it with the custom groups first", async () => {
        mockGroups.mockResolvedValue([EXTRAS, CUSTOM]);
        const { result } = renderHook(
            () => {
                const list = useKeetaGroupList();
                React.useEffect(() => list.ensureLoaded(), [list]);
                return list;
            },
            { wrapper: strict }
        );

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockGroups).toHaveBeenCalledTimes(1);
        expect(result.current.groups.map(group => group.id)).toEqual([41, 3]);
    });

    it("keeps the rows already read when a reload fails, and says why", async () => {
        mockGroups.mockResolvedValueOnce([CUSTOM]).mockRejectedValueOnce(new KeetaApiError("Access Denied", 403));
        const { result } = renderHook(() => useKeetaGroupList());

        await act(async () => result.current.reload());
        await act(async () => result.current.reload());

        expect(result.current.status).toBe("error");
        expect(result.current.error).toBe("Access Denied");
        expect(result.current.groups).toEqual([CUSTOM]);
    });

    it("keeps the latest answer when an earlier read answers last", async () => {
        let answerFirst: (rows: KeetaGroupSummaryTO[]) => void = () => undefined;
        mockGroups
            .mockImplementationOnce(() => new Promise(resolve => {
                answerFirst = resolve;
            }))
            .mockResolvedValueOnce([EXTRAS]);
        const { result } = renderHook(() => useKeetaGroupList());

        let first: Promise<void> = Promise.resolve();
        act(() => {
            first = result.current.reload();
        });
        await act(async () => result.current.reload());
        await act(async () => {
            answerFirst([CUSTOM]);
            await first;
        });

        expect(result.current.groups).toEqual([EXTRAS]);
    });
});

type Write = [string, () => void, (actions: UseKeetaGroupsResult) => Promise<unknown>];

// Every call that changes a group or an option, with the mock that makes it succeed.
const WRITES: Write[] = [
    ["creating a group", () => mockCreateGroup.mockResolvedValue(makeGroupDetail()), actions => actions.createGroup(REQUEST)],
    ["updating a group", () => mockUpdateGroup.mockResolvedValue(makeGroupDetail()), actions => actions.updateGroup(21, REQUEST)],
    ["deleting a group", () => mockDeleteGroup.mockResolvedValue(undefined), actions => actions.deleteGroup(21)],
    [
        "creating an option",
        () => mockCreateOption.mockResolvedValue(makeOption()),
        actions => actions.createOption(21, { name: "Ranch", nameAr: null, keetaPrice: null, source: null }),
    ],
    [
        "updating an option",
        () => mockUpdateOption.mockResolvedValue(makeOption()),
        actions => actions.updateOption(90, { name: "Ranch", nameAr: null, keetaPrice: null }),
    ],
    ["reordering the options", () => mockReorder.mockResolvedValue([makeOption()]), actions => actions.reorderOptions(21, [90])],
    ["deleting an option", () => mockDeleteOption.mockResolvedValue(undefined), actions => actions.deleteOption(90)],
    [
        "binding an option to a related product",
        () => mockRelated.mockResolvedValue(makeOption({ relatedProductId: 12, relatedKind: "SKU" })),
        actions => actions.setRelatedProduct(90, { productId: 12, kind: "SKU" }),
    ],
    [
        "replacing the products that offer a group",
        () => mockGroupProducts.mockResolvedValue(makeUsage()),
        actions => actions.replaceGroupProducts(21, [11, 12]),
    ],
    [
        "replacing the groups an option opens",
        () => mockNested.mockResolvedValue(makeOption()),
        actions => actions.replaceNestedGroups(90, [3]),
    ],
];

describe("useKeetaGroups: the group list behind it", () => {
    it.each(WRITES)("is read again after %s", async (_name, arrange, call) => {
        arrange();
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await call(result.current);

        expect(reloadGroups).toHaveBeenCalledTimes(1);
    });

    it("is left alone after reading a group or what uses it", async () => {
        mockLoadGroup.mockResolvedValue(makeGroupDetail());
        mockUsage.mockResolvedValue(makeUsage());
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await result.current.loadGroup(21);
        await result.current.loadUsage(21);

        expect(reloadGroups).not.toHaveBeenCalled();
    });

    it("is read again after a refusal because the row is gone (404), which still rejects", async () => {
        mockUpdateGroup.mockRejectedValue(new KeetaApiError("Choice group 21 not found", 404));
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await expect(result.current.updateGroup(21, REQUEST)).rejects.toMatchObject({ message: "Choice group 21 not found", status: 404 });

        expect(reloadGroups).toHaveBeenCalledTimes(1);
    });

    it.each([
        [409, "The list is out of date; reload and try again"],
        [422, "The minimum (2) cannot be more than the number of options in the group (1)"],
    ])("is not read again for a refusal that leaves the groups as they were (%i)", async (status, message) => {
        mockUpdateGroup.mockRejectedValue(new KeetaApiError(message, status));
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await expect(result.current.updateGroup(21, REQUEST)).rejects.toMatchObject({ message, status });

        expect(reloadGroups).not.toHaveBeenCalled();
    });

    it("sends the relation and the nested groups to their own endpoints, and passes a refusal on verbatim", async () => {
        const message = "That would make more than two layers of groups, and Keeta allows two";
        mockRelated.mockResolvedValue(makeOption());
        mockNested.mockRejectedValue(new KeetaApiError(message, 422));
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await result.current.setRelatedProduct(90, { productId: null, kind: null });
        await expect(result.current.replaceNestedGroups(90, [3])).rejects.toMatchObject({ message, status: 422 });

        expect(mockRelated).toHaveBeenCalledWith(90, { productId: null, kind: null });
        expect(mockNested).toHaveBeenCalledWith(90, [3]);
    });

    it("keeps its calls the same from one render to the next, so effects keyed on them do not re-run", () => {
        const { result, rerender } = renderHook(() => useKeetaGroups(reloadGroups));
        const first = result.current;

        rerender();

        expect(result.current).toBe(first);
    });
});

describe("useKeetaGroupLoad", () => {
    it("reads the group it was opened on", async () => {
        const detail = makeGroupDetail();
        const loadGroup = jest.fn<Promise<KeetaGroupDetailTO>, [number]>().mockResolvedValue(detail);

        const { result } = renderHook(() => useKeetaGroupLoad(21, loadGroup));

        await waitFor(() => expect(result.current.detail).toEqual(detail));
        expect(loadGroup).toHaveBeenCalledWith(21);
        expect(result.current.error).toBeNull();
    });

    it("reads nothing for a new group", () => {
        const loadGroup = jest.fn<Promise<KeetaGroupDetailTO>, [number]>();

        const { result } = renderHook(() => useKeetaGroupLoad(null, loadGroup));

        expect(loadGroup).not.toHaveBeenCalled();
        expect(result.current).toEqual({ detail: null, error: null });
    });

    it("reports why the group could not be read", async () => {
        const loadGroup = jest.fn<Promise<KeetaGroupDetailTO>, [number]>().mockRejectedValue(new KeetaApiError("Choice group 21 not found", 404));

        const { result } = renderHook(() => useKeetaGroupLoad(21, loadGroup));

        await waitFor(() => expect(result.current.error).toBe("Choice group 21 not found"));
        expect(result.current.detail).toBeNull();
    });
});

describe("useKeetaGroups: replaceGroupProducts", () => {
    it("replaceGroupProducts reloads the group list after a write", async () => {
        const usage = makeUsage({ groupId: 21 });
        mockGroupProducts.mockResolvedValue(usage);
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await expect(result.current.replaceGroupProducts(21, [11, 12])).resolves.toEqual(usage);

        expect(mockGroupProducts).toHaveBeenCalledWith(21, [11, 12]);
        expect(reloadGroups).toHaveBeenCalledTimes(1);
    });
});

describe("useKeetaGroupSheet: afterUpdate", () => {
    // Named: a custom group must be, or Save stops at validation.
    const SAVED = makeGroupDetail({ group: makeGroup({ id: 41, role: "CUSTOM", name: "Sauce choice", displayName: "Sauce choice" }) });

    function renderSheet(initial: KeetaGroupDetailTO | null, afterUpdate: () => Promise<void>) {
        const onDone = jest.fn<void, []>();
        const rendered = renderHook(() => {
            const actions = useKeetaGroups(reloadGroups);
            return useKeetaGroupSheet({ initial, actions, onDone, afterUpdate });
        });
        return { ...rendered, onDone };
    }

    it("runs afterUpdate after an update and closes when it succeeds", async () => {
        const order: string[] = [];
        mockUpdateGroup.mockImplementation(async () => {
            order.push("update");
            return SAVED;
        });
        const afterUpdate = jest.fn<Promise<void>, []>().mockImplementation(async () => {
            order.push("afterUpdate");
        });
        const { result, onDone } = renderSheet(SAVED, afterUpdate);

        await act(async () => result.current.submit());

        expect(order).toEqual(["update", "afterUpdate"]);
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(result.current.error).toBeNull();
    });

    it("stays open with the saveFailed text when afterUpdate rejects", async () => {
        mockUpdateGroup.mockResolvedValue(SAVED);
        const afterUpdate = jest
            .fn<Promise<void>, []>()
            .mockRejectedValue(new KeetaApiError("A group built from your menu stays on Margherita Medium", 422));
        const { result, onDone } = renderSheet(SAVED, afterUpdate);

        await act(async () => result.current.submit());

        expect(onDone).not.toHaveBeenCalled();
        expect(result.current.error).toBe(
            "The group's details are saved, but its products are not: A group built from your menu stays on Margherita Medium"
        );
        expect(result.current.submitting).toBe(false);
    });

    it("never runs afterUpdate when creating", async () => {
        mockCreateGroup.mockResolvedValue(SAVED);
        const afterUpdate = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
        const { result, onDone } = renderSheet(null, afterUpdate);
        act(() => result.current.setField("name", "Sauce choice"));

        await act(async () => result.current.submit());

        expect(mockCreateGroup).toHaveBeenCalledTimes(1);
        expect(afterUpdate).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
        expect(result.current.created).toBe(true);
    });
});
