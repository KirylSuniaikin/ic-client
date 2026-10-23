import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaGroupLoad, useKeetaGroups } from "./useKeetaGroups";
import type { UseKeetaGroupsResult } from "./useKeetaGroups";
import {
    createKeetaGroup,
    createKeetaOption,
    deleteKeetaGroup,
    deleteKeetaOption,
    fetchKeetaGroup,
    fetchKeetaGroupUsage,
    fetchKeetaProducts,
    reorderKeetaOptions,
    replaceKeetaOptionGroups,
    setKeetaOptionRelatedProduct,
    updateKeetaGroup,
    updateKeetaOption,
} from "../../../../shared/api/keeta";
import { KeetaApiError } from "../types";
import type { GroupRequest, KeetaGroupDetailTO } from "../types";
import { makeProductSummary } from "../keetaCatalogFixtures.testutil";
import { makeGroupDetail, makeOption, makeUsage } from "../keetaGroupFixtures.testutil";

jest.mock("../../../../shared/api/keeta");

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
const mockProducts = jest.mocked(fetchKeetaProducts);

const REQUEST: GroupRequest = { name: "Sauces", nameAr: null, minNumber: 0, maxNumber: null, repeatable: 0 };
const reloadGroups = jest.fn<Promise<void>, []>();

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
        "setting a related product",
        () => mockRelated.mockResolvedValue(makeOption()),
        actions => actions.setRelatedProduct(90, { productId: 11, kind: "SKU" }),
    ],
    ["replacing the nested groups", () => mockNested.mockResolvedValue(makeOption()), actions => actions.replaceNestedGroups(90, [22])],
];

beforeEach(() => {
    reloadGroups.mockResolvedValue(undefined);
});

describe("useKeetaGroups: the groups summary", () => {
    it.each(WRITES)("reloads it after %s", async (_name, arrange, call) => {
        arrange();
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await call(result.current);

        expect(reloadGroups).toHaveBeenCalledTimes(1);
    });

    it("leaves it alone after reading a group, what uses it, or the products", async () => {
        mockLoadGroup.mockResolvedValue(makeGroupDetail());
        mockUsage.mockResolvedValue(makeUsage());
        mockProducts.mockResolvedValue([makeProductSummary()]);
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await result.current.loadGroup(21);
        await result.current.loadUsage(21);
        await result.current.loadProducts();

        expect(reloadGroups).not.toHaveBeenCalled();
        expect(mockProducts.mock.calls).toEqual([[]]);
    });

    it("reads it again after a refusal because the row is gone (404), and still rejects with that refusal", async () => {
        mockUpdateGroup.mockRejectedValue(new KeetaApiError("Choice group 21 not found", 404));
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        const failure = result.current.updateGroup(21, REQUEST);

        await expect(failure).rejects.toMatchObject({ message: "Choice group 21 not found", status: 404 });
        expect(reloadGroups).toHaveBeenCalledTimes(1);
    });

    it("reads it again when the group to read is gone", async () => {
        mockLoadGroup.mockRejectedValue(new KeetaApiError("Choice group 21 not found", 404));
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await expect(result.current.loadGroup(21)).rejects.toMatchObject({ status: 404 });

        expect(reloadGroups).toHaveBeenCalledTimes(1);
    });

    it.each([
        [409, "The list is out of date; reload and try again"],
        [422, "The minimum (5) is more than the 3 options in the group"],
    ])("is not reloaded for a refusal that leaves the groups as they were (%i)", async (status, message) => {
        mockUpdateGroup.mockRejectedValue(new KeetaApiError(message, status));
        const { result } = renderHook(() => useKeetaGroups(reloadGroups));

        await expect(result.current.updateGroup(21, REQUEST)).rejects.toMatchObject({ message, status });

        expect(reloadGroups).not.toHaveBeenCalled();
    });

    it("keeps its calls the same functions from one render to the next, so effects keyed on them do not re-run", () => {
        const { result, rerender } = renderHook(() => useKeetaGroups(reloadGroups));
        const first = result.current;

        rerender();

        expect(result.current.loadGroup).toBe(first.loadGroup);
        expect(result.current.updateOption).toBe(first.updateOption);
        expect(result.current.loadProducts).toBe(first.loadProducts);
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
