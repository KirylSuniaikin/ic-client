import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react";

import { useBranchWorkingHours } from "./useBranchWorkingHours";
import { getWorkingHours } from "../../../../shared/api/management";
import type { WorkingHoursSchedule } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { EMPTY_WEEK } from "../utils/keetaSellingTime";

jest.mock("../../../../shared/api/management");

const mockGet = jest.mocked(getWorkingHours);
const SCHEDULE: WorkingHoursSchedule = { ...EMPTY_WEEK, Monday: { isOpen: true, shifts: [["12:00", "24:00"]] } };

beforeEach(() => {
    mockGet.mockResolvedValue({ branchId: "branch-a", schedule: SCHEDULE, updatedAt: "2026-12-01T00:00:00Z" });
});

describe("useBranchWorkingHours", () => {
    it("reads the branch's working hours once", async () => {
        const { result } = renderHook(() => useBranchWorkingHours("branch-a"));

        await waitFor(() => expect(result.current).toEqual(SCHEDULE));
        expect(mockGet).toHaveBeenCalledTimes(1);
        expect(mockGet).toHaveBeenCalledWith("branch-a");
    });

    it("asks nothing without a branch", () => {
        const { result } = renderHook(() => useBranchWorkingHours(null));

        expect(result.current).toBeNull();
        expect(mockGet).not.toHaveBeenCalled();
    });

    it("stays null when the branch has no working hours set", async () => {
        mockGet.mockResolvedValue(null);
        const { result } = renderHook(() => useBranchWorkingHours("branch-a"));

        await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));
        expect(result.current).toBeNull();
    });

    it("logs a failed read and stays null, so the caller keeps its own default", async () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        const failure = new Error("HTTP 500");
        mockGet.mockRejectedValue(failure);
        const { result } = renderHook(() => useBranchWorkingHours("branch-a"));

        await waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
        expect(warn.mock.calls[0][1]).toBe(failure);
        expect(result.current).toBeNull();
        warn.mockRestore();
    });
});
