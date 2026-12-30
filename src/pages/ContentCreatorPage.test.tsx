import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { StaffRoles } from "../domains/auth/types";
import type { TaskCard } from "../domains/management/tasks/types";

// The backend answers a CONTENT_CREATOR 403 on everything but /api/tasks/**. The management API
// module is therefore left REAL here, over a mocked authFetch, so the test sees every request the
// page would send and can assert on the paths themselves.
jest.mock("../shared/api/client");
jest.mock("../shared/api/socket");
jest.mock("../shared/api/public");
jest.mock("../services/BluetoothPrinterService");

// The order desk and the branch loader must never run for this account. Referenced lazily (inside
// the stubs), as babel-plugin-jest-hoist requires for out-of-scope names in a jest.mock factory.
const mockForbidden = { orderDesk: 0, branchInit: 0 };
jest.mock("../domains/management/orders/hooks/useAdminOrders", () => ({
    useAdminOrders: (): never => {
        mockForbidden.orderDesk += 1;
        throw new Error("useAdminOrders must not run for a content creator");
    },
}));
jest.mock("../domains/management/_shared/hooks/useBranchSelection", () => ({
    useAdminBranchInit: (): never => {
        mockForbidden.branchInit += 1;
        throw new Error("useAdminBranchInit must not run for a content creator");
    },
}));

const mockLogout = jest.fn<void, []>();
const mockAuth = {
    username: "noor.creator", fullName: "Noor Creator", branchId: "2e8c35f7-d75e-4442-b496-cbb929842c10", userId: 44,
    role: StaffRoles.CONTENT_CREATOR, logout: (): void => mockLogout(), login: (): void => undefined, isAuthLoading: false,
};
jest.mock("../domains/auth/context/AuthProvider", () => ({
    useAuth: (): typeof mockAuth => mockAuth,
}));

import { authFetch, BASE_URL } from "../shared/api/client";
import { connectSocket, socket } from "../shared/api/socket";
import { getAllActiveOrders, getBaseAdminInfo } from "../shared/api/public";
import BluetoothPrinterService from "../services/BluetoothPrinterService";
import ContentCreatorPage from "./ContentCreatorPage";

const TASKS_URL = `${BASE_URL}/tasks`;

function makeCard(overrides: Partial<TaskCard> = {}): TaskCard {
    return {
        id: 7, title: "Shoot the new pizza reel", description: null, priority: "GREEN", status: "BACKLOG", position: 0,
        assigneeId: 44, createdAt: "2026-12-29T10:00:00", updatedAt: "2026-12-29T10:00:00", deadline: null, hasImage: false,
        ...overrides,
    };
}

function json(body: unknown, status: number = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let boardCards: TaskCard[] = [];
const globalFetch = jest.fn<Promise<Response>, [RequestInfo | URL, RequestInit?]>();
const audioCtor = jest.fn();
const wakeLockRequest = jest.fn();
const originalFetch = global.fetch;

function requestedUrls(): string[] {
    return jest.mocked(authFetch).mock.calls.map(([url]) => url);
}

function LocationProbe(): JSX.Element {
    const location = useLocation();
    return <div data-testid="location-search">{location.search}</div>;
}

function renderPage(path: string = "/admin"): ReturnType<typeof render> {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <ContentCreatorPage />
            <LocationProbe />
        </MemoryRouter>,
    );
}

// jsdom implements no `matchMedia`, so MUI's `useMediaQuery` reads desktop unless this is installed.
function stubViewportAsMobile(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches, media: query, onchange: null,
            addListener: jest.fn(), removeListener: jest.fn(),
            addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
        }),
    });
}

beforeEach(() => {
    jest.clearAllMocks();
    mockForbidden.orderDesk = 0;
    mockForbidden.branchInit = 0;
    boardCards = [makeCard()];
    jest.mocked(authFetch).mockImplementation(async (url, init) => {
        const method = init?.method ?? "GET";
        if (url === TASKS_URL && method === "GET") return json(boardCards);
        if (url === TASKS_URL && method === "POST") {
            const created = makeCard({ id: 8, title: "Plan January posts" });
            boardCards = [...boardCards, created];
            return json(created);
        }
        if (url.endsWith("/attachments")) return json([]);
        return new Response(null, { status: 404 });
    });
    global.fetch = globalFetch;
    Object.defineProperty(window, "Audio", { value: audioCtor, configurable: true, writable: true });
    Object.defineProperty(navigator, "wakeLock", { value: { request: wakeLockRequest }, configurable: true });
});

afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
    Reflect.deleteProperty(window, "matchMedia");
});

describe("ContentCreatorPage", () => {
    it("shows who is signed in, their role, and their own board with no board picker", async () => {
        renderPage();

        expect(await screen.findByTestId("task-card-7")).toBeTruthy();
        expect(screen.getByTestId("personal-topbar-user").textContent).toBe("Noor Creator");
        expect(screen.getByTestId("personal-topbar-role").textContent).toBe("content creator");
        expect(screen.queryByTestId("staff-board-sidebar")).toBeNull();
        expect(screen.queryByTestId("task-board-owner-header")).toBeNull();
        // No profile popup, menu or shift/cash control on the bar: sign out is the only button.
        expect(screen.queryByRole("button", { name: "My profile" })).toBeNull();
        expect(screen.queryByLabelText(/menu/i)).toBeNull();
        expect(screen.queryByRole("button", { name: /Shift$/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Cash$/ })).toBeNull();
    });

    it("signs out from the bar", async () => {
        renderPage();
        await screen.findByTestId("task-card-7");

        fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

        expect(mockLogout).toHaveBeenCalledTimes(1);
    });

    it("asks the server for the caller's own board only, and for nothing outside /api/tasks", async () => {
        const { unmount } = renderPage();
        await screen.findByTestId("task-card-7");
        // Open the card too: its image and attachment reads are part of what this account sends.
        fireEvent.click(screen.getByTestId("task-card-7"));
        await screen.findByTestId("task-card-drawer");
        await waitFor(() => expect(requestedUrls()).toContain(`${TASKS_URL}/7/attachments`));

        jest.useFakeTimers();
        await act(async () => { jest.advanceTimersByTime(65_000); });
        jest.useRealTimers();
        unmount();

        const urls = requestedUrls();
        // No `?assigneeId=`: the server resolves the board from the token.
        expect(urls[0]).toBe(TASKS_URL);
        expect(urls.filter((url) => url !== TASKS_URL && !url.startsWith(`${TASKS_URL}/`))).toEqual([]);
        expect(urls.some((url) => url.includes("board_owners"))).toBe(false);
        expect(globalFetch).not.toHaveBeenCalled();
    });

    it("runs nothing of the order desk: no branch, orders, socket, sound, printer or wake lock", async () => {
        const { unmount } = renderPage();
        await screen.findByTestId("task-card-7");

        jest.useFakeTimers();
        await act(async () => { jest.advanceTimersByTime(65_000); });
        jest.useRealTimers();
        unmount();

        expect(mockForbidden.branchInit).toBe(0);
        expect(mockForbidden.orderDesk).toBe(0);
        expect(jest.mocked(getBaseAdminInfo)).not.toHaveBeenCalled();
        expect(jest.mocked(getAllActiveOrders)).not.toHaveBeenCalled();
        expect(jest.mocked(connectSocket)).not.toHaveBeenCalled();
        expect(jest.mocked(socket.subscribe)).not.toHaveBeenCalled();
        expect(audioCtor).not.toHaveBeenCalled();
        expect(BluetoothPrinterService.init).not.toHaveBeenCalled();
        expect(wakeLockRequest).not.toHaveBeenCalled();
    });

    it("lets them add a card to their own board without naming an assignee", async () => {
        renderPage();
        await screen.findByTestId("task-card-7");

        fireEvent.click(screen.getByTestId("task-board-add-button-BACKLOG"));
        const drawer = within(await screen.findByTestId("task-card-drawer"));
        fireEvent.change(drawer.getByLabelText(/Title/), { target: { value: "Plan January posts" } });
        fireEvent.click(drawer.getByRole("button", { name: "Save" }));

        expect(await screen.findByTestId("task-card-8")).toBeTruthy();
        const post = jest.mocked(authFetch).mock.calls.find(([url, init]) => url === TASKS_URL && init?.method === "POST");
        expect(post).toBeDefined();
        const body: unknown = JSON.parse(String(post?.[1]?.body));
        expect(body).toMatchObject({ title: "Plan January posts", status: "BACKLOG" });
        expect(body).not.toHaveProperty("assigneeId");
    });

    it.each([
        ["a phone", true],
        ["a PC", false],
    ])("renders the bar, all four columns and the add buttons on %s", async (_label, mobile) => {
        stubViewportAsMobile(mobile);

        renderPage();
        await screen.findByTestId("task-card-7");

        expect(screen.getByTestId("personal-topbar-user")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
        ["BACKLOG", "BLOCKED", "DOING", "DONE"].forEach((status) => {
            expect(screen.getByTestId(`task-column-${status}`)).toBeTruthy();
            expect(screen.getByTestId(`task-board-add-button-${status}`)).toBeTruthy();
        });
        expect(screen.getByTestId("task-board-scroller")).toBeTruthy();
    });
});

describe("ContentCreatorPage notification links", () => {
    it("opens the card a task link names and clears the link", async () => {
        renderPage("/admin?taskCardId=7&assigneeId=44");

        const drawer = within(await screen.findByTestId("task-card-drawer"));
        expect(drawer.getByText("Shoot the new pizza reel")).toBeTruthy();
        await waitFor(() => expect(screen.getByTestId("location-search").textContent).toBe(""));
    });

    it("never asks for another person's board, whatever assigneeId the link carries", async () => {
        renderPage("/admin?taskCardId=7&assigneeId=3");

        await screen.findByTestId("task-card-drawer");
        expect(requestedUrls().some((url) => url.includes("assigneeId"))).toBe(false);
    });

    it("lands on the board and clears the link when the card is not on it", async () => {
        renderPage("/admin?taskCardId=999&assigneeId=44");

        expect(await screen.findByTestId("task-card-7")).toBeTruthy();
        await waitFor(() => expect(screen.getByTestId("location-search").textContent).toBe(""));
        expect(screen.queryByTestId("task-card-drawer")).toBeNull();
    });

    it.each([
        "/admin?open=shift&branchId=2e8c35f7-d75e-4442-b496-cbb929842c10",
        "/admin?open=salary-slips&month=2026-12",
        "/admin?open=discipline&violationId=5",
        "/admin?open=something-new",
        "/admin?taskCardId=abc",
        "/admin?assigneeId=3",
        "/admin?open=shifts&branchId=b&date=2026-12-30&taskCardId=",
    ])("lands on the board and clears %s", async (path) => {
        renderPage(path);

        expect(await screen.findByTestId("task-card-7")).toBeTruthy();
        await waitFor(() => expect(screen.getByTestId("location-search").textContent).toBe(""));
        expect(screen.queryByTestId("task-card-drawer")).toBeNull();
        expect(requestedUrls().every((url) => url === TASKS_URL || url.startsWith(`${TASKS_URL}/`))).toBe(true);
    });

    it("keeps parameters that are not part of a link", async () => {
        renderPage("/admin?open=shift&branchId=b&keep=1");

        await screen.findByTestId("task-card-7");
        await waitFor(() => expect(screen.getByTestId("location-search").textContent).toBe("?keep=1"));
    });
});
