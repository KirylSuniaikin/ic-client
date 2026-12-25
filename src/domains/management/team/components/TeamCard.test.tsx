import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { StaffAdminTO } from "../../staff/types";
import type { RosterScoreTO } from "../../discipline/types";
import type { UseTeamRosterResult } from "../hooks/useTeamRoster";
import { buildTeamRows } from "../utils/teamRows";
import TeamCard from "./TeamCard";

const mockUseTeamRoster = jest.fn<UseTeamRosterResult, [IBranch]>();
jest.mock("../hooks/useTeamRoster", () => ({
    useTeamRoster: (b: IBranch) => mockUseTeamRoster(b),
}));

function mockDisciplineDrawer(
    { open, target, callerRole, roster, onChanged }: {
        open: boolean; target: StaffAdminTO | null; callerRole: string | null;
        roster: StaffAdminTO[]; onChanged: () => void;
    },
): JSX.Element {
    return (
        <div
            data-roster-size={String(roster.length)}
            onClick={onChanged}
            data-testid="discipline-drawer-stub"
            data-open={open ? "true" : "false"}
            data-target={target ? String(target.id) : ""}
            data-caller-role={String(callerRole)}
        />
    );
}
jest.mock("../../discipline/components/DisciplineDrawer", () => ({
    __esModule: true,
    default: mockDisciplineDrawer,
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
            // Reduced motion stays off; only the width queries follow the stub.
            matches: query.includes("prefers-reduced-motion") ? false : matches,
            media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function state(count: number, overrides: Partial<UseTeamRosterResult> = {}): UseTeamRosterResult {
    const staff = Array.from({ length: count }, (_, i) => makeStaff(i + 1, `Person ${String(i + 1).padStart(2, "0")}`));
    // Higher id => lower score, so the lowest-first order is the reverse of the id order. Person 1 is unscored.
    const scores: RosterScoreTO[] = staff.slice(1).map((s) => ({ staffId: s.id, score: 100 - s.id, zone: "GREEN" }));
    return {
        branch,
        staff,
        rows: buildTeamRows(staff, scores, null),
        loading: false,
        error: null,
        refresh: jest.fn(),
        ...overrides,
    };
}

const rowIds = (): string[] =>
    screen.getAllByTestId(/^team-card-row-/).map((el) => el.getAttribute("data-testid") ?? "");

beforeEach(() => {
    mockUseTeamRoster.mockReset();
});

describe("TeamCard on a phone", () => {
    beforeEach(() => stubMatchMedia(false));

    it("should leave the viewer out of the list and the count", () => {
        mockUseTeamRoster.mockReturnValue(state(3));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} selfId={2} />);

        expect(screen.getByText("Main · 2")).toBeTruthy();
        expect(rowIds()).toEqual(["team-card-row-3", "team-card-row-1"]);
    });

    it("should show the empty state when the viewer is the only person", () => {
        mockUseTeamRoster.mockReturnValue(state(1));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} selfId={1} />);

        expect(screen.getByText("Main · 0")).toBeTruthy();
        expect(screen.queryAllByTestId(/^team-card-row-/)).toEqual([]);
    });

    it("should show the header, lowest score first and unscored people last, capped at 4 with Show all", () => {
        mockUseTeamRoster.mockReturnValue(state(6));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);

        expect(screen.getByText("Main · 6")).toBeTruthy();
        expect(rowIds()).toEqual([
            "team-card-row-6", "team-card-row-5", "team-card-row-4", "team-card-row-3",
        ]);
        expect(screen.getByRole("button", { name: "Show all ›" })).toBeTruthy();
    });

    it("should open every person in the same order in the Show all sheet", () => {
        mockUseTeamRoster.mockReturnValue(state(6));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);
        fireEvent.click(screen.getByRole("button", { name: "Show all ›" }));

        const sheet = screen.getByTestId("team-all-sheet");
        const ids = within(sheet).getAllByTestId(/^team-card-row-/).map((el) => el.getAttribute("data-testid"));
        expect(ids).toEqual([
            "team-card-row-6", "team-card-row-5", "team-card-row-4", "team-card-row-3", "team-card-row-2", "team-card-row-1",
        ]);
    });

    it("should open the discipline drawer for a person tapped inside the sheet", () => {
        mockUseTeamRoster.mockReturnValue(state(6));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);
        fireEvent.click(screen.getByRole("button", { name: "Show all ›" }));
        fireEvent.click(within(screen.getByTestId("team-all-sheet")).getByTestId("team-card-row-1"));

        const drawer = screen.getByTestId("discipline-drawer-stub");
        expect(drawer.getAttribute("data-target")).toBe("1");
        expect(drawer.getAttribute("data-open")).toBe("true");
        expect(screen.getByTestId("team-all-sheet")).toBeTruthy();
    });

    it("should not offer Show all with exactly 4 people", () => {
        mockUseTeamRoster.mockReturnValue(state(4));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);

        expect(rowIds()).toHaveLength(4);
        expect(screen.queryByRole("button", { name: "Show all ›" })).toBeNull();
    });

    it("should not offer Show all for a single person", () => {
        mockUseTeamRoster.mockReturnValue(state(1));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);

        expect(rowIds()).toHaveLength(1);
        expect(screen.queryByRole("button", { name: "Show all ›" })).toBeNull();
    });
});

describe("TeamCard on a desktop", () => {
    beforeEach(() => stubMatchMedia(true));

    it("should show every row and no Show all control", () => {
        mockUseTeamRoster.mockReturnValue(state(6));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);

        expect(rowIds()).toHaveLength(6);
        expect(screen.queryByRole("button", { name: "Show all ›" })).toBeNull();
    });

    it("should render a neutral ring with a dash for a person with no score", () => {
        mockUseTeamRoster.mockReturnValue(state(2));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);

        const unscored = screen.getByTestId("team-card-row-1");
        expect(within(unscored).getByTestId("team-no-score").textContent).toBe("-");
        expect(screen.getByTestId("team-card-ring-2-value").textContent).toBe("98");
    });

    it("should open the discipline drawer with the caller role for the tapped person", () => {
        mockUseTeamRoster.mockReturnValue(state(3));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);
        fireEvent.click(screen.getByTestId("team-card-row-2"));

        const drawer = screen.getByTestId("discipline-drawer-stub");
        expect(drawer.getAttribute("data-target")).toBe("2");
        expect(drawer.getAttribute("data-caller-role")).toBe(StaffRoles.MANAGER);
    });

    it("should open the drawer from the keyboard", () => {
        mockUseTeamRoster.mockReturnValue(state(3));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);
        fireEvent.keyDown(screen.getByTestId("team-card-row-3"), { key: "Enter" });

        expect(screen.getByTestId("discipline-drawer-stub").getAttribute("data-target")).toBe("3");
    });

    it("should pass the full roster and a refresh callback to the drawer", () => {
        const refresh = jest.fn();
        mockUseTeamRoster.mockReturnValue(state(3, { refresh }));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);
        const drawer = screen.getByTestId("discipline-drawer-stub");
        fireEvent.click(drawer);

        expect(drawer.getAttribute("data-roster-size")).toBe("3");
        expect(refresh).toHaveBeenCalled();
    });

    it("should show the prettified role under the name", () => {
        mockUseTeamRoster.mockReturnValue(state(1));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);

        expect(within(screen.getByTestId("team-card-row-1")).getByText("Cook")).toBeTruthy();
    });

    it("should show an empty state", () => {
        mockUseTeamRoster.mockReturnValue(state(0));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);

        expect(screen.getByText("No team members on this branch yet.")).toBeTruthy();
    });

    it("should show a spinner while loading with no rows", () => {
        mockUseTeamRoster.mockReturnValue(state(0, { loading: true }));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);

        expect(screen.getByLabelText("Loading team")).toBeTruthy();
    });

    it("should show the error with a retry that refreshes", () => {
        const refresh = jest.fn();
        mockUseTeamRoster.mockReturnValue(state(0, { error: "Response: 500", refresh }));

        render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));

        expect(screen.getByText("Response: 500")).toBeTruthy();
        expect(refresh).toHaveBeenCalled();
    });

    it("should not put any salary field in the DOM", () => {
        mockUseTeamRoster.mockReturnValue(state(3));

        const { container } = render(<TeamCard branch={branch} role={StaffRoles.MANAGER} />);

        expect(container.textContent).not.toMatch(/600|salary|price/i);
    });
});
