import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { StaffRoles } from "../domains/auth/types";
import type { IBranch } from "../domains/management/inventory/types";

// The COOK personal account must stay off the order desk and open no socket at all: no
// subscription, no order topics, no alert sound, printer or wake lock, and no open/close or cash
// buttons (those belong to the MANAGER). This file pins that.

jest.mock("../shared/api/socket");
jest.mock("../shared/api/public");
jest.mock("../shared/api/management");
jest.mock("../services/BluetoothPrinterService");

const mockBranchId = "2e8c35f7-d75e-4442-b496-cbb929842c10";
const mockBranch: IBranch = {
    id: mockBranchId, externalId: "ext", branchNo: 1, branchName: "Saar", locale: "en", latitude: null, longitude: null,
};

// Counts calls to the order-desk hook; it must stay at zero. Referenced lazily (inside the stub),
// as babel-plugin-jest-hoist requires for out-of-scope names in a jest.mock factory.
const mockOrderDesk = { calls: 0 };
jest.mock("../domains/management/orders/hooks/useAdminOrders", () => ({
    useAdminOrders: (): never => {
        mockOrderDesk.calls += 1;
        throw new Error("useAdminOrders must not run on the personal account");
    },
}));

const mockLogout = jest.fn<void, []>();
const mockAuth = {
    username: "riley.cook", fullName: "Riley Cook", branchId: mockBranchId, userId: 31,
    role: StaffRoles.COOK, logout: (): void => mockLogout(), login: (): void => undefined, isAuthLoading: false,
};
jest.mock("../domains/auth/context/AuthProvider", () => ({
    useAuth: (): typeof mockAuth => mockAuth,
}));

jest.mock("../domains/management/_shared/hooks/useBranchSelection", () => ({
    useAdminBranchInit: (): { availableBranches: IBranch[]; selectedBranch: IBranch; setSelectedBranch: () => void; branchError: null } => ({
        availableBranches: [mockBranch], selectedBranch: mockBranch, setSelectedBranch: (): void => undefined, branchError: null,
    }),
}));

// Stands in for the profile popup (its own tests cover the content). Always rendered, like the real
// one, so `data-open` shows exactly what the page asked for.
jest.mock("../domains/management/discipline/components/MyProfileDrawer", () => ({
    __esModule: true,
    default: ({ open, onClose, userName, focusViolationId }: {
        open: boolean; onClose: () => void; userName: string; focusViolationId?: number;
    }): JSX.Element => (
        <div data-testid="profile-popup" data-open={String(open)} data-user-name={userName}
            data-violation-id={String(focusViolationId ?? "")}>
            <button onClick={onClose}>close-profile-popup</button>
        </div>
    ),
}));

// Stands in for main's spoilage screen (its own tests cover the content); only the open flag matters here.
jest.mock("../domains/management/writeoffs/components/WriteOffsScreen", () => ({
    WriteOffsScreen: ({ open, role }: { open: boolean; role: string | null }): JSX.Element | null => (
        open ? <div data-testid="write-offs-screen" data-role={String(role)} /> : null
    ),
}));

jest.mock("../domains/management/shift/components/ShiftHomePage", () => ({
    ShiftHomePage: ({ ownScope, onClose }: { ownScope?: { staffId: number; username: string }; onClose: () => void }): JSX.Element => (
        <div data-testid="shift-home" data-staff-id={ownScope?.staffId}>
            <button onClick={onClose}>back-from-shifts</button>
        </div>
    ),
}));

import { connectSocket, socket } from "../shared/api/socket";
import { getAllActiveOrders, getBaseAdminInfo } from "../shared/api/public";
import BluetoothPrinterService from "../services/BluetoothPrinterService";
import {
    downloadMySalarySlip, fetchMyDiscipline, fetchMyMonthHours, fetchMySalarySlips, fetchMyWriteOffSummary,
} from "../shared/api/management";
import { makeRecord, makeViolation } from "../domains/management/discipline/testFixtures";
import PersonalAccountPage from "./PersonalAccountPage";

const audioCtor = jest.fn();
const wakeLockRequest = jest.fn();

beforeEach(() => {
    jest.clearAllMocks();
    mockOrderDesk.calls = 0;
    jest.mocked(fetchMyDiscipline).mockResolvedValue(makeRecord());
    jest.mocked(fetchMyWriteOffSummary).mockResolvedValue({ month: "2026-12", entryCount: 0, totalCost: 0, uncostedLines: 0 });
    jest.mocked(fetchMyMonthHours).mockResolvedValue({ periodStart: "2026-12-01", periodEnd: "2026-12-20", totalHours: 10 });
    jest.mocked(fetchMySalarySlips).mockResolvedValue([]);
    Object.defineProperty(window, "Audio", { value: audioCtor, configurable: true, writable: true });
    Object.defineProperty(navigator, "wakeLock", { value: { request: wakeLockRequest }, configurable: true });
});

afterEach(() => {
    jest.useRealTimers();
});

describe("PersonalAccountPage socket guarantee", () => {
    it("opens no socket connection or subscription, and nothing of the order desk", async () => {
        const { unmount } = render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        jest.useFakeTimers();
        await act(async () => { jest.advanceTimersByTime(65_000); });
        jest.useRealTimers();
        unmount();

        expect(jest.mocked(connectSocket)).not.toHaveBeenCalled();
        expect(jest.mocked(socket.subscribe)).not.toHaveBeenCalled();
        expect(mockOrderDesk.calls).toBe(0);
        expect(audioCtor).not.toHaveBeenCalled();
        expect(BluetoothPrinterService.init).not.toHaveBeenCalled();
        expect(wakeLockRequest).not.toHaveBeenCalled();
        expect(jest.mocked(getAllActiveOrders)).not.toHaveBeenCalled();
    });

    it("does not read the shift stage from the server", () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        expect(jest.mocked(getBaseAdminInfo)).not.toHaveBeenCalled();
    });
});

describe("PersonalAccountPage no checklist or cash controls", () => {
    it("renders no open/close shift or cash button on the bar", () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        expect(screen.queryByRole("button", { name: /Shift$/, hidden: true })).toBeNull();
        expect(screen.queryByRole("button", { name: /Cash$/, hidden: true })).toBeNull();
        expect(screen.queryByText("Cash mismatch!")).toBeNull();
    });
});

describe("PersonalAccountPage landing", () => {
    it("opens nothing on entry: no profile popup, no Shifts view, no spoilage screen", () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        expect(screen.getByTestId("profile-popup").getAttribute("data-open")).toBe("false");
        expect(screen.queryByTestId("shift-home")).toBeNull();
        expect(screen.queryByTestId("write-offs-screen")).toBeNull();
    });

    it("renders the home cards for a cook, without the Team card", async () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        expect(screen.getByTestId("personal-home")).toBeTruthy();
        expect(await screen.findByTestId("score-card")).toBeTruthy();
        expect(screen.getByTestId("spoilage-card")).toBeTruthy();
        expect(screen.getByTestId("shift-hours-card")).toBeTruthy();
        expect(screen.queryByTestId("team-card")).toBeNull();
    });

    it("no longer renders the old launcher cards", () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        expect(screen.queryByTestId("personal-shifts-card")).toBeNull();
        expect(screen.queryByTestId("personal-salary-slips-card")).toBeNull();
        expect(screen.queryByTestId("my-discipline-box")).toBeNull();
    });
});

describe("PersonalAccountPage navigation", () => {
    it("has no sidebar: no menu button and no nav drawer", () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
        expect(document.querySelector(".MuiDrawer-root")).toBeNull();
    });

    it("signs the cook out from the Sign out button", () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

        expect(mockLogout).toHaveBeenCalledTimes(1);
    });

    it("opens this month's spoilage report from the Spoilage card with the cook's role", async () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);
        expect(screen.queryByTestId("write-offs-screen")).toBeNull();

        fireEvent.click(await screen.findByRole("button", { name: /This month.s report/ }));

        expect(screen.getByTestId("write-offs-screen").getAttribute("data-role")).toBe(StaffRoles.COOK);
    });

    it("reopens the profile popup from the topbar name button", () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        fireEvent.click(screen.getByTestId("personal-topbar-profile-button"));

        expect(screen.getByTestId("profile-popup").getAttribute("data-open")).toBe("true");
    });

    it("re-reads discipline once the profile popup is closed", async () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);
        await waitFor(() => expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(1));

        fireEvent.click(screen.getByTestId("personal-topbar-profile-button"));
        expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByText("close-profile-popup"));

        await waitFor(() => expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(2));
    });
});

describe("PersonalAccountPage violations card", () => {
    it("is hidden when the cook has no active or pending violations", async () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);
        await waitFor(() => expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalled());
        await screen.findByTestId("score-card");

        expect(screen.queryByTestId("violations-summary-card")).toBeNull();
    });

    it("is shown after the score card, and tapping it opens the score details sheet", async () => {
        jest.mocked(fetchMyDiscipline).mockResolvedValue(makeRecord({ violations: [makeViolation({ id: 9 })] }));
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        const card = await screen.findByTestId("violations-summary-card");
        const order = screen.getByTestId("score-card").compareDocumentPosition(card);
        expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        fireEvent.click(card);

        expect(await screen.findByTestId("score-details-sheet")).toBeTruthy();
    });
});

describe("PersonalAccountPage salary slips", () => {
    it("shows the latest slip card with the newest issued slip", async () => {
        jest.mocked(fetchMySalarySlips).mockResolvedValue([
            { yearMonth: "2026-10", issuedAt: "2026-11-01T10:00:00Z" },
            { yearMonth: "2026-11", issuedAt: "2026-12-01T10:00:00Z" },
        ]);
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);

        const card = await screen.findByTestId("latest-salary-slip-card");

        expect(within(card).getByText(/November 2026/)).toBeTruthy();
    });

    it("renders no slip card when there are no slips", async () => {
        render(<MemoryRouter><PersonalAccountPage /></MemoryRouter>);
        await waitFor(() => expect(jest.mocked(fetchMySalarySlips)).toHaveBeenCalled());

        expect(screen.queryByTestId("latest-salary-slip-card")).toBeNull();
    });
});

// IC Crew push notifications open the page with an `open=` link (data.path).
function LocationProbe(): JSX.Element {
    const location = useLocation();
    return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderAt(path: string): void {
    render(
        <MemoryRouter initialEntries={[path]}>
            <PersonalAccountPage />
            <LocationProbe />
        </MemoryRouter>
    );
}

describe("PersonalAccountPage notification links", () => {
    it("opens the salary slips and clears the link", async () => {
        renderAt("/admin?open=salary-slips");

        expect(await screen.findByTestId("my-salary-slips-sheet")).toBeTruthy();
        await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/admin"));
    });

    it("opens the profile with the discipline record and clears the link", async () => {
        renderAt("/admin?open=discipline");

        await waitFor(() => expect(screen.getByTestId("profile-popup").dataset.open).toBe("true"));
        await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/admin"));
    });

    it("opens the slip of the month the link names", async () => {
        jest.mocked(fetchMySalarySlips).mockResolvedValue([
            { yearMonth: "2026-11", issuedAt: "2026-12-01T10:00:00Z" },
            { yearMonth: "2026-10", issuedAt: "2026-11-02T10:00:00Z" },
        ]);
        jest.mocked(downloadMySalarySlip).mockReturnValue(new Promise(() => undefined));
        renderAt("/admin?open=salary-slips&month=2026-11");

        await waitFor(() => expect(jest.mocked(downloadMySalarySlip)).toHaveBeenCalledWith("2026-11"));
        expect(screen.getByTestId("my-salary-slip-2026-11").dataset.linked).toBe("true");
        await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/admin"));
    });

    it("opens the profile at the violation the link names, and forgets it once closed", async () => {
        renderAt("/admin?open=discipline&violationId=31");

        await waitFor(() => expect(screen.getByTestId("profile-popup").dataset.violationId).toBe("31"));
        expect(screen.getByTestId("profile-popup").dataset.open).toBe("true");

        fireEvent.click(screen.getByText("close-profile-popup"));
        expect(screen.getByTestId("profile-popup").dataset.violationId).toBe("");
    });

    it.each([
        "/admin?open=shifts&branchId=b&date=2026-12-21",
        "/admin?open=discipline-review&violationId=3&staffId=4",
        "/admin?taskCardId=5&assigneeId=31",
    ])("lands a cook on the home for %s, which has no page for them", async (path) => {
        renderAt(path);

        await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/admin"));
        expect(screen.getByTestId("profile-popup").dataset.open).toBe("false");
        expect(screen.queryByTestId("my-salary-slips-sheet")).toBeNull();
    });
});
