import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { StaffAdminTO } from "../../staff/types";
import { fetchRosterScores, getMonthlyShiftReport, getStaffAdminList } from "../../../../shared/api/management";
import { useTeamRoster } from "./useTeamRoster";

jest.mock("../../../../shared/api/management");

const mockBranch: IBranch = { id: "b1", externalId: "e1", branchNo: 1, branchName: "Main", locale: "BH", latitude: null, longitude: null };
const branch = mockBranch;
jest.mock("../../_shared/context/ManagementBranchScope", () => ({
    useManagementBranchScope: () => ({ branches: [mockBranch], homeBranch: mockBranch }),
}));

const mockStaff = jest.mocked(getStaffAdminList);
const mockScores = jest.mocked(fetchRosterScores);
const mockReport = jest.mocked(getMonthlyShiftReport);

const person: StaffAdminTO = {
    id: 1, username: "u1", fullName: "Una", role: StaffRoles.COOK, branchId: "b1", pricePerHour: null,
    enabled: true, cprNumber: null, basicSalary: null, housingAllowance: null, transportAllowance: null,
    telegramConnected: false,
};

beforeEach(() => {
    [mockStaff, mockScores, mockReport].forEach((m) => m.mockReset());
});

describe("useTeamRoster", () => {
    it("should call the three sources for the branch and the current month", async () => {
        mockStaff.mockResolvedValue([person]);
        mockScores.mockResolvedValue([{ staffId: 1, score: 90, zone: "GREEN" }]);
        mockReport.mockResolvedValue({ yearMonth: "x", branchNo: 1, periodStart: "", periodEnd: "", summaries: [] });

        const { result } = renderHook(() => useTeamRoster(branch));

        await waitFor(() => expect(result.current.rows).toHaveLength(1));
        expect(mockStaff).toHaveBeenCalledWith("b1");
        expect(mockScores).toHaveBeenCalledWith("b1");
        expect(mockReport).toHaveBeenCalledWith("b1", expect.stringMatching(/^\d{4}-\d{2}$/));
        expect(result.current.rows[0]).toMatchObject({ score: 90, hours: 0 });
    });

    it("should surface an error when a source fails", async () => {
        mockStaff.mockResolvedValue([person]);
        mockScores.mockRejectedValue(new Error("Response: 500"));
        mockReport.mockResolvedValue({ yearMonth: "x", branchNo: 1, periodStart: "", periodEnd: "", summaries: [] });

        const { result } = renderHook(() => useTeamRoster(branch));

        await waitFor(() => expect(result.current.error).toBe("Response: 500"));
        expect(result.current.rows).toEqual([]);
    });
});
