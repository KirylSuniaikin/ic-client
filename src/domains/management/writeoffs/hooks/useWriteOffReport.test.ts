import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { renderHook, act, waitFor } from "@testing-library/react";
import type { WriteOffMonthReportTO, WriteOffReportGroupTO } from "../types";

jest.mock("../../../../shared/api/management");

import { fetchWriteOffReport } from "../../../../shared/api/management";
import { useWriteOffReport } from "./useWriteOffReport";

const mockFetchReport = jest.mocked(fetchWriteOffReport);

const GROUP: WriteOffReportGroupTO = { staffId: 1, name: "Ali", entryCount: 0, totalCost: null, uncostedLines: 0, entries: [] };

function makeReport(month: string): WriteOffMonthReportTO {
    return { month, from: `${month}-01`, to: `${month}-28`, me: GROUP, shop: GROUP, others: [] };
}

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("useWriteOffReport", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("should_not_fetch_without_a_month", () => {
        renderHook(() => useWriteOffReport(null, "b1"));

        expect(mockFetchReport).not.toHaveBeenCalled();
    });

    it("should_fetch_the_report_of_the_month_and_branch", async () => {
        mockFetchReport.mockResolvedValue(makeReport("2026-12"));

        const { result } = renderHook(() => useWriteOffReport("2026-12", "b1"));
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(mockFetchReport).toHaveBeenCalledWith("b1", "2026-12");
        expect(result.current.report).toEqual(makeReport("2026-12"));
    });

    it("should_refetch_on_reload", async () => {
        mockFetchReport.mockResolvedValue(makeReport("2026-12"));
        const { result } = renderHook(() => useWriteOffReport("2026-12", "b1"));
        await waitFor(() => expect(result.current.loading).toBe(false));

        act(() => result.current.reload());

        await waitFor(() => expect(mockFetchReport).toHaveBeenCalledTimes(2));
    });

    it("should_drop_the_report_when_the_month_is_cleared", async () => {
        mockFetchReport.mockResolvedValue(makeReport("2026-12"));
        const hook = renderHook(({ month }: { month: string | null }) => useWriteOffReport(month, "b1"), { initialProps: { month: "2026-12" as string | null } });
        await waitFor(() => expect(hook.result.current.report).not.toBeNull());

        hook.rerender({ month: null });

        await waitFor(() => expect(hook.result.current.report).toBeNull());
    });

    it("should_report_a_prefixed_error_on_failure", async () => {
        mockFetchReport.mockRejectedValue(new Error("HTTP 403"));

        const { result } = renderHook(() => useWriteOffReport("2026-12", "b1"));
        await waitFor(() => expect(result.current.error).toBe("Could not load spoilage entries: HTTP 403"));
    });
});
