import { jest, describe, it, expect } from "@jest/globals";
import { renderHook } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { AuthContextType } from "../../../auth/types";

jest.mock("../../../auth/context/AuthProvider");

import { useAuth } from "../../../auth/context/AuthProvider";
import { defaultAdminTab, useAdminUIState } from "./useAdminUIState";
import type { AdminTabKey } from "./useAdminUIState";

const mockUseAuth = jest.mocked(useAuth);

function authValue(role: StaffRoles | null): AuthContextType {
    return {
        branchId: "branch-1",
        username: "test-user",
        fullName: "Test User",
        userId: 1,
        role,
        logout: jest.fn(),
        login: jest.fn(),
        isAuthLoading: false,
    };
}

const DEFAULTS: Array<[StaffRoles | null, AdminTabKey]> = [
    [StaffRoles.MANAGER, "team"],
    [StaffRoles.SUPER_MANAGER, "board"],
    [StaffRoles.OWNER, "board"],
    [StaffRoles.WORKSTATION, "orders"],
    [StaffRoles.COOK, "orders"],
    [StaffRoles.REVIEWER, "orders"],
    [null, "orders"],
];

describe("defaultAdminTab", () => {
    it.each(DEFAULTS)("maps role %s to the %s surface", (role, expected) => {
        expect(defaultAdminTab(role)).toBe(expected);
    });
});

describe("useAdminUIState", () => {
    it.each(DEFAULTS)("opens on the default surface of role %s (%s)", (role, expected) => {
        mockUseAuth.mockReturnValue(authValue(role));

        const { result } = renderHook(() => useAdminUIState());

        expect(result.current.activeAdminTab).toBe(expected);
    });
});
