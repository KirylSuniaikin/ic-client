import { jest, describe, it, expect } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useGroupProductLinks } from "./useGroupProductLinks";
import type { UseKeetaGroupsResult } from "./useKeetaGroups";
import { KeetaApiError } from "../types";
import type { KeetaGroupUsageTO } from "../types";
import { makeUsage } from "../keetaGroupFixtures.testutil";

const USAGE = makeUsage({
    groupId: 41,
    products: [
        { id: 11, code: "spu-11", displayName: "Pepperoni Medium" },
        { id: 12, code: "spu-12", displayName: "Margherita Medium" },
    ],
});

// Only the two calls the hook makes; the rest of the actions are never reached.
function makeActions(): {
    actions: UseKeetaGroupsResult;
    loadUsage: ReturnType<typeof jest.fn<Promise<KeetaGroupUsageTO>, [number]>>;
    replaceGroupProducts: ReturnType<typeof jest.fn<Promise<KeetaGroupUsageTO>, [number, number[]]>>;
} {
    const loadUsage = jest.fn<Promise<KeetaGroupUsageTO>, [number]>();
    const replaceGroupProducts = jest.fn<Promise<KeetaGroupUsageTO>, [number, number[]]>();
    const unused = (): Promise<never> => Promise.reject(new Error("not used here"));
    const actions: UseKeetaGroupsResult = {
        loadGroup: unused,
        createGroup: unused,
        updateGroup: unused,
        loadUsage,
        replaceGroupProducts,
        deleteGroup: unused,
        createOption: unused,
        updateOption: unused,
        reorderOptions: unused,
        deleteOption: unused,
        setRelatedProduct: unused,
        replaceNestedGroups: unused,
    };
    return { actions, loadUsage, replaceGroupProducts };
}

async function renderReady() {
    const mocks = makeActions();
    mocks.loadUsage.mockResolvedValue(USAGE);
    const rendered = renderHook(() => useGroupProductLinks(41, mocks.actions));
    await waitFor(() => expect(rendered.result.current.status).toBe("ready"));
    return { ...rendered, ...mocks };
}

describe("useGroupProductLinks", () => {
    it("reads the products that offer the group", async () => {
        const { result, loadUsage } = await renderReady();

        expect(loadUsage).toHaveBeenCalledWith(41);
        expect(result.current.savedIds).toEqual([11, 12]);
        expect(result.current.linkedIds).toEqual([11, 12]);
        expect(result.current.usageRefs).toEqual(USAGE.products);
        expect(result.current.dirty).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it("reads nothing while the group is not saved yet", () => {
        const { actions, loadUsage } = makeActions();

        const { result } = renderHook(() => useGroupProductLinks(null, actions));

        expect(loadUsage).not.toHaveBeenCalled();
        expect(result.current.status).toBe("loading");
    });

    it("reports the read failure and retries", async () => {
        const { actions, loadUsage } = makeActions();
        loadUsage.mockRejectedValueOnce(new KeetaApiError("Access Denied", 403)).mockResolvedValueOnce(USAGE);
        const { result } = renderHook(() => useGroupProductLinks(41, actions));

        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error).toBe("Access Denied");

        act(() => result.current.retry());

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(loadUsage).toHaveBeenCalledTimes(2);
        expect(result.current.error).toBeNull();
        expect(result.current.linkedIds).toEqual([11, 12]);
    });

    it("is dirty only when the set changes, not the order", async () => {
        const { result } = await renderReady();

        act(() => result.current.setLinkedIds([12, 11]));
        expect(result.current.dirty).toBe(false);

        act(() => result.current.setLinkedIds([12]));
        expect(result.current.dirty).toBe(true);

        act(() => result.current.setLinkedIds([12, 11, 30]));
        expect(result.current.dirty).toBe(true);
    });

    it("treats a link added in this session as unsaved", async () => {
        const { result } = await renderReady();

        act(() => result.current.setLinkedIds([11, 12, 30]));

        expect(result.current.isSavedLink(11)).toBe(true);
        expect(result.current.isSavedLink(30)).toBe(false);
    });

    it("adopts the answer's products after a save", async () => {
        const { result, replaceGroupProducts } = await renderReady();
        const answer = makeUsage({
            groupId: 41,
            products: [
                { id: 12, code: "spu-12", displayName: "Margherita Medium" },
                { id: 30, code: "spu-30", displayName: "Garlic Bread" },
            ],
        });
        replaceGroupProducts.mockResolvedValue(answer);
        act(() => result.current.setLinkedIds([12, 30]));

        await act(async () => result.current.save());

        expect(replaceGroupProducts).toHaveBeenCalledWith(41, [12, 30]);
        expect(result.current.savedIds).toEqual([12, 30]);
        expect(result.current.linkedIds).toEqual([12, 30]);
        expect(result.current.usageRefs).toEqual(answer.products);
        expect(result.current.dirty).toBe(false);
        expect(result.current.isSavedLink(30)).toBe(true);
    });

    it("rejects with the refusal and keeps the draft", async () => {
        const { result, replaceGroupProducts } = await renderReady();
        const refusal = new KeetaApiError("A group built from your menu stays on Pepperoni Medium", 422);
        replaceGroupProducts.mockRejectedValue(refusal);
        act(() => result.current.setLinkedIds([12]));

        let caught: unknown = null;
        await act(async () => {
            try {
                await result.current.save();
            } catch (failure) {
                caught = failure;
            }
        });

        expect(caught).toBe(refusal);
        expect(result.current.linkedIds).toEqual([12]);
        expect(result.current.savedIds).toEqual([11, 12]);
        expect(result.current.dirty).toBe(true);
    });
});
