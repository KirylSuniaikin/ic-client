import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { StaffRoles } from "../domains/auth/types";
import type { AuthContextType } from "../domains/auth/types";
import type { IBranch } from "../domains/management/inventory/types";
import type { UseAdminOrdersResult } from "../domains/management/orders/hooks/useAdminOrders";
import type { AdminBranchInitResult } from "../domains/management/_shared/hooks/useBranchSelection";
import { INERT_KEETA_ORDER_FEED } from "../domains/management/keeta/orders/KeetaOrderFeedContext";

// The `open=` links IC Crew push notifications carry (data.path). Every child surface is stubbed:
// this file asserts only which one the page opens, for which branch, and that the link is cleared.

function mockShiftPopup({ isOpen, branchId }: { isOpen: boolean; branchId: string }): JSX.Element {
    return <div data-testid="shift-popup" data-open={String(isOpen)} data-branch-id={branchId} />;
}

function mockAdminPageModals({ selectedBranch, shiftManagementPageOpen, shiftsOpenMonthOf }: {
    selectedBranch: IBranch | null;
    shiftManagementPageOpen: boolean;
    shiftsOpenMonthOf?: string;
}): JSX.Element {
    return (
        <div data-testid="admin-page-modals" data-shifts-open={String(shiftManagementPageOpen)}
            data-shifts-month-of={shiftsOpenMonthOf ?? ""} data-branch-id={selectedBranch ? String(selectedBranch.id) : ""} />
    );
}

function mockSalarySlipsSheet({ open, openMonth }: { open: boolean; openMonth?: string }): JSX.Element {
    return <div data-testid="salary-slips-sheet" data-open={String(open)} data-month={openMonth ?? ""} />;
}

function mockProfileDrawer({ open, focusViolationId }: { open: boolean; focusViolationId?: number }): JSX.Element {
    return <div data-testid="profile-drawer" data-open={String(open)} data-violation-id={String(focusViolationId ?? "")} />;
}

function mockTaskCardLink({ cardId, onClose }: { cardId: number; onClose: () => void }): JSX.Element {
    return <button data-testid="task-card-link" data-card-id={String(cardId)} onClick={onClose}>close card</button>;
}

function mockDisciplineReviewLink({ staffId, branchId }: { staffId: number; branchId: string }): JSX.Element {
    return <div data-testid="discipline-review" data-staff-id={String(staffId)} data-branch-id={branchId} />;
}

function mockTaskBoardScreen({ autoOpenCardId }: { autoOpenCardId?: number }): JSX.Element {
    return <div data-testid="task-board" data-card-id={String(autoOpenCardId ?? "")} />;
}

function mockPersonalHome(): JSX.Element {
    return <div data-testid="team-screen" />;
}

function mockNull(): null {
    return null;
}

jest.mock("lottie-react", () => ({ __esModule: true, default: (): null => null }));
jest.mock("../domains/auth/context/AuthProvider");
jest.mock("../domains/management/orders/hooks/useAdminOrders");
jest.mock("../domains/management/keeta/orders/hooks/useKeetaOrderFeed");
jest.mock("../domains/management/dough/hooks/useDough");
jest.mock("../domains/management/orders/hooks/useOrderActions");
jest.mock("../domains/management/_shared/hooks/useBranchSelection");
jest.mock("../services/BluetoothPrinterService");
jest.mock("../shared/api/management");
jest.mock("../shared/api/stations");
jest.mock("../shared/api/socket");
jest.mock("../domains/management/orders/components/AdminTopbar", () => ({ __esModule: true, default: mockNull }));
jest.mock("../domains/management/orders/components/HistoryComponent", () => ({ __esModule: true, default: mockNull }));
jest.mock("../domains/management/config/components/ConfigComponent", () => ({ __esModule: true, default: mockNull }));
jest.mock("../domains/management/statistics/components/StatisticsComponent", () => ({ __esModule: true, default: mockNull }));
jest.mock("../domains/management/shift/components/ShiftPopup", () => ({ __esModule: true, default: mockShiftPopup }));
jest.mock("../domains/management/shift/components/CashPopup", () => ({ __esModule: true, default: mockNull }));
jest.mock("../domains/management/orders/components/PaymentPopup", () => ({ __esModule: true, default: mockNull }));
jest.mock("../domains/management/orders/components/AdminPageModals", () => ({ AdminPageModals: mockAdminPageModals }));
jest.mock("../domains/management/orders/components/DeleteOrderDialog", () => ({ DeleteOrderDialog: mockNull }));
jest.mock("../domains/management/orders/components/ExternalOrderAlert", () => ({ ExternalOrderAlert: mockNull }));
jest.mock("../domains/management/orders/components/EditedOrderAlert", () => ({ EditedOrderAlert: mockNull }));
jest.mock("../shared/components/ErrorSnackbar", () => ({ __esModule: true, default: mockNull }));
jest.mock("../domains/management/stations/components/StationScreen", () => ({ __esModule: true, default: mockNull }));
jest.mock("../domains/management/orders/components/OrderCard", () => ({ __esModule: true, default: mockNull }));
jest.mock("../domains/management/personal/components/PersonalHome", () => ({ __esModule: true, default: mockPersonalHome }));
jest.mock("../domains/management/tasks/components/TaskBoardScreen", () => ({ __esModule: true, default: mockTaskBoardScreen }));
jest.mock("../domains/management/keeta/orders/intake/KeetaOrderIntake", () => ({ KeetaOrderIntake: mockNull }));
jest.mock("../domains/management/keeta/notices/KeetaOrderNotices", () => ({ KeetaOrderNotices: mockNull }));
jest.mock("../domains/management/personal/components/MySalarySlipsSheet", () => ({ __esModule: true, default: mockSalarySlipsSheet }));
jest.mock("../domains/management/discipline/components/MyProfileDrawer", () => ({ __esModule: true, default: mockProfileDrawer }));
jest.mock("../domains/management/tasks/components/TaskCardLink", () => ({ __esModule: true, default: mockTaskCardLink }));
jest.mock("../domains/management/discipline/components/DisciplineReviewLink", () => ({ __esModule: true, default: mockDisciplineReviewLink }));

import { useAuth } from "../domains/auth/context/AuthProvider";
import { useAdminOrders } from "../domains/management/orders/hooks/useAdminOrders";
import { useKeetaOrderFeed } from "../domains/management/keeta/orders/hooks/useKeetaOrderFeed";
import { useDough } from "../domains/management/dough/hooks/useDough";
import { useOrderActions } from "../domains/management/orders/hooks/useOrderActions";
import { useAdminBranchInit } from "../domains/management/_shared/hooks/useBranchSelection";
import BluetoothPrinterService from "../services/BluetoothPrinterService";
import AdminHomePage from "./AdminHomePage";

// Cast: the shared manual mock stubs only init/printOrder; the page also calls these two.
(BluetoothPrinterService as unknown as { connect: unknown }).connect = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
(BluetoothPrinterService as unknown as { startConnectionMonitor: unknown }).startConnectionMonitor = jest.fn<void, []>();

const homeBranch: IBranch = { id: "branch-1", externalId: "e1", branchNo: 1, branchName: "Saar", locale: "en", latitude: null, longitude: null };
const otherBranch: IBranch = { id: "branch-2", externalId: "e2", branchNo: 2, branchName: "Hidd", locale: "en", latitude: null, longitude: null };

const mockRefreshBaseInfo = jest.fn<Promise<void>, []>();

function auth(role: StaffRoles): AuthContextType {
    return {
        branchId: "branch-1", username: "sam", fullName: "Sam Lee", userId: 1, role,
        logout: jest.fn(), login: jest.fn(), isAuthLoading: false,
    };
}

function orders(): UseAdminOrdersResult {
    return {
        orders: [], setOrders: jest.fn(), alertOrder: null, setAlertOrder: jest.fn(), editedOrder: null,
        setEditedOrder: jest.fn(), workloadLevel: "IDLE", setWorkloadLevel: jest.fn(),
        cashStage: "OPEN_SHIFT_CASH_CHECK", eventStage: "OPEN_SHIFT_EVENT", doughStatus: null,
        setDoughStatus: jest.fn(), doughAlertOpen: false, doughAlertMessage: "", clearDoughAlert: jest.fn(),
        loading: false, refreshOrderParts: jest.fn(), refreshBaseInfo: mockRefreshBaseInfo,
    };
}

function LocationProbe(): JSX.Element {
    const location = useLocation();
    return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderAt(role: StaffRoles, path: string, branches: IBranch[] = [homeBranch, otherBranch]): void {
    jest.mocked(useAuth).mockReturnValue(auth(role));
    jest.mocked(useKeetaOrderFeed).mockReturnValue(INERT_KEETA_ORDER_FEED);
    jest.mocked(useAdminOrders).mockReturnValue(orders());
    jest.mocked(useDough).mockReturnValue({
        doughLoading: false, onDoughInventoryChange: jest.fn(), onDoughAvailabilityToggle: jest.fn(async () => undefined),
    });
    jest.mocked(useOrderActions).mockReturnValue({
        confirmingAccept: false, confirmingCancel: false, cancelReason: "", setCancelReason: jest.fn(),
        cancelDialogOpen: false, setCancelDialogOpen: jest.fn(),
        confirmExternalOrder: jest.fn(async () => undefined), handleCancel: jest.fn(async () => undefined),
    });
    // Real state, so a link that switches the branch is visible in what the page renders.
    jest.mocked(useAdminBranchInit).mockImplementation((): AdminBranchInitResult => {
        const [selected, setSelected] = React.useState<IBranch | null>(homeBranch);
        return { availableBranches: branches, selectedBranch: selected, setSelectedBranch: setSelected, branchError: null };
    });
    render(
        <MemoryRouter initialEntries={[path]}>
            <AdminHomePage />
            <LocationProbe />
        </MemoryRouter>
    );
}

async function expectLinkCleared(): Promise<void> {
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/admin"));
}

beforeEach(() => {
    jest.clearAllMocks();
    mockRefreshBaseInfo.mockResolvedValue(undefined);
});

describe("AdminHomePage open= links", () => {
    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "opens the salary slips for a %s and clears the link", async (role) => {
            renderAt(role, "/admin?open=salary-slips");

            expect(screen.getByTestId("salary-slips-sheet").dataset.open).toBe("true");
            await expectLinkCleared();
        });

    it("opens the discipline profile", async () => {
        renderAt(StaffRoles.MANAGER, "/admin?open=discipline");

        expect(screen.getByTestId("profile-drawer").dataset.open).toBe("true");
        expect(screen.getByTestId("profile-drawer").dataset.violationId).toBe("");
        await expectLinkCleared();
    });

    it("opens the profile at the violation the link names", async () => {
        renderAt(StaffRoles.MANAGER, "/admin?open=discipline&violationId=31");

        expect(screen.getByTestId("profile-drawer").dataset.violationId).toBe("31");
        await expectLinkCleared();
    });

    it("opens the salary slip of the month the link names", async () => {
        renderAt(StaffRoles.MANAGER, "/admin?open=salary-slips&month=2026-11");

        expect(screen.getByTestId("salary-slips-sheet").dataset.month).toBe("2026-11");
        await expectLinkCleared();
    });

    it("opens the plain slip list when the link names no month", async () => {
        renderAt(StaffRoles.OWNER, "/admin?open=salary-slips");

        expect(screen.getByTestId("salary-slips-sheet").dataset.month).toBe("");
    });

    it("opens the employee's discipline record for an answered alert that names the staff member", async () => {
        renderAt(StaffRoles.SUPER_MANAGER, "/admin?open=discipline-review&violationId=12&staffId=7");

        expect(screen.getByTestId("discipline-review").dataset.staffId).toBe("7");
        await expectLinkCleared();
    });

    it("lands on the home when the answered alert names no staff member", async () => {
        renderAt(StaffRoles.MANAGER, "/admin?open=discipline-review&violationId=12");

        expect(screen.queryByTestId("discipline-review")).toBeNull();
        expect(screen.getByTestId("team-screen")).toBeTruthy();
        await expectLinkCleared();
    });

    it("switches to the alert's branch and opens its shift sheet once the stage is read", async () => {
        renderAt(StaffRoles.OWNER, "/admin?open=shift&branchId=branch-2");

        await waitFor(() => expect(screen.getByTestId("shift-popup").dataset.open).toBe("true"));
        expect(screen.getByTestId("shift-popup").dataset.branchId).toBe("branch-2");
        expect(mockRefreshBaseInfo).toHaveBeenCalled();
        await expectLinkCleared();
    });

    it("opens the Shifts page on the alert's branch at the date's month", async () => {
        renderAt(StaffRoles.MANAGER, "/admin?open=shifts&branchId=branch-1&date=2026-12-21");

        const modals = screen.getByTestId("admin-page-modals");
        expect(modals.dataset.shiftsOpen).toBe("true");
        expect(modals.dataset.shiftsMonthOf).toBe("2026-12-21");
        expect(modals.dataset.branchId).toBe("branch-1");
        await expectLinkCleared();
    });

    it("lands a manager on the home when the alert's branch is not theirs", async () => {
        renderAt(StaffRoles.MANAGER, "/admin?open=shifts&branchId=branch-9&date=2026-12-21", [homeBranch]);

        expect(screen.getByTestId("admin-page-modals").dataset.shiftsOpen).toBe("false");
        await expectLinkCleared();
    });

    it("gives a REVIEWER no salary slips (the endpoint refuses them) and clears the link", async () => {
        renderAt(StaffRoles.REVIEWER, "/admin?open=salary-slips");

        expect(screen.queryByTestId("salary-slips-sheet")).toBeNull();
        await expectLinkCleared();
    });

    it("clears an unknown link", async () => {
        renderAt(StaffRoles.OWNER, "/admin?open=nonsense&branchId=branch-2");

        await expectLinkCleared();
        expect(screen.getByTestId("shift-popup").dataset.open).toBe("false");
    });
});

describe("AdminHomePage task links", () => {
    it("opens the card on the task board for an OWNER", () => {
        renderAt(StaffRoles.OWNER, "/admin?taskCardId=5&assigneeId=3");

        expect(screen.getByTestId("task-board").dataset.cardId).toBe("5");
    });

    it("opens a MANAGER's own card read-only over the home, without the board", async () => {
        renderAt(StaffRoles.MANAGER, "/admin?taskCardId=5&assigneeId=3");

        expect(screen.queryByTestId("task-board")).toBeNull();
        expect(screen.getByTestId("team-screen")).toBeTruthy();
        expect(screen.getByTestId("task-card-link").dataset.cardId).toBe("5");
        await expectLinkCleared();

        fireEvent.click(screen.getByTestId("task-card-link"));
        expect(screen.queryByTestId("task-card-link")).toBeNull();
    });

    it("does not open the card popup for an OWNER, whose board opens it", () => {
        renderAt(StaffRoles.OWNER, "/admin?taskCardId=5&assigneeId=3");

        expect(screen.queryByTestId("task-card-link")).toBeNull();
    });

    it("drops a task link for a REVIEWER, who can hold no cards", async () => {
        renderAt(StaffRoles.REVIEWER, "/admin?taskCardId=5&assigneeId=3");

        expect(screen.queryByTestId("task-card-link")).toBeNull();
        await expectLinkCleared();
    });
});
