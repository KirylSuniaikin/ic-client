import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { fetchStaffLearning, fetchTeamLearning } from "../api";
import { LearningApiError } from "../types";
import { makeMember, makeTeamPage } from "../learningFixtures.testutil";
import { useStaffLearning, useTeamFilterOptions, useTeamPeople } from "./useTeamLearning";

jest.mock("../api");
const team = jest.mocked(fetchTeamLearning);
const staff = jest.mocked(fetchStaffLearning);

beforeEach(() => {
    jest.resetAllMocks();
});

describe("useTeamPeople", () => {
    it("sends the filters with page 0 and size 25", async () => {
        team.mockResolvedValue(makeTeamPage([makeMember(1)]));

        renderHook(() => useTeamPeople({ branchId: "b1", role: "WAITER" }));
        await act(async () => undefined);

        expect(team).toHaveBeenCalledWith({ branchId: "b1", role: "WAITER", page: 0, size: 25 });
    });

    it("appends page 1 on Show more while there are more people", async () => {
        team.mockResolvedValueOnce(makeTeamPage([makeMember(1), makeMember(2)], { total: 3 }));
        team.mockResolvedValueOnce(makeTeamPage([makeMember(3)], { total: 3, page: 1 }));
        const { result } = renderHook(() => useTeamPeople({}));
        await act(async () => undefined);
        expect(result.current.hasMore).toBe(true);

        await act(async () => result.current.showMore());

        expect(team).toHaveBeenLastCalledWith({ branchId: undefined, role: undefined, page: 1, size: 25 });
        expect(result.current.items.map((m) => m.staffId)).toEqual([1, 2, 3]);
        expect(result.current.hasMore).toBe(false);
    });

    it("resets to page 0 and replaces the items when a filter changes", async () => {
        team.mockResolvedValueOnce(makeTeamPage([makeMember(1)]));
        team.mockResolvedValueOnce(makeTeamPage([makeMember(9)]));
        const { result, rerender } = renderHook(({ role }: { role?: string }) => useTeamPeople({ role }), {
            initialProps: {} as { role?: string },
        });
        await act(async () => undefined);

        rerender({ role: "COOK" });
        await act(async () => undefined);

        expect(team).toHaveBeenLastCalledWith({ branchId: undefined, role: "COOK", page: 0, size: 25 });
        expect(result.current.items.map((m) => m.staffId)).toEqual([9]);
    });

    it("exposes the failure", async () => {
        team.mockRejectedValue(new LearningApiError(403, "permission_denied", null, "no"));
        const { result } = renderHook(() => useTeamPeople({}));
        await act(async () => undefined);

        expect(result.current.error).toEqual({ status: 403, code: "permission_denied" });
    });
});

describe("useStaffLearning", () => {
    it("reports a 404 staff_not_found", async () => {
        staff.mockRejectedValue(new LearningApiError(404, "staff_not_found", null, "x"));
        const { result } = renderHook(() => useStaffLearning(7));
        await act(async () => undefined);

        expect(staff).toHaveBeenCalledWith(7);
        expect(result.current.error).toEqual({ status: 404, code: "staff_not_found" });
    });
});

describe("useTeamFilterOptions", () => {
    it("reads the options with a one-row call", async () => {
        team.mockResolvedValue(makeTeamPage([]));
        const { result } = renderHook(() => useTeamFilterOptions({ branchId: "b1" }));
        await act(async () => undefined);

        expect(team).toHaveBeenCalledWith({ branchId: "b1", role: undefined, size: 1 });
        expect(result.current.branches).toHaveLength(2);
        expect(result.current.roles).toHaveLength(2);
    });
});
