import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react";
import { fetchMyMonthHours } from "../../../../shared/api/management";
import { useMyMonthHours } from "./useMyMonthHours";

jest.mock("../../../../shared/api/management");

const mockHours = jest.mocked(fetchMyMonthHours);

beforeEach(() => {
    mockHours.mockReset();
});

describe("useMyMonthHours", () => {
    it("calls fetchMyMonthHours once and exposes the response", async () => {
        const data = { periodStart: "2026-11-01", periodEnd: "2026-11-11", totalHours: 42 };
        mockHours.mockResolvedValue(data);

        const { result } = renderHook(() => useMyMonthHours(true));

        await waitFor(() => expect(result.current.hours).toEqual(data));
        expect(mockHours).toHaveBeenCalledTimes(1);
    });

    it("surfaces an error", async () => {
        mockHours.mockRejectedValue(new Error("down"));

        const { result } = renderHook(() => useMyMonthHours(true));

        await waitFor(() => expect(result.current.error).toBe("down"));
        expect(result.current.hours).toBeNull();
    });

    it("makes no request and exposes no hours while disabled", () => {
        const { result } = renderHook(() => useMyMonthHours(false));

        expect(mockHours).not.toHaveBeenCalled();
        expect(result.current.hours).toBeNull();
        expect(result.current.loading).toBe(false);
    });

    it("fetches exactly once when toggled from disabled to enabled", async () => {
        const data = { periodStart: "2026-11-01", periodEnd: "2026-11-11", totalHours: 7 };
        mockHours.mockResolvedValue(data);

        const { result, rerender } = renderHook(({ enabled }: { enabled: boolean }) => useMyMonthHours(enabled), {
            initialProps: { enabled: false },
        });
        expect(mockHours).not.toHaveBeenCalled();

        rerender({ enabled: true });

        await waitFor(() => expect(result.current.hours).toEqual(data));
        expect(mockHours).toHaveBeenCalledTimes(1);
    });
});
