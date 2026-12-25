import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { StaffAdminTO } from "../../staff/types";

type MockAccounts = { staff: StaffAdminTO[]; loading: boolean; error: string | null; refresh: () => void };
const mockUseStaffAccounts = jest.fn<MockAccounts, [string | undefined]>();
jest.mock("../../staff/hooks/useStaffAccounts", () => ({
    useStaffAccounts: (branchId: string | undefined) => mockUseStaffAccounts(branchId),
}));

function mockDisciplineDrawer({ target, open }: { target: StaffAdminTO | null; open: boolean }): JSX.Element {
    return <div data-testid="discipline-drawer" data-open={String(open)} data-target={String(target?.id ?? "")} />;
}
jest.mock("./DisciplineDrawer", () => ({ __esModule: true, default: mockDisciplineDrawer }));

import DisciplineReviewLink from "./DisciplineReviewLink";

function person(id: number): StaffAdminTO {
    return {
        id, username: `u${id}`, fullName: `Person ${id}`, role: StaffRoles.COOK, branchId: "b1", pricePerHour: null,
        enabled: true, cprNumber: null, basicSalary: null, housingAllowance: null, transportAllowance: null,
        telegramConnected: false,
    };
}

function accounts(staff: StaffAdminTO[], loading: boolean = false, error: string | null = null): MockAccounts {
    return { staff, loading, error, refresh: jest.fn() };
}

describe("DisciplineReviewLink", () => {
    beforeEach(() => jest.clearAllMocks());

    it("opens the named employee's discipline drawer", () => {
        mockUseStaffAccounts.mockReturnValue(accounts([person(3), person(7)]));
        render(<DisciplineReviewLink staffId={7} role={StaffRoles.OWNER} branchId="b1" onClose={jest.fn()} />);

        expect(screen.getByTestId("discipline-drawer").dataset.target).toBe("7");
    });

    it("reads every branch for a city role and only the own branch for a manager", () => {
        mockUseStaffAccounts.mockReturnValue(accounts([]));
        render(<DisciplineReviewLink staffId={7} role={StaffRoles.SUPER_MANAGER} branchId="b1" onClose={jest.fn()} />);
        render(<DisciplineReviewLink staffId={7} role={StaffRoles.MANAGER} branchId="b1" onClose={jest.fn()} />);

        expect(mockUseStaffAccounts).toHaveBeenCalledWith(undefined);
        expect(mockUseStaffAccounts).toHaveBeenCalledWith("b1");
    });

    it("closes itself when the person is not on the caller's list", () => {
        const onClose = jest.fn();
        mockUseStaffAccounts.mockReturnValue(accounts([person(3)]));
        render(<DisciplineReviewLink staffId={7} role={StaffRoles.MANAGER} branchId="b1" onClose={onClose} />);

        expect(screen.queryByTestId("discipline-drawer")).toBeNull();
        expect(onClose).toHaveBeenCalled();
    });

    it("closes itself when the list cannot be read", () => {
        const onClose = jest.fn();
        mockUseStaffAccounts.mockReturnValue(accounts([], false, "Response: 403"));
        render(<DisciplineReviewLink staffId={7} role={StaffRoles.MANAGER} branchId="b1" onClose={onClose} />);

        expect(onClose).toHaveBeenCalled();
    });
});
