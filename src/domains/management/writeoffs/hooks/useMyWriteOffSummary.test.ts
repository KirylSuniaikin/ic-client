import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react";
import { fetchMyWriteOffSummary } from "../../../../shared/api/management";
import { useMyWriteOffSummary } from "./useMyWriteOffSummary";

jest.mock("../../../../shared/api/management");

const mockSummary = jest.mocked(fetchMyWriteOffSummary);

beforeEach(() => {
    mockSummary.mockReset();
});

describe("useMyWriteOffSummary", () => {
    it("fetches once and exposes the summary", async () => {
        const data = { month: "2026-12", entryCount: 7, totalCost: 4.35, uncostedLines: 0 };
        mockSummary.mockResolvedValue(data);

        const { result } = renderHook(() => useMyWriteOffSummary());

        await waitFor(() => expect(result.current.summary).toEqual(data));
        expect(mockSummary).toHaveBeenCalledTimes(1);
    });

    it("surfaces an error and no summary", async () => {
        mockSummary.mockRejectedValue(new Error("HTTP 403"));

        const { result } = renderHook(() => useMyWriteOffSummary());

        await waitFor(() => expect(result.current.error).toBe("HTTP 403"));
        expect(result.current.summary).toBeNull();
    });

    it("refetches on refresh", async () => {
        mockSummary.mockResolvedValue({ month: "2026-12", entryCount: 0, totalCost: 0, uncostedLines: 0 });
        const { result } = renderHook(() => useMyWriteOffSummary());
        await waitFor(() => expect(result.current.summary).not.toBeNull());

        result.current.refresh();

        await waitFor(() => expect(mockSummary).toHaveBeenCalledTimes(2));
    });
});
