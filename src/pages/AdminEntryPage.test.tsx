import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { StaffRoles } from "../domains/auth/types";

const mockAuth: { role: StaffRoles | null } = { role: null };
jest.mock("../domains/auth/context/AuthProvider", () => ({
    useAuth: (): { role: StaffRoles | null } => mockAuth,
}));

jest.mock("./AdminHomePage", () => ({
    __esModule: true,
    default: (): JSX.Element => <div data-testid="admin-home" />,
}));

jest.mock("./PersonalAccountPage", () => ({
    __esModule: true,
    default: (): JSX.Element => <div data-testid="personal-account" />,
}));

import AdminEntryPage from "./AdminEntryPage";

describe("AdminEntryPage", () => {
    it("mounts the personal account, and not the order desk, for a COOK", () => {
        mockAuth.role = StaffRoles.COOK;

        render(<AdminEntryPage />);

        expect(screen.getByTestId("personal-account")).toBeTruthy();
        expect(screen.queryByTestId("admin-home")).toBeNull();
    });

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER, StaffRoles.REVIEWER, StaffRoles.WORKSTATION])(
        "mounts the order desk for %s",
        (role) => {
            mockAuth.role = role;

            render(<AdminEntryPage />);

            expect(screen.getByTestId("admin-home")).toBeTruthy();
            expect(screen.queryByTestId("personal-account")).toBeNull();
        },
    );
});
