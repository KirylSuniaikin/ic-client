import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

const mockAuth = {
    username: "riley.cook", fullName: "Riley Cook", branchId: mockBranchId, userId: 31,
    role: StaffRoles.COOK, logout: (): void => undefined, login: (): void => undefined, isAuthLoading: false,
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
    default: ({ open, onClose, userName }: { open: boolean; onClose: () => void; userName: string }): JSX.Element => (
        <div data-testid="profile-popup" data-open={String(open)} data-user-name={userName}>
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
    fetchMyDiscipline, fetchMyMonthHours, fetchMySalarySlips, fetchMyWriteOffSummary,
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
        const { unmount } = render(<PersonalAccountPage />);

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
        render(<PersonalAccountPage />);

        expect(jest.mocked(getBaseAdminInfo)).not.toHaveBeenCalled();
    });
});

describe("PersonalAccountPage no checklist or cash controls", () => {
    it("renders no open/close shift or cash button on the bar or in the menu", () => {
        render(<PersonalAccountPage />);

        expect(screen.queryByRole("button", { name: /Shift$/, hidden: true })).toBeNull();
        expect(screen.queryByRole("button", { name: /Cash$/, hidden: true })).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Menu" }));

        expect(screen.queryByRole("button", { name: /Shift$/, hidden: true })).toBeNull();
        expect(screen.queryByRole("button", { name: /Cash$/, hidden: true })).toBeNull();
        expect(screen.queryByText("Cash mismatch!")).toBeNull();
    });
});

async function openFromMenu(label: string): Promise<void> {
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const drawer = await waitFor(() => {
        const el = document.querySelector<HTMLElement>(".MuiDrawer-root");
        if (el === null) throw new Error("nav drawer not open");
        return el;
    });
    fireEvent.click(within(drawer).getByText(label));
}

describe("PersonalAccountPage landing", () => {
    it("opens nothing on entry: no profile popup, no Shifts view, no spoilage screen", () => {
        render(<PersonalAccountPage />);

        expect(screen.getByTestId("profile-popup").getAttribute("data-open")).toBe("false");
        expect(screen.queryByTestId("shift-home")).toBeNull();
        expect(screen.queryByTestId("write-offs-screen")).toBeNull();
    });

    it("renders the home cards for a cook, without the Team card", async () => {
        render(<PersonalAccountPage />);

        expect(screen.getByTestId("personal-home")).toBeTruthy();
        expect(await screen.findByTestId("score-card")).toBeTruthy();
        expect(screen.getByTestId("spoilage-card")).toBeTruthy();
        expect(screen.getByTestId("shift-hours-card")).toBeTruthy();
        expect(screen.queryByTestId("team-card")).toBeNull();
    });

    it("no longer renders the old launcher cards", () => {
        render(<PersonalAccountPage />);

        expect(screen.queryByTestId("personal-shifts-card")).toBeNull();
        expect(screen.queryByTestId("personal-salary-slips-card")).toBeNull();
        expect(screen.queryByTestId("my-discipline-box")).toBeNull();
    });
});

describe("PersonalAccountPage navigation", () => {
    it("opens the own-scope Shifts view from the menu", async () => {
        render(<PersonalAccountPage />);

        await openFromMenu("Shifts");

        expect(screen.getByTestId("shift-home").getAttribute("data-staff-id")).toBe("31");
    });

    it("opens the write-offs screen from the menu with the cook's role", async () => {
        render(<PersonalAccountPage />);
        expect(screen.queryByTestId("write-offs-screen")).toBeNull();

        await openFromMenu("Spoilage");

        expect(screen.getByTestId("write-offs-screen").getAttribute("data-role")).toBe(StaffRoles.COOK);
    });

    it("reopens the profile popup from the topbar name button", () => {
        render(<PersonalAccountPage />);

        fireEvent.click(screen.getByTestId("personal-topbar-profile-button"));

        expect(screen.getByTestId("profile-popup").getAttribute("data-open")).toBe("true");
    });

    it("re-reads discipline once the profile popup is closed", async () => {
        render(<PersonalAccountPage />);
        await waitFor(() => expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(1));

        fireEvent.click(screen.getByTestId("personal-topbar-profile-button"));
        expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByText("close-profile-popup"));

        await waitFor(() => expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(2));
    });
});

describe("PersonalAccountPage violations card", () => {
    it("is hidden when the cook has no active or pending violations", async () => {
        render(<PersonalAccountPage />);
        await waitFor(() => expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalled());
        await screen.findByTestId("score-card");

        expect(screen.queryByTestId("violations-summary-card")).toBeNull();
    });

    it("is shown after the score card, and tapping it opens the score details sheet", async () => {
        jest.mocked(fetchMyDiscipline).mockResolvedValue(makeRecord({ violations: [makeViolation({ id: 9 })] }));
        render(<PersonalAccountPage />);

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
        render(<PersonalAccountPage />);

        const card = await screen.findByTestId("latest-salary-slip-card");

        expect(within(card).getByText(/November 2026/)).toBeTruthy();
    });

    it("renders no slip card when there are no slips", async () => {
        render(<PersonalAccountPage />);
        await waitFor(() => expect(jest.mocked(fetchMySalarySlips)).toHaveBeenCalled());

        expect(screen.queryByTestId("latest-salary-slip-card")).toBeNull();
    });
});
