import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react";

jest.mock("../../../../shared/api/management");

import { fetchWriteOffMonths } from "../../../../shared/api/management";
import { useWriteOffMonths } from "./useWriteOffMonths";

const mockFetchMonths = jest.mocked(fetchWriteOffMonths);

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("useWriteOffMonths", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("should_not_fetch_when_closed", () => {
        renderHook(() => useWriteOffMonths(false, "b1"));

        expect(mockFetchMonths).not.toHaveBeenCalled();
    });

    it("should_return_the_servers_months_for_the_branch", async () => {
        mockFetchMonths.mockResolvedValue({ months: ["2026-12", "2026-10"] });

        const { result } = renderHook(() => useWriteOffMonths(true, "b1"));
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(mockFetchMonths).toHaveBeenCalledWith("b1");
        expect(result.current.months).toEqual(["2026-12", "2026-10"]);
    });

    it("should_refetch_when_the_branch_changes", async () => {
        mockFetchMonths.mockResolvedValueOnce({ months: ["2026-12"] }).mockResolvedValueOnce({ months: ["2026-12", "2026-11"] });
        const hook = renderHook(({ branchId }: { branchId: string }) => useWriteOffMonths(true, branchId), { initialProps: { branchId: "b1" } });
        await waitFor(() => expect(hook.result.current.months).toEqual(["2026-12"]));

        hook.rerender({ branchId: "b2" });

        await waitFor(() => expect(hook.result.current.months).toEqual(["2026-12", "2026-11"]));
        expect(mockFetchMonths).toHaveBeenLastCalledWith("b2");
    });

    it("should_report_a_prefixed_error_on_failure", async () => {
        mockFetchMonths.mockRejectedValue(new Error("HTTP 500"));

        const { result } = renderHook(() => useWriteOffMonths(true, "b1"));
        await waitFor(() => expect(result.current.error).toBe("Could not load spoilage reports: HTTP 500"));

        expect(result.current.months).toEqual([]);
    });
});
