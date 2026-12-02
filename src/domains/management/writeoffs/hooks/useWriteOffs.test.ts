import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { renderHook, act, waitFor } from "@testing-library/react";
import type { CreateWriteOffRequest, WriteOffPageTO, WriteOffPickerTO, WriteOffTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

import {
    createWriteOff,
    deleteWriteOff,
    fetchWriteOffPicker,
    fetchWriteOffs,
} from "../../../../shared/api/management";
import { useWriteOffs, WRITE_OFF_PAGE_SIZE } from "./useWriteOffs";

const mockFetchPicker = jest.mocked(fetchWriteOffPicker);
const mockFetchWriteOffs = jest.mocked(fetchWriteOffs);
const mockCreate = jest.mocked(createWriteOff);
const mockDelete = jest.mocked(deleteWriteOff);

function makeEntry(id: number): WriteOffTO {
    return {
        id,
        itemType: "PRODUCT",
        itemId: 41,
        itemName: `Item ${id}`,
        quantity: 500,
        unit: "GRAMS",
        reason: "SPOILAGE",
        reasonLabel: "Spoilage",
        reasonGroup: "WASTE",
        note: null,
        branchId: "branch-1",
        branchName: "Hidd",
        staffId: 3,
        inputerName: "Ali",
        source: "MANUAL",
        recordedAt: "2026-12-01T13:05:00",
        createdAt: "2026-12-01T13:05:00",
        costMissingReason: null,
        deletable: true,
    };
}

function makePicker(): WriteOffPickerTO {
    return {
        items: [{ itemType: "PRODUCT", itemId: 41, displayName: "Mozzarella", category: null, unit: "GRAMS" }],
        reasons: [{ reason: "SPOILAGE", label: "Spoilage", group: "WASTE" }],
    };
}

function makePage(ids: number[], totalElements: number, page: number = 0): WriteOffPageTO {
    return { items: ids.map(makeEntry), page, size: WRITE_OFF_PAGE_SIZE, totalElements };
}

const REQUEST: CreateWriteOffRequest = {
    itemType: "PRODUCT",
    itemId: 41,
    quantity: 500,
    reason: "SPOILAGE",
    note: null,
    branchId: "branch-1",
};

async function renderOpen(page: WriteOffPageTO = makePage([1, 2], 2)) {
    mockFetchPicker.mockResolvedValue(makePicker());
    mockFetchWriteOffs.mockResolvedValueOnce(page);
    const hook = renderHook(({ open }: { open: boolean }) => useWriteOffs(open), { initialProps: { open: true } });
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    return hook;
}

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("useWriteOffs", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchWriteOffs.mockReset();
    });

    it("should_not_fetch_when_closed", () => {
        renderHook(() => useWriteOffs(false));

        expect(mockFetchPicker).not.toHaveBeenCalled();
        expect(mockFetchWriteOffs).not.toHaveBeenCalled();
    });

    it("should_fetch_picker_and_first_page_when_opened", async () => {
        const { result } = await renderOpen();

        expect(mockFetchPicker).toHaveBeenCalledTimes(1);
        expect(mockFetchWriteOffs).toHaveBeenCalledWith(0, 50);
        expect(result.current.picker).toEqual(makePicker());
        expect(result.current.entries.map(e => e.id)).toEqual([1, 2]);
        expect(result.current.error).toBeNull();
    });

    it("should_fetch_only_the_picker_when_entries_are_not_wanted", async () => {
        mockFetchPicker.mockResolvedValue(makePicker());

        const { result } = renderHook(() => useWriteOffs(true, false));
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(mockFetchPicker).toHaveBeenCalledTimes(1);
        expect(mockFetchWriteOffs).not.toHaveBeenCalled();
        expect(result.current.entries).toEqual([]);
        expect(result.current.hasMore).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it("should_be_loading_while_the_first_requests_are_in_flight", () => {
        mockFetchPicker.mockReturnValue(new Promise<WriteOffPickerTO>(() => {}));
        mockFetchWriteOffs.mockReturnValue(new Promise<WriteOffPageTO>(() => {}));

        const { result } = renderHook(() => useWriteOffs(true));

        expect(result.current.loading).toBe(true);
    });

    it("should_keep_the_list_when_only_the_picker_fails", async () => {
        mockFetchPicker.mockRejectedValue(new Error("HTTP 500"));
        mockFetchWriteOffs.mockResolvedValue(makePage([1], 1));

        const { result } = renderHook(() => useWriteOffs(true));
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(result.current.picker).toBeNull();
        expect(result.current.entries.map(e => e.id)).toEqual([1]);
        expect(result.current.error).toBe("Could not load the item list: HTTP 500");
    });

    it("should_keep_the_picker_when_only_the_list_fails", async () => {
        mockFetchPicker.mockResolvedValue(makePicker());
        mockFetchWriteOffs.mockRejectedValue(new Error("HTTP 503"));

        const { result } = renderHook(() => useWriteOffs(true));
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(result.current.picker).toEqual(makePicker());
        expect(result.current.error).toBe("Could not load spoilage entries: HTTP 503");
    });

    it("should_join_both_errors_when_both_fail", async () => {
        mockFetchPicker.mockRejectedValue(new Error("A"));
        mockFetchWriteOffs.mockRejectedValue(new Error("B"));

        const { result } = renderHook(() => useWriteOffs(true));
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(result.current.error).toBe("Could not load the item list: A · Could not load spoilage entries: B");
    });

    it("should_clear_the_error_when_clearError_is_called", async () => {
        mockFetchPicker.mockRejectedValue(new Error("A"));
        mockFetchWriteOffs.mockResolvedValue(makePage([], 0));
        const { result } = renderHook(() => useWriteOffs(true));
        await waitFor(() => expect(result.current.error).not.toBeNull());

        act(() => result.current.clearError());

        expect(result.current.error).toBeNull();
    });

    it("should_append_page_one_and_drop_duplicates_when_loadMore_is_called", async () => {
        const { result } = await renderOpen(makePage([1, 2], 4));
        expect(result.current.hasMore).toBe(true);
        mockFetchWriteOffs.mockResolvedValueOnce(makePage([2, 3, 4], 4, 1));

        act(() => result.current.loadMore());

        await waitFor(() => expect(result.current.loadingMore).toBe(false));
        expect(mockFetchWriteOffs).toHaveBeenLastCalledWith(1, 50);
        expect(result.current.entries.map(e => e.id)).toEqual([1, 2, 3, 4]);
    });

    it("should_report_no_more_when_entries_reach_totalElements", async () => {
        const { result } = await renderOpen(makePage([1, 2], 2));

        expect(result.current.hasMore).toBe(false);
        act(() => result.current.loadMore());

        expect(mockFetchWriteOffs).toHaveBeenCalledTimes(1);
    });

    it("should_stop_paging_when_a_page_comes_back_empty", async () => {
        const { result } = await renderOpen(makePage([1, 2], 3));
        mockFetchWriteOffs.mockResolvedValueOnce(makePage([], 3, 1));

        act(() => result.current.loadMore());

        await waitFor(() => expect(result.current.hasMore).toBe(false));
    });

    it("should_set_the_list_error_when_loadMore_fails", async () => {
        const { result } = await renderOpen(makePage([1, 2], 4));
        mockFetchWriteOffs.mockRejectedValueOnce(new Error("HTTP 500"));

        act(() => result.current.loadMore());

        await waitFor(() => expect(result.current.error).toBe("Could not load spoilage entries: HTTP 500"));
        expect(result.current.entries.map(e => e.id)).toEqual([1, 2]);
    });

    it("should_put_the_created_entry_first_and_count_it", async () => {
        const { result } = await renderOpen(makePage([1, 2], 4));
        mockCreate.mockResolvedValue(makeEntry(9));

        let created: WriteOffTO | undefined;
        await act(async () => {
            created = await result.current.create(REQUEST);
        });

        expect(mockCreate).toHaveBeenCalledWith(REQUEST);
        expect(created?.id).toBe(9);
        expect(result.current.entries.map(e => e.id)).toEqual([9, 1, 2]);
        // 3 loaded of 5 in total: paging continues.
        expect(result.current.hasMore).toBe(true);
    });

    it("should_rethrow_and_leave_state_when_create_fails", async () => {
        const { result } = await renderOpen(makePage([1, 2], 2));
        const failure = new Error("it no longer exists — reload the page");
        mockCreate.mockRejectedValue(failure);

        await act(async () => {
            await expect(result.current.create(REQUEST)).rejects.toBe(failure);
        });

        expect(result.current.entries.map(e => e.id)).toEqual([1, 2]);
        expect(result.current.hasMore).toBe(false);
    });

    it("should_drop_the_removed_entry_and_uncount_it", async () => {
        const { result } = await renderOpen(makePage([1, 2], 3));
        mockDelete.mockResolvedValue(undefined);

        await act(async () => {
            await result.current.remove(1);
        });

        expect(mockDelete).toHaveBeenCalledWith(1);
        expect(result.current.entries.map(e => e.id)).toEqual([2]);
        // 1 loaded of 2 in total.
        expect(result.current.hasMore).toBe(true);
    });

    it("should_rethrow_when_remove_fails", async () => {
        const { result } = await renderOpen(makePage([1, 2], 2));
        const failure = new Error("you don't have permission to change this");
        mockDelete.mockRejectedValue(failure);

        await act(async () => {
            await expect(result.current.remove(1)).rejects.toBe(failure);
        });

        expect(result.current.entries.map(e => e.id)).toEqual([1, 2]);
    });

    it("should_reset_everything_when_closed", async () => {
        mockFetchPicker.mockRejectedValue(new Error("A"));
        mockFetchWriteOffs.mockResolvedValue(makePage([1, 2], 5));
        const { result, rerender } = renderHook(({ open }: { open: boolean }) => useWriteOffs(open), {
            initialProps: { open: true },
        });
        await waitFor(() => expect(result.current.loading).toBe(false));

        rerender({ open: false });

        expect(result.current.entries).toEqual([]);
        expect(result.current.picker).toBeNull();
        expect(result.current.error).toBeNull();
        expect(result.current.hasMore).toBe(false);
        expect(result.current.loading).toBe(false);
    });

    it("should_load_again_when_reopened", async () => {
        const { result, rerender } = await renderOpen(makePage([1], 1));
        rerender({ open: false });
        mockFetchWriteOffs.mockResolvedValueOnce(makePage([5], 1));

        rerender({ open: true });

        await waitFor(() => expect(result.current.entries.map(e => e.id)).toEqual([5]));
        expect(mockFetchWriteOffs).toHaveBeenCalledTimes(2);
    });

    it("should_ignore_a_response_that_arrives_after_close", async () => {
        let resolvePage: (page: WriteOffPageTO) => void = () => undefined;
        mockFetchPicker.mockResolvedValue(makePicker());
        mockFetchWriteOffs.mockReturnValue(new Promise<WriteOffPageTO>(resolve => { resolvePage = resolve; }));
        const { result, rerender } = renderHook(({ open }: { open: boolean }) => useWriteOffs(open), {
            initialProps: { open: true },
        });

        rerender({ open: false });
        await act(async () => {
            resolvePage(makePage([1], 1));
        });

        expect(result.current.entries).toEqual([]);
        expect(result.current.picker).toBeNull();
        expect(result.current.loading).toBe(false);
    });
});
