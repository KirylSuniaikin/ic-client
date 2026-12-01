import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { renderHook, act, waitFor } from "@testing-library/react";
import type { ShiftDateRange } from "../../shift/types";
import type { WriteOffStaffViewTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

import { fetchWriteOffsByStaff } from "../../../../shared/api/management";
import { useWriteOffStaffView } from "./useWriteOffStaffView";

const mockFetchByStaff = jest.mocked(fetchWriteOffsByStaff);

function makeView(from: string, to: string): WriteOffStaffViewTO {
    return { from, to, staff: [] };
}

type Props = { open: boolean; range: ShiftDateRange | null };

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("useWriteOffStaffView", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchByStaff.mockReset();
    });

    it("should_not_fetch_when_closed", () => {
        renderHook(() => useWriteOffStaffView(false, "branch-1", null));

        expect(mockFetchByStaff).not.toHaveBeenCalled();
    });

    it("should_fetch_the_server_default_window_when_no_range_is_given", async () => {
        mockFetchByStaff.mockResolvedValue(makeView("2026-12-01", "2026-12-15"));

        const { result } = renderHook(() => useWriteOffStaffView(true, "branch-1", null));
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(mockFetchByStaff).toHaveBeenCalledWith("branch-1", undefined);
        expect(result.current.view).toEqual(makeView("2026-12-01", "2026-12-15"));
        expect(result.current.error).toBeNull();
    });

    it("should_refetch_with_the_range_when_it_changes", async () => {
        mockFetchByStaff.mockResolvedValue(makeView("2026-12-01", "2026-12-15"));
        const hook = renderHook(({ open, range }: Props) => useWriteOffStaffView(open, "branch-1", range),
            { initialProps: { open: true, range: null } });
        await waitFor(() => expect(hook.result.current.loading).toBe(false));

        hook.rerender({ open: true, range: { from: "2026-11-01", to: "2026-11-30" } });

        await waitFor(() => expect(mockFetchByStaff).toHaveBeenLastCalledWith(
            "branch-1", { from: "2026-11-01", to: "2026-11-30" }));
    });

    it("should_ignore_a_stale_response_when_the_range_changed_meanwhile", async () => {
        let resolveFirst: (view: WriteOffStaffViewTO) => void = () => undefined;
        mockFetchByStaff.mockReturnValueOnce(new Promise<WriteOffStaffViewTO>(resolve => { resolveFirst = resolve; }));
        mockFetchByStaff.mockResolvedValueOnce(makeView("2026-11-01", "2026-11-30"));
        const hook = renderHook(({ open, range }: Props) => useWriteOffStaffView(open, "branch-1", range),
            { initialProps: { open: true, range: null } });

        hook.rerender({ open: true, range: { from: "2026-11-01", to: "2026-11-30" } });
        await waitFor(() => expect(hook.result.current.view?.from).toBe("2026-11-01"));
        await act(async () => resolveFirst(makeView("2026-12-01", "2026-12-15")));

        expect(hook.result.current.view?.from).toBe("2026-11-01");
    });

    it("should_report_an_error_when_the_fetch_fails", async () => {
        mockFetchByStaff.mockRejectedValue(new Error("HTTP 403"));

        const { result } = renderHook(() => useWriteOffStaffView(true, "branch-1", null));
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(result.current.error).toBe("Could not load spoilage entries: HTTP 403");
        act(() => result.current.clearError());
        expect(result.current.error).toBeNull();
    });

    it("should_refetch_when_reload_is_called", async () => {
        mockFetchByStaff.mockResolvedValue(makeView("2026-12-01", "2026-12-15"));
        const { result } = renderHook(() => useWriteOffStaffView(true, "branch-1", null));
        await waitFor(() => expect(result.current.loading).toBe(false));

        act(() => result.current.reload());

        await waitFor(() => expect(mockFetchByStaff).toHaveBeenCalledTimes(2));
    });
});
