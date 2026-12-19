import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { StaffAdminTO } from "../../staff/types";
import type { UseTeamRosterResult } from "../hooks/useTeamRoster";
import { buildTeamRows } from "../utils/teamRows";
import TeamScreen from "./TeamScreen";

const mockUseTeamRoster = jest.fn<UseTeamRosterResult, [IBranch]>();
jest.mock("../hooks/useTeamRoster", () => ({
    useTeamRoster: (b: IBranch) => mockUseTeamRoster(b),
}));

function mockDisciplineDrawer({ open, target }: { open: boolean; target: StaffAdminTO | null }): JSX.Element {
    return <div data-testid="discipline-drawer-stub" data-open={open ? "true" : "false"} data-target={target ? String(target.id) : ""} />;
}
jest.mock("../../discipline/components/DisciplineDrawer", () => ({
    __esModule: true,
    default: mockDisciplineDrawer,
}));

function mockMyDisciplineBox({ onOpen, drawerOpen }: { onOpen: () => void; drawerOpen: boolean }): JSX.Element {
    return <button data-testid="discipline-box-stub" data-drawer-open={String(drawerOpen)} onClick={onOpen}>box</button>;
}
jest.mock("../../discipline/components/MyDisciplineBox", () => ({
    __esModule: true,
    default: mockMyDisciplineBox,
}));

function mockMyProfileDrawer({ open, userName, role }: { open: boolean; userName: string; role: string | null }): JSX.Element {
    return <div data-testid="my-profile-stub" data-open={String(open)} data-user-name={userName} data-role={String(role)} />;
}
jest.mock("../../discipline/components/MyProfileDrawer", () => ({
    __esModule: true,
    default: mockMyProfileDrawer,
}));

const branch: IBranch = { id: "b1", externalId: "e1", branchNo: 1, branchName: "Main", locale: "BH", latitude: null, longitude: null };

function makeStaff(id: number, fullName: string): StaffAdminTO {
    return {
        id, username: `u${id}`, fullName, role: StaffRoles.COOK, branchId: "b1", pricePerHour: 4,
        enabled: true, cprNumber: null, basicSalary: 600, housingAllowance: null, transportAllowance: null,
        telegramConnected: false,
    };
}

function stubMatchMedia(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches, media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function state(overrides: Partial<UseTeamRosterResult> = {}): UseTeamRosterResult {
    const staff = [makeStaff(1, "Una Cook"), makeStaff(2, "Bo Cook")];
    return {
        branch,
        staff,
        rows: buildTeamRows(
            staff,
            [{ staffId: 1, score: 92, zone: "GREEN" }],
            { yearMonth: "2026-12", branchNo: 1, periodStart: "", periodEnd: "", summaries: [] },
        ),
        loading: false,
        error: null,
        refresh: jest.fn(),
        ...overrides,
    };
}

beforeEach(() => {
    mockUseTeamRoster.mockReset();
});

describe.each([
    ["phone", false, "team-cards"],
    ["desktop", true, "team-table"],
])("TeamScreen on %s", (_name, desktop, layoutId) => {
    beforeEach(() => stubMatchMedia(desktop));

    it("should render people with score and hours in the right layout", () => {
        mockUseTeamRoster.mockReturnValue(state());

        render(<TeamScreen branch={branch} role={StaffRoles.MANAGER} userName="Mia Manager" />);

        expect(screen.getByTestId(layoutId)).toBeTruthy();
        expect(screen.getByText("Una Cook")).toBeTruthy();
        expect(screen.getByTestId("team-score-1").textContent).toContain("92");
        expect(screen.getAllByText("0 h")).toHaveLength(2);
    });

    it("should show an empty state", () => {
        mockUseTeamRoster.mockReturnValue(state({ rows: [] }));

        render(<TeamScreen branch={branch} role={StaffRoles.MANAGER} userName="Mia Manager" />);

        expect(screen.getByText(/No team members/)).toBeTruthy();
    });

    it("should show the error with a retry that refreshes", () => {
        const refresh = jest.fn();
        mockUseTeamRoster.mockReturnValue(state({ rows: [], error: "Response: 500", refresh }));

        render(<TeamScreen branch={branch} role={StaffRoles.MANAGER} userName="Mia Manager" />);
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));

        expect(screen.getByText("Response: 500")).toBeTruthy();
        expect(refresh).toHaveBeenCalled();
    });

    it("should open the discipline drawer for the tapped person", () => {
        mockUseTeamRoster.mockReturnValue(state());

        render(<TeamScreen branch={branch} role={StaffRoles.MANAGER} userName="Mia Manager" />);
        fireEvent.click(screen.getByTestId("team-row-2"));

        expect(screen.getByTestId("discipline-drawer-stub").getAttribute("data-target")).toBe("2");
    });

    it("should open the own profile drawer from the discipline box, between the heading and the body", () => {
        mockUseTeamRoster.mockReturnValue(state());

        render(<TeamScreen branch={branch} role={StaffRoles.MANAGER} userName="Mia Manager" />);
        const box = screen.getByTestId("discipline-box-stub");
        expect(screen.getByText("Team").compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(box.compareDocumentPosition(screen.getByTestId(layoutId)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.getByTestId("my-profile-stub").getAttribute("data-open")).toBe("false");

        fireEvent.click(box);

        const drawer = screen.getByTestId("my-profile-stub");
        expect(drawer.getAttribute("data-open")).toBe("true");
        expect(drawer.getAttribute("data-user-name")).toBe("Mia Manager");
        expect(drawer.getAttribute("data-role")).toBe(StaffRoles.MANAGER);
        expect(box.getAttribute("data-drawer-open")).toBe("true");
    });

    it("should not put any salary field in the DOM", () => {
        mockUseTeamRoster.mockReturnValue(state());

        const { container } = render(<TeamScreen branch={branch} role={StaffRoles.MANAGER} userName="Mia Manager" />);

        expect(container.textContent).not.toMatch(/600|salary|price/i);
    });
});
