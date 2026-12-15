import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { IMessage, StompSubscription } from "@stomp/stompjs";
import { StaffRoles } from "../domains/auth/types";
import type { IBranch } from "../domains/management/inventory/types";

// The COOK personal account must stay off the order desk: exactly one socket subscription (the
// shift-state topic), no order topics, no alert sound, printer or wake lock. This file pins that.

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

jest.mock("../domains/management/shift/components/ShiftHomePage", () => ({
    ShiftHomePage: ({ ownScope, onClose }: { ownScope?: { staffId: number; username: string }; onClose: () => void }): JSX.Element => (
        <div data-testid="shift-home" data-staff-id={ownScope?.staffId}>
            <button onClick={onClose}>back-from-shifts</button>
        </div>
    ),
}));

jest.mock("../domains/management/shift/components/ShiftPopup", () => ({
    __esModule: true,
    default: ({ isOpen, onClose, stage }: { isOpen: boolean; onClose: () => void; stage: string }): JSX.Element => (
        <div data-testid="shift-popup" data-open={String(isOpen)} data-stage={stage}>
            <button onClick={onClose}>close-shift-popup</button>
        </div>
    ),
}));

jest.mock("../domains/management/shift/components/CashPopup", () => ({
    __esModule: true,
    default: ({ isOpen, onClose, stage }: { isOpen: boolean; onClose: () => void; stage: string }): JSX.Element => (
        <div data-testid="cash-popup" data-open={String(isOpen)} data-stage={stage}>
            <button onClick={onClose}>close-cash-popup</button>
        </div>
    ),
}));

import { connectSocket, socket } from "../shared/api/socket";
import { getAllActiveOrders, getBaseAdminInfo } from "../shared/api/public";
import BluetoothPrinterService from "../services/BluetoothPrinterService";
import PersonalAccountPage from "./PersonalAccountPage";

const mockConnectSocket = jest.mocked(connectSocket);
const mockSubscribe = jest.mocked(socket.subscribe);
const mockBaseInfo = jest.mocked(getBaseAdminInfo);

const ORDER_TOPIC_SUFFIXES = [
    "/orders", "/order-updates", "/order-paid", "/order-accepted", "/order-cancelled",
    "/order-status-updated", "/delivery-alert", "/delivery-assigned", "/admin-base-info",
    "/dough-inventory",
];

let fireConnect: () => void;
let frameHandler: (frame: IMessage) => void;
const unregister = jest.fn<void, []>();
const handles: { unsubscribe: typeof unregister }[] = [];
const audioCtor = jest.fn();
const wakeLockRequest = jest.fn();

function frame(body: unknown): IMessage {
    const message: Partial<IMessage> = { body: JSON.stringify(body) };
    return message as IMessage; // only `body` is read by the hook
}

const ready = async (): Promise<void> => {
    await waitFor(() => expect(screen.getByTestId("shift-popup").getAttribute("data-stage")).toBe("CLOSE_SHIFT_EVENT"));
};

beforeEach(() => {
    jest.clearAllMocks();
    mockOrderDesk.calls = 0;
    handles.length = 0;
    mockConnectSocket.mockImplementation((cb: () => void) => {
        fireConnect = cb;
        cb();
        return unregister;
    });
    mockSubscribe.mockImplementation((_dest: string, cb: (f: IMessage) => void) => {
        frameHandler = cb;
        const handle = { unsubscribe: jest.fn<void, []>() };
        handles.push(handle);
        const sub: Partial<StompSubscription> = handle;
        return sub as StompSubscription; // the hook only calls unsubscribe()
    });
    mockBaseInfo.mockResolvedValue({
        branchId: mockBranchId, workloadLevel: "IDLE",
        cashStage: "OPEN_SHIFT_CASH_CHECK", checklistStage: "OPEN_SHIFT_EVENT",
    });
    Object.defineProperty(window, "Audio", { value: audioCtor, configurable: true, writable: true });
    Object.defineProperty(navigator, "wakeLock", { value: { request: wakeLockRequest }, configurable: true });
});

afterEach(() => {
    jest.useRealTimers();
});

describe("PersonalAccountPage socket guarantee (FR11)", () => {
    it("opens exactly one subscription, to the shift-state topic, and nothing of the order desk", async () => {
        const { unmount } = render(<PersonalAccountPage />);
        await ready();

        jest.useFakeTimers();
        await act(async () => { jest.advanceTimersByTime(65_000); });
        jest.useRealTimers();
        unmount();

        expect(mockConnectSocket).toHaveBeenCalledTimes(1);
        expect(mockSubscribe).toHaveBeenCalledTimes(1);
        expect(mockSubscribe.mock.calls[0][0]).toBe(`/topic/${mockBranchId}/shift-state`);
        const destinations = mockSubscribe.mock.calls.map(call => call[0]);
        for (const suffix of ORDER_TOPIC_SUFFIXES) {
            expect(destinations.some(d => d.endsWith(suffix))).toBe(false);
        }
        expect(destinations).not.toContain(`/topic/dough-alert/${mockBranchId}`);
        expect(destinations).not.toContain("/topic/delivery-board");
        expect(handles[0].unsubscribe).toHaveBeenCalledTimes(1);
        expect(unregister).toHaveBeenCalledTimes(1);
    });

    it("never runs the order desk, alert audio, printer, wake lock or the active-orders call", async () => {
        const { unmount } = render(<PersonalAccountPage />);
        await ready();

        jest.useFakeTimers();
        await act(async () => { jest.advanceTimersByTime(65_000); });
        jest.useRealTimers();
        unmount();

        expect(mockOrderDesk.calls).toBe(0);
        expect(audioCtor).not.toHaveBeenCalled();
        expect(BluetoothPrinterService.init).not.toHaveBeenCalled();
        expect(wakeLockRequest).not.toHaveBeenCalled();
        expect(jest.mocked(getAllActiveOrders)).not.toHaveBeenCalled();
    });

    it("reads the stage once on mount for the cook's branch", async () => {
        render(<PersonalAccountPage />);
        await ready();

        expect(mockBaseInfo).toHaveBeenCalledTimes(1);
        expect(mockBaseInfo).toHaveBeenCalledWith(mockBranchId);
    });
});

describe("PersonalAccountPage stage", () => {
    it("shows the Shifts view and no shift buttons until the stage resolves", async () => {
        mockBaseInfo.mockReturnValue(new Promise(() => undefined));

        render(<PersonalAccountPage />);

        expect(screen.getByTestId("shift-home")).toBeTruthy();
        expect(screen.queryByTestId("my-hours-panel")).toBeNull();
        expect(screen.queryByRole("button", { name: "Open Shift" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Close Shift" })).toBeNull();
        expect(screen.queryByTestId("shift-popup")).toBeNull();
    });

    it("keeps the buttons hidden when the stage read returns nothing", async () => {
        mockBaseInfo.mockResolvedValue(undefined);

        render(<PersonalAccountPage />);

        await waitFor(() => expect(mockBaseInfo).toHaveBeenCalled());
        expect(screen.queryByRole("button", { name: /Shift$/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Cash$/ })).toBeNull();
    });

    it("renders the next-action buttons once the stage is known", async () => {
        render(<PersonalAccountPage />);

        expect(await screen.findByRole("button", { name: "Close Shift" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Close Cash" })).toBeTruthy();
    });

    it("updates the buttons live from a frame for this branch", async () => {
        render(<PersonalAccountPage />);
        await ready();

        act(() => frameHandler(frame({ branchId: mockBranchId, cashStage: "CLOSE_SHIFT_CASH_CHECK", checklistStage: "CLOSE_SHIFT_EVENT" })));

        expect(screen.getByRole("button", { name: "Open Shift" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Open Cash" })).toBeTruthy();
    });

    it("ignores a frame for another branch and a malformed frame", async () => {
        render(<PersonalAccountPage />);
        await ready();

        act(() => frameHandler(frame({ branchId: "other", cashStage: "CLOSE_SHIFT_CASH_CHECK", checklistStage: "CLOSE_SHIFT_EVENT" })));
        act(() => frameHandler(frame({ nonsense: true })));

        expect(screen.getByRole("button", { name: "Close Shift" })).toBeTruthy();
    });

    it("on a reconnect re-subscribes, re-reads REST and leaves no duplicate subscription", async () => {
        render(<PersonalAccountPage />);
        await ready();

        await act(async () => fireConnect());

        expect(mockSubscribe).toHaveBeenCalledTimes(2);
        expect(handles[0].unsubscribe).toHaveBeenCalledTimes(1);
        expect(handles[1].unsubscribe).not.toHaveBeenCalled();
        expect(mockBaseInfo).toHaveBeenCalledTimes(2);
    });

    it("re-reads the stage once when a popup closes and not when it opens", async () => {
        render(<PersonalAccountPage />);
        await ready();
        expect(mockBaseInfo).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "Close Shift" }));
        expect(screen.getByTestId("shift-popup").getAttribute("data-open")).toBe("true");
        expect(mockBaseInfo).toHaveBeenCalledTimes(1);

        await act(async () => { fireEvent.click(screen.getByText("close-shift-popup")); });
        expect(mockBaseInfo).toHaveBeenCalledTimes(2);

        fireEvent.click(screen.getByRole("button", { name: "Close Cash" }));
        expect(screen.getByTestId("cash-popup").getAttribute("data-open")).toBe("true");
        expect(mockBaseInfo).toHaveBeenCalledTimes(2);

        await act(async () => { fireEvent.click(screen.getByText("close-cash-popup")); });
        expect(mockBaseInfo).toHaveBeenCalledTimes(3);
    });
});

describe("PersonalAccountPage navigation", () => {
    it("opens the own-scope Shifts view from the menu", async () => {
        render(<PersonalAccountPage />);
        await ready();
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

describe("PersonalAccountPage profile popup (auto-open once per entry)", () => {
    const popup = (): HTMLElement => screen.getByTestId("profile-popup");

    it("opens the popup on the first render, with the Shifts view behind it and the cook's name", async () => {
        render(<PersonalAccountPage />);

        expect(popup().getAttribute("data-open")).toBe("true");
        expect(popup().getAttribute("data-user-name")).toBe("Riley Cook");
        expect(screen.getByTestId("shift-home")).toBeTruthy();
        await ready();
    });

    it("mounts the popup after the Shifts view, so it is the newest modal", async () => {
        render(<PersonalAccountPage />);
        await ready();

        const order = screen.getByTestId("shift-home").compareDocumentPosition(popup());

        expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("stays closed after being closed: re-render, shift-state frame, reconnect and stage refresh", async () => {
        const { rerender } = render(<PersonalAccountPage />);
        await ready();

        fireEvent.click(screen.getByText("close-profile-popup"));
        expect(popup().getAttribute("data-open")).toBe("false");
        expect(screen.getByTestId("shift-home")).toBeTruthy();

        rerender(<PersonalAccountPage />);
        expect(popup().getAttribute("data-open")).toBe("false");

        act(() => frameHandler(frame({ branchId: mockBranchId, cashStage: "CLOSE_SHIFT_CASH_CHECK", checklistStage: "CLOSE_SHIFT_EVENT" })));
        expect(popup().getAttribute("data-open")).toBe("false");

        await act(async () => fireConnect());
        expect(popup().getAttribute("data-open")).toBe("false");

        // A popup close elsewhere triggers the stage refresh.
        // The reconnect above re-read the REST stage, so the label is the server's again.
        fireEvent.click(screen.getByRole("button", { name: "Close Shift" }));
        await act(async () => { fireEvent.click(screen.getByText("close-shift-popup")); });
        expect(popup().getAttribute("data-open")).toBe("false");
    });

    it("does not reopen after Shifts is closed and opened again", async () => {
        render(<PersonalAccountPage />);
        await ready();
        fireEvent.click(screen.getByText("close-profile-popup"));

        fireEvent.click(screen.getByText("back-from-shifts"));
        fireEvent.click(screen.getByRole("button", { name: "Open shifts" }));
        expect(screen.getByTestId("shift-home")).toBeTruthy();

        expect(popup().getAttribute("data-open")).toBe("false");
    });

    it("reopens from the topbar name button", async () => {
        render(<PersonalAccountPage />);
        await ready();
        fireEvent.click(screen.getByText("close-profile-popup"));

        fireEvent.click(screen.getByTestId("personal-topbar-profile-button"));

        expect(popup().getAttribute("data-open")).toBe("true");
    });

    it("shows the Shifts launcher card after going back from Shifts, and its button reopens Shifts", async () => {
        render(<PersonalAccountPage />);
        await ready();

        fireEvent.click(screen.getByText("back-from-shifts"));
        expect(screen.queryByTestId("shift-home")).toBeNull();
        expect(screen.getByTestId("personal-shifts-card")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: "Open shifts" }));

        expect(screen.getByTestId("shift-home")).toBeTruthy();
    });
});
