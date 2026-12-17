import { jest, describe, it, expect, beforeEach, beforeAll, afterEach } from "@jest/globals";
import { renderHook, act, waitFor } from "@testing-library/react";
import type { WriteOffReportEntriesTO, WriteOffTO } from "../types";
import { NO_FILTERS } from "../writeOffReportRows";
import type { WriteOffFilters, WriteOffSort } from "../writeOffReportRows";
import { fetchWriteOffReportEntries } from "../../../../shared/api/management";
import { ITEM_SEARCH_DEBOUNCE_MS, WRITE_OFF_PAGE_SIZE, useWriteOffReportEntries } from "./useWriteOffReportEntries";

// Hoisted above the imports by babel-jest.
jest.mock("../../../../shared/api/management");

const mockFetch = jest.mocked(fetchWriteOffReportEntries);

function entry(id: number): WriteOffTO {
    return {
        id, itemType: "PRODUCT", itemId: 1, itemName: `Item ${id}`, quantity: 1, unit: "PIECES",
        reason: "SPOILAGE", reasonLabel: "Spoilage", reasonGroup: "WASTE", note: null,
        branchId: "b1", branchName: "Main", staffId: 3, inputerName: "Ali", source: "MANUAL",
        recordedAt: "2026-12-01T10:00:00", createdAt: "2026-12-01T10:00:00", costMissingReason: null, deletable: false,
    };
}

function page(ids: number[], overrides: Partial<WriteOffReportEntriesTO> = {}): WriteOffReportEntriesTO {
    return {
        reportId: 1, month: "2026-12", from: "2026-12-01", to: "2026-12-31", showMoney: false,
        entries: ids.map(entry), entryCosts: {}, page: 0, size: WRITE_OFF_PAGE_SIZE,
        totalElements: ids.length, hasMore: false, totalCost: null, uncostedLines: 0,
        inputerOptions: [], reasonOptions: [],
        ...overrides,
    };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(r => { resolve = r; });
    return { promise, resolve };
}

type Props = { month: string | null; filters: WriteOffFilters; sort: WriteOffSort | null };

function renderEntries(initial: Partial<Props> = {}) {
    return renderHook(
        ({ month, filters, sort }: Props) => useWriteOffReportEntries(month, "b1", filters, sort),
        { initialProps: { month: "2026-12", filters: NO_FILTERS, sort: null, ...initial } },
    );
}

const ids = (entries: WriteOffTO[]): number[] => entries.map(e => e.id);

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("useWriteOffReportEntries", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("should_not_fetch_without_a_month", () => {
        renderEntries({ month: null });

        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("should_fetch_the_first_page_with_the_filters_and_sort", async () => {
        mockFetch.mockResolvedValue(page([1, 2]));

        const { result } = renderEntries({
            filters: { inputers: ["staff-3"], reasons: ["SPOILAGE"], item: "" },
            sort: { column: "cost", dir: "desc" },
        });
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(mockFetch).toHaveBeenCalledWith("b1", "2026-12", {
            page: 0, size: WRITE_OFF_PAGE_SIZE, sort: { column: "cost", dir: "desc" },
            inputers: ["staff-3"], reasons: ["SPOILAGE"], item: "",
        });
        expect(ids(result.current.entries)).toEqual([1, 2]);
    });

    it("should_append_the_next_page_on_loadMore_and_drop_a_repeated_row", async () => {
        mockFetch.mockResolvedValueOnce(page([1, 2], { hasMore: true, entryCosts: { "1": 1 } }))
            .mockResolvedValueOnce(page([2, 3], { page: 1, entryCosts: { "3": 3 } }));
        const { result } = renderEntries();
        await waitFor(() => expect(result.current.hasMore).toBe(true));

        act(() => result.current.loadMore());

        await waitFor(() => expect(ids(result.current.entries)).toEqual([1, 2, 3]));
        expect(mockFetch).toHaveBeenLastCalledWith("b1", "2026-12", expect.objectContaining({ page: 1, size: WRITE_OFF_PAGE_SIZE }));
        expect(result.current.entryCosts).toEqual({ "1": 1, "3": 3 });
        expect(result.current.hasMore).toBe(false);
    });

    it("should_ask_for_one_page_at_a_time_when_loadMore_is_called_twice", async () => {
        const second = deferred<WriteOffReportEntriesTO>();
        mockFetch.mockResolvedValueOnce(page([1], { hasMore: true })).mockReturnValueOnce(second.promise);
        const { result } = renderEntries();
        await waitFor(() => expect(result.current.hasMore).toBe(true));

        act(() => {
            result.current.loadMore();
            result.current.loadMore();
        });

        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(result.current.loadingMore).toBe(true);
        await act(async () => second.resolve(page([2])));
        expect(result.current.loadingMore).toBe(false);
    });

    it("should_refetch_from_page_one_when_a_filter_changes", async () => {
        mockFetch.mockResolvedValueOnce(page([1, 2], { hasMore: true })).mockResolvedValueOnce(page([3], { hasMore: true }))
            .mockResolvedValueOnce(page([7]));
        const view = renderEntries();
        await waitFor(() => expect(view.result.current.hasMore).toBe(true));
        act(() => view.result.current.loadMore());
        await waitFor(() => expect(ids(view.result.current.entries)).toEqual([1, 2, 3]));

        view.rerender({ month: "2026-12", filters: { ...NO_FILTERS, reasons: ["TESTING"] }, sort: null });

        await waitFor(() => expect(ids(view.result.current.entries)).toEqual([7]));
        expect(mockFetch).toHaveBeenLastCalledWith("b1", "2026-12", expect.objectContaining({ page: 0, reasons: ["TESTING"] }));
    });

    it("should_not_refetch_when_the_same_filters_come_as_new_arrays", async () => {
        mockFetch.mockResolvedValue(page([1]));
        const view = renderEntries({ filters: { inputers: ["staff-3"], reasons: [], item: "" } });
        await waitFor(() => expect(view.result.current.loading).toBe(false));

        view.rerender({ month: "2026-12", filters: { inputers: ["staff-3"], reasons: [], item: "" }, sort: null });

        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("should_drop_a_stale_first_page_that_lands_after_a_newer_one", async () => {
        const slow = deferred<WriteOffReportEntriesTO>();
        mockFetch.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(page([9]));
        const view = renderEntries();

        view.rerender({ month: "2026-12", filters: NO_FILTERS, sort: { column: "item", dir: "asc" } });
        await waitFor(() => expect(ids(view.result.current.entries)).toEqual([9]));
        await act(async () => slow.resolve(page([1, 2])));

        expect(ids(view.result.current.entries)).toEqual([9]);
        expect(view.result.current.loading).toBe(false);
    });

    it("should_drop_a_later_page_of_the_old_query_once_the_filters_changed", async () => {
        const oldPage = deferred<WriteOffReportEntriesTO>();
        mockFetch.mockResolvedValueOnce(page([1], { hasMore: true })).mockReturnValueOnce(oldPage.promise)
            .mockResolvedValueOnce(page([5]));
        const view = renderEntries();
        await waitFor(() => expect(view.result.current.hasMore).toBe(true));
        act(() => view.result.current.loadMore());

        view.rerender({ month: "2026-12", filters: { ...NO_FILTERS, inputers: ["staff-4"] }, sort: null });
        await waitFor(() => expect(ids(view.result.current.entries)).toEqual([5]));
        await act(async () => oldPage.resolve(page([2])));

        expect(ids(view.result.current.entries)).toEqual([5]);
    });

    it("should_wait_for_a_pause_in_the_item_search_but_clear_it_at_once", async () => {
        jest.useFakeTimers();
        mockFetch.mockResolvedValue(page([1]));
        const view = renderEntries();
        await act(async () => undefined);
        expect(mockFetch).toHaveBeenCalledTimes(1);

        view.rerender({ month: "2026-12", filters: { ...NO_FILTERS, item: "do" }, sort: null });
        view.rerender({ month: "2026-12", filters: { ...NO_FILTERS, item: "dough" }, sort: null });
        await act(async () => { jest.advanceTimersByTime(ITEM_SEARCH_DEBOUNCE_MS - 1); });
        expect(mockFetch).toHaveBeenCalledTimes(1);
        await act(async () => { jest.advanceTimersByTime(1); });
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(mockFetch).toHaveBeenLastCalledWith("b1", "2026-12", expect.objectContaining({ item: "dough", page: 0 }));

        view.rerender({ month: "2026-12", filters: NO_FILTERS, sort: null });
        await act(async () => undefined);
        expect(mockFetch).toHaveBeenCalledTimes(3);
        expect(mockFetch).toHaveBeenLastCalledWith("b1", "2026-12", expect.objectContaining({ item: "" }));
    });

    it("should_reload_every_row_already_scrolled_in_from_the_first_page", async () => {
        const first = Array.from({ length: WRITE_OFF_PAGE_SIZE }, (_, i) => i + 1);
        mockFetch.mockResolvedValueOnce(page(first, { hasMore: true }))
            .mockResolvedValueOnce(page([WRITE_OFF_PAGE_SIZE + 1, WRITE_OFF_PAGE_SIZE + 2], { page: 1 }))
            .mockResolvedValueOnce(page([...first, WRITE_OFF_PAGE_SIZE + 1]));
        const { result } = renderEntries();
        await waitFor(() => expect(result.current.hasMore).toBe(true));
        act(() => result.current.loadMore());
        await waitFor(() => expect(result.current.entries).toHaveLength(WRITE_OFF_PAGE_SIZE + 2));

        act(() => result.current.reload());

        await waitFor(() => expect(result.current.entries).toHaveLength(WRITE_OFF_PAGE_SIZE + 1));
        expect(mockFetch).toHaveBeenLastCalledWith("b1", "2026-12", expect.objectContaining({ page: 0, size: 2 * WRITE_OFF_PAGE_SIZE }));
    });

    it("should_drop_the_rows_when_the_month_is_cleared", async () => {
        mockFetch.mockResolvedValue(page([1]));
        const view = renderEntries();
        await waitFor(() => expect(view.result.current.report).not.toBeNull());

        view.rerender({ month: null, filters: NO_FILTERS, sort: null });

        await waitFor(() => expect(view.result.current.report).toBeNull());
        expect(view.result.current.entries).toEqual([]);
    });

    it("should_report_a_prefixed_error_on_failure", async () => {
        mockFetch.mockRejectedValue(new Error("HTTP 403"));

        const { result } = renderEntries();

        await waitFor(() => expect(result.current.error).toBe("Could not load spoilage entries: HTTP 403"));
    });
});
