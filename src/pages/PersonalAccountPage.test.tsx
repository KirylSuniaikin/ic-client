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
import { fetchMyDiscipline, fetchMySalarySlips } from "../shared/api/management";
import { makeRecord, makeViolation } from "../domains/management/discipline/testFixtures";
import PersonalAccountPage from "./PersonalAccountPage";

const audioCtor = jest.fn();
const wakeLockRequest = jest.fn();

beforeEach(() => {
    jest.clearAllMocks();
    mockOrderDesk.calls = 0;
    jest.mocked(fetchMyDiscipline).mockResolvedValue(makeRecord());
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

describe("PersonalAccountPage navigation", () => {
    it("opens the own-scope Shifts view from the menu", async () => {
        render(<PersonalAccountPage />);
        // The Shifts view is open by default behind the profile popup; close it first.
        fireEvent.click(screen.getByText("back-from-shifts"));
        expect(screen.queryByTestId("shift-home")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Menu" }));
        // The launcher card also reads "Shifts", so scope the lookup to the nav drawer.
        const drawer = await waitFor(() => {
            const el = document.querySelector<HTMLElement>(".MuiDrawer-root");
            if (el === null) throw new Error("nav drawer not open");
            return el;
        });
        fireEvent.click(within(drawer).getByText("Shifts"));

        expect(screen.getByTestId("shift-home").getAttribute("data-staff-id")).toBe("31");
    });
});

describe("PersonalAccountPage disciplinary box", () => {
    it("is hidden when the cook has no active or pending violations", async () => {
        render(<PersonalAccountPage />);
        await waitFor(() => expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalled());

        expect(screen.queryByTestId("my-discipline-box")).toBeNull();
    });

    it("is shown above the Shifts card and tapping it opens the profile popup", async () => {
        jest.mocked(fetchMyDiscipline).mockResolvedValue(makeRecord({ violations: [makeViolation({ id: 9 })] }));
        render(<PersonalAccountPage />);
        fireEvent.click(screen.getByText("close-profile-popup"));
        expect(screen.getByTestId("profile-popup").getAttribute("data-open")).toBe("false");

        const box = await screen.findByTestId("my-discipline-box");
        // The Shifts view is open by default; close it so the launcher card renders.
        fireEvent.click(screen.getByText("back-from-shifts"));
        const order = box.compareDocumentPosition(screen.getByTestId("personal-shifts-card"));
        expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        fireEvent.click(box);

        expect(screen.getByTestId("profile-popup").getAttribute("data-open")).toBe("true");
    });
});

describe("PersonalAccountPage spoilage", () => {
    it("offers Spoilage in the cook's menu and opens the write-offs screen with the cook's role", async () => {
        render(<PersonalAccountPage />);
        expect(screen.queryByTestId("write-offs-screen")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Menu" }));
        const drawer = await waitFor(() => {
            const el = document.querySelector<HTMLElement>(".MuiDrawer-root");
            if (el === null) throw new Error("nav drawer not open");
            return el;
        });
        fireEvent.click(within(drawer).getByText("Spoilage"));

        expect(screen.getByTestId("write-offs-screen").getAttribute("data-role")).toBe(StaffRoles.COOK);
    });
});

describe("PersonalAccountPage profile popup (auto-open once per entry)", () => {
    const popup = (): HTMLElement => screen.getByTestId("profile-popup");

    it("opens the popup on the first render, with the Shifts view behind it and the cook's name", () => {
        render(<PersonalAccountPage />);

        expect(popup().getAttribute("data-open")).toBe("true");
        expect(popup().getAttribute("data-user-name")).toBe("Riley Cook");
        expect(screen.getByTestId("shift-home")).toBeTruthy();
    });

    it("mounts the popup after the Shifts view, so it is the newest modal", () => {
        render(<PersonalAccountPage />);

        const order = screen.getByTestId("shift-home").compareDocumentPosition(popup());

        expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("stays closed after being closed and a re-render", () => {
        const { rerender } = render(<PersonalAccountPage />);

        fireEvent.click(screen.getByText("close-profile-popup"));
        expect(popup().getAttribute("data-open")).toBe("false");
        expect(screen.getByTestId("shift-home")).toBeTruthy();

        rerender(<PersonalAccountPage />);
        expect(popup().getAttribute("data-open")).toBe("false");
    });

    it("does not reopen after Shifts is closed and opened again", () => {
        render(<PersonalAccountPage />);
        fireEvent.click(screen.getByText("close-profile-popup"));

        fireEvent.click(screen.getByText("back-from-shifts"));
        fireEvent.click(screen.getByRole("button", { name: "Open shifts" }));
        expect(screen.getByTestId("shift-home")).toBeTruthy();

        expect(popup().getAttribute("data-open")).toBe("false");
    });

    it("reopens from the topbar name button", () => {
        render(<PersonalAccountPage />);
        fireEvent.click(screen.getByText("close-profile-popup"));

        fireEvent.click(screen.getByTestId("personal-topbar-profile-button"));

        expect(popup().getAttribute("data-open")).toBe("true");
    });

    it("shows the Shifts launcher card after going back from Shifts, and its button reopens Shifts", () => {
        render(<PersonalAccountPage />);

        fireEvent.click(screen.getByText("back-from-shifts"));
        expect(screen.queryByTestId("shift-home")).toBeNull();
        expect(screen.getByTestId("personal-shifts-card")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Open shifts" }));

        expect(screen.getByTestId("shift-home")).toBeTruthy();
    });
});

describe("PersonalAccountPage salary slips", () => {
    it("shows the My salary slips card and fetches nothing until it is opened", () => {
        render(<PersonalAccountPage />);

        expect(screen.getByTestId("personal-salary-slips-card")).toBeTruthy();
        expect(jest.mocked(fetchMySalarySlips)).not.toHaveBeenCalled();
    });

    it("opens the sheet from the card and lists the issued slips", async () => {
        jest.mocked(fetchMySalarySlips).mockResolvedValue([{ yearMonth: "2026-11", issuedAt: "2026-12-01T10:00:00Z" }]);
        render(<PersonalAccountPage />);

        fireEvent.click(within(screen.getByTestId("personal-salary-slips-card")).getByRole("button", { name: "Open" }));

        expect(await screen.findByTestId("my-salary-slip-2026-11")).toBeTruthy();
    });
});
