import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { StaffRoles } from "../domains/auth/types";
import type { IBranch } from "../domains/management/inventory/types";
import type { UseAdminOrdersResult } from "../domains/management/orders/hooks/useAdminOrders";
import type { UseDoughResult } from "../domains/management/dough/hooks/useDough";
import type { UseOrderActionsResult } from "../domains/management/orders/hooks/useOrderActions";
import type { AdminBranchInitResult } from "../domains/management/_shared/hooks/useBranchSelection";
import type { AuthContextType } from "../domains/auth/types";
import type { KeetaOrderFeed } from "../domains/management/keeta/orders/types";
import { INERT_KEETA_ORDER_FEED, useKeetaOrderFeedContext } from "../domains/management/keeta/orders/KeetaOrderFeedContext";
import { makeKeetaOrderFeed } from "../domains/management/keeta/orders/keetaOrderFixtures.testutil";

// AdminHomePage is a thin shell composing many domain components and hooks (per
// ic-client/.claude/CLAUDE.md, pages are thin shells). This test mocks every child
// component and hook so it exercises only AdminHomePage own composition logic (which
// components render for which role, and what args useAdminOrders is called with), not
// each child internals, which already have their own dedicated test files.
//
// Stub components are declared as functions whose names start with mock (rather than
// inline JSX literals inside the jest.mock factories) because babel-plugin-jest-hoist
// only allows a jest.mock factory to reference out-of-scope identifiers whose name is
// prefixed with mock -- see HistoryComponent.test.tsx for the same constraint applied
// to components this test does not need to assert on.

// Stands in for the nav drawer rows that are the only way into these surfaces now that neither
// is a tab. `activeTab` is echoed out so the switch's direction can be asserted.
function mockAdminTopbar({ onAccountManagerOpen, onWriteOffsOpen, onMenuEditorOpen, onAggregatorsOpen, activeTab, onSwitchSurface, onGoToMenu }: {
    onAccountManagerOpen: () => void;
    onWriteOffsOpen: () => void;
    onMenuEditorOpen: () => void;
    onAggregatorsOpen: () => void;
    activeTab: string;
    onSwitchSurface: () => void;
    onGoToMenu: () => void;
}): JSX.Element {
    return (
        <div data-testid="admin-topbar" data-active-tab={activeTab}>
            <button data-testid="topbar-new-order" onClick={onGoToMenu}>New Order</button>
            <button data-testid="topbar-open-account-manager" onClick={onAccountManagerOpen}>Account Manager</button>
            <button data-testid="topbar-open-write-offs" onClick={onWriteOffsOpen}>Spoilage</button>
            <button data-testid="topbar-open-menu-editor" onClick={onMenuEditorOpen}>Menu</button>
            <button data-testid="topbar-open-keeta" onClick={onAggregatorsOpen}>Keeta</button>
            <button data-testid="topbar-switch-surface" onClick={onSwitchSurface}>Switch surface</button>
        </div>
    );
}

// The quick new-order popup has its own test file; here only "opened, for which branch" matters.
function mockOrderCreateDialog({ branchId }: { branchId: string }): JSX.Element {
    return <div data-testid="order-create-dialog" data-branch-id={branchId} />;
}

function mockHistoryComponent(): JSX.Element {
    return <div data-testid="history-component" />;
}

// Stub AdminPageModals so this file can assert AdminHomePage's own wiring -- whether the
// Account Manager surface is open, and what role reaches it -- without rendering any of the
// full-screen management surfaces it hosts. Each of those has its own test file.
function mockAdminPageModals({ accountManagerOpen, onAccountManagerClose, writeOffsOpen, onWriteOffsClose, menuEditorOpen, onMenuEditorClose, aggregatorsOpen, onAggregatorsClose, role }: {
    accountManagerOpen: boolean;
    onAccountManagerClose: () => void;
    writeOffsOpen: boolean;
    onWriteOffsClose: () => void;
    menuEditorOpen: boolean;
    onMenuEditorClose: () => void;
    aggregatorsOpen: boolean;
    onAggregatorsClose: () => void;
    role: StaffRoles | null;
}): JSX.Element {
    return (
        <div
            data-testid="admin-page-modals"
            data-account-manager-open={String(accountManagerOpen)}
            data-write-offs-open={String(writeOffsOpen)}
            data-menu-editor-open={String(menuEditorOpen)}
            data-aggregators-open={String(aggregatorsOpen)}
            data-role={role ?? ""}
        >
            <button data-testid="close-account-manager" onClick={onAccountManagerClose}>close</button>
            <button data-testid="close-write-offs" onClick={onWriteOffsClose}>close spoilage entries</button>
            <button data-testid="close-menu-editor" onClick={onMenuEditorClose}>close menu</button>
            <button data-testid="close-keeta" onClick={onAggregatorsClose}>close keeta</button>
        </div>
    );
}

// Stub TaskBoardScreen (ST6) so tab-switching tests can assert AdminHomePage's own wiring
// (which component renders for which tab, and what `role` prop TaskBoardScreen receives)
// without depending on TaskBoardScreen's internals (sidebar fetch/selection state), which
// already have their own dedicated TaskBoardScreen.test.tsx. This stub only proves
// AdminHomePage passes `role` through to TaskBoardScreen unmodified for every
// board-eligible role (MANAGER/SUPER_MANAGER/OWNER) — the actual OWNER-only sidebar
// gating rule lives inside TaskBoardScreen and is covered by TaskBoardScreen.test.tsx.
function mockTaskBoardScreen({ role, autoOpenCardId, autoOpenAssigneeId, onAutoOpenHandled }: {
    role: StaffRoles | null;
    autoOpenCardId?: number;
    autoOpenAssigneeId?: number;
    onAutoOpenHandled?: () => void;
}): JSX.Element {
    return (
        <div
            data-testid="task-board-panel"
            data-auto-open-card-id={autoOpenCardId === undefined ? "" : String(autoOpenCardId)}
            data-auto-open-assignee-id={autoOpenAssigneeId === undefined ? "" : String(autoOpenAssigneeId)}
        >
            {role === StaffRoles.OWNER && <div data-testid="staff-board-sidebar-stub" />}
            <button data-testid="task-board-panel-auto-open-handled" onClick={(): void => onAutoOpenHandled?.()} />
        </div>
    );
}

// Stand in for the two entry shells of the Keeta Open-API orders. The intake stub also reads the feed
// context, so the test can see what AdminHomePage provides to the components under it.
function MockKeetaOrderIntake(): JSX.Element {
    const feed = useKeetaOrderFeedContext();
    return <div data-testid="keeta-order-intake" data-enabled={String(feed.enabled)} />;
}

function MockKeetaOrderNotices(): JSX.Element {
    return <div data-testid="keeta-order-notices" />;
}

// Factoryless jest.mock() calls below (auto-mocked named/default exports) rather than a
// factory returning `{ useX: jest.fn() }` -- this file imports `jest` as a value from
// "@jest/globals" (per ic-client/.claude/CLAUDE.md: no @types/jest installed), which shadows
// the ambient global `jest` binding. babel-plugin-jest-hoist hoists jest.mock() calls above
// that import, so a factory referencing `jest.fn()` trips its "out-of-scope variable" guard
// (only globals/identifiers prefixed `mock` are allowed). Factoryless jest.mock() sidesteps
// this entirely (see useAdminOrders.test.ts / HistoryComponent.test.tsx for the same pattern);
// per-test return values are configured afterwards via `jest.mocked(fn).mockReturnValue(...)`.
// OrderCard opens the order-edit popup, which reaches the menu popups and PizzaLoader; lottie-web
// obtains a real 2D canvas context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../domains/auth/context/AuthProvider");
jest.mock("../domains/management/orders/hooks/useAdminOrders");
// Factoryless: the feed has its own tests; here it is only asked for, with the branch it was given.
jest.mock("../domains/management/keeta/orders/hooks/useKeetaOrderFeed");
jest.mock("../domains/management/dough/hooks/useDough");
jest.mock("../domains/management/orders/hooks/useOrderActions");
jest.mock("../domains/management/_shared/hooks/useBranchSelection");
// Factoryless jest.mock() -- resolves to src/services/__mocks__/BluetoothPrinterService.ts
jest.mock("../services/BluetoothPrinterService");
jest.mock("../domains/management/orders/components/AdminTopbar", () => ({
    __esModule: true,
    default: mockAdminTopbar,
}));
jest.mock("../domains/management/orders/components/orderEdit/OrderCreateDialog", () => ({
    OrderCreateDialog: mockOrderCreateDialog,
}));
jest.mock("../domains/management/orders/components/HistoryComponent", () => ({
    __esModule: true,
    default: mockHistoryComponent,
}));
jest.mock("../domains/management/config/components/ConfigComponent", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../domains/management/statistics/components/StatisticsComponent", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../domains/management/shift/components/ShiftPopup", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../domains/management/shift/components/CashPopup", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../domains/management/orders/components/PaymentPopup", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../domains/management/orders/components/AdminPageModals", () => ({
    AdminPageModals: mockAdminPageModals,
}));
jest.mock("../domains/management/orders/components/DeleteOrderDialog", () => ({
    DeleteOrderDialog: (): null => null,
}));
jest.mock("../domains/management/orders/components/ExternalOrderAlert", () => ({
    ExternalOrderAlert: (): null => null,
}));
jest.mock("../domains/management/orders/components/EditedOrderAlert", () => ({
    EditedOrderAlert: (): null => null,
}));
jest.mock("../shared/components/ErrorSnackbar", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../domains/management/tasks/components/TaskBoardScreen", () => ({
    __esModule: true,
    default: mockTaskBoardScreen,
}));
jest.mock("../domains/management/keeta/orders/intake/KeetaOrderIntake", () => ({
    KeetaOrderIntake: MockKeetaOrderIntake,
}));
jest.mock("../domains/management/keeta/notices/KeetaOrderNotices", () => ({
    KeetaOrderNotices: MockKeetaOrderNotices,
}));

import { useAuth } from "../domains/auth/context/AuthProvider";
import { useAdminOrders } from "../domains/management/orders/hooks/useAdminOrders";
import { useKeetaOrderFeed } from "../domains/management/keeta/orders/hooks/useKeetaOrderFeed";
import { useDough } from "../domains/management/dough/hooks/useDough";
import { useOrderActions } from "../domains/management/orders/hooks/useOrderActions";
import { useAdminBranchInit } from "../domains/management/_shared/hooks/useBranchSelection";
import BluetoothPrinterService from "../services/BluetoothPrinterService";
import AdminHomePage from "./AdminHomePage";

const mockUseAuth = jest.mocked(useAuth);
const mockUseAdminOrders = jest.mocked(useAdminOrders);
const mockUseKeetaOrderFeed = jest.mocked(useKeetaOrderFeed);
const mockUseDough = jest.mocked(useDough);
const mockUseOrderActions = jest.mocked(useOrderActions);
const mockUseAdminBranchInit = jest.mocked(useAdminBranchInit);

// services/__mocks__/BluetoothPrinterService.ts (the shared manual mock, owned by another
// domain) only stubs `init`/`printOrder` -- AdminHomePage also calls `connect` and
// `startConnectionMonitor` unconditionally on mount (for every role, including REVIEWER;
// out of scope for this task per task-spec.md PHASE 1.1 Out of scope). Patch the missing
// methods onto the already-mocked module object directly (not inside a jest.mock factory,
// so the "mock"-prefix hoisting rule does not apply here), same technique as
// HistoryComponent.test.tsx patching `deleteOrder`/`updateOrderStatus` onto the public.ts mock.
const mockBtConnect = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
const mockBtStartConnectionMonitor = jest.fn<void, []>();
(BluetoothPrinterService as unknown as { connect: unknown }).connect = mockBtConnect;
(BluetoothPrinterService as unknown as { startConnectionMonitor: unknown }).startConnectionMonitor = mockBtStartConnectionMonitor;

const testBranch: IBranch = { id: "branch-1", externalId: "ext-1", branchNo: 1, branchName: "Test Branch", locale: "en", latitude: null, longitude: null };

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

function adminOrdersValue(): UseAdminOrdersResult {
    return {
        orders: [],
        setOrders: jest.fn(),
        alertOrder: null,
        setAlertOrder: jest.fn(),
        editedOrder: null,
        setEditedOrder: jest.fn(),
        workloadLevel: "IDLE",
        setWorkloadLevel: jest.fn(),
        cashStage: "OPEN_SHIFT_CASH_CHECK",
        eventStage: "OPEN_SHIFT_EVENT",
        doughStatus: null,
        setDoughStatus: jest.fn(),
        doughAlertOpen: false,
        doughAlertMessage: "",
        clearDoughAlert: jest.fn(),
        loading: false,
        refreshOrderParts: jest.fn(),
        refreshBaseInfo: jest.fn(),
    };
}

function doughValue(): UseDoughResult {
    return {
        doughLoading: false,
        onDoughInventoryChange: jest.fn(),
        onDoughAvailabilityToggle: jest.fn(async () => undefined),
    };
}

function orderActionsValue(): UseOrderActionsResult {
    return {
        confirmingAccept: false,
        confirmingCancel: false,
        cancelReason: "",
        setCancelReason: jest.fn(),
        cancelDialogOpen: false,
        setCancelDialogOpen: jest.fn(),
        confirmExternalOrder: jest.fn(async () => undefined),
        handleCancel: jest.fn(async () => undefined),
    };
}

function branchInitValue(): AdminBranchInitResult {
    return {
        availableBranches: [testBranch],
        selectedBranch: testBranch,
        setSelectedBranch: jest.fn(),
        branchError: null,
    };
}

function renderAdminHomePage(
    role: StaffRoles | null,
    initialPath = "/admin",
    keetaFeed: KeetaOrderFeed = INERT_KEETA_ORDER_FEED
): RenderResult {
    mockUseAuth.mockReturnValue(authValue(role));
    mockUseKeetaOrderFeed.mockReturnValue(keetaFeed);
    mockUseAdminOrders.mockReturnValue(adminOrdersValue());
    mockUseDough.mockReturnValue(doughValue());
    mockUseOrderActions.mockReturnValue(orderActionsValue());
    mockUseAdminBranchInit.mockReturnValue(branchInitValue());

    return render(
        <MemoryRouter initialEntries={[initialPath]}>
            <AdminHomePage />
        </MemoryRouter>
    );
}

describe("AdminHomePage browser auto-translate opt-out", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("marks the staff admin surface translate=no and leaves <html> translatable", () => {
        const { container } = renderAdminHomePage(StaffRoles.OWNER);

        // LtrBoundary renders a wrapper above the shell root, so locate the shell by its class.
        const shellRoot = container.querySelector("div.max-w-4xl");
        expect(shellRoot?.getAttribute("translate")).toBe("no");
        expect(document.documentElement.getAttribute("translate")).toBeNull();
    });
});

describe("AdminHomePage REVIEWER role", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("renders HistoryComponent and no order-board grid when role is REVIEWER", () => {
        renderAdminHomePage(StaffRoles.REVIEWER);

        expect(screen.getByTestId("history-component")).toBeTruthy();
        // DoughSection renders a "S Dough" label, whose absence proves the order-board
        // grid (which DoughSection lives inside) did not render for a REVIEWER.
        expect(screen.queryByText("S Dough")).toBeNull();
    });

    it("calls useAdminOrders with enabled=false when role is REVIEWER", () => {
        renderAdminHomePage(StaffRoles.REVIEWER);

        expect(mockUseAdminOrders).toHaveBeenCalledWith("branch-1", expect.any(Function), false, expect.any(Function));
    });

    // A MANAGER now lands on the board, so the order desk's subscriptions start torn down and are
    // established on the way to the orders tab. Both directions are asserted: leaving the socket
    // permanently off would silently stop the order board updating.
    it("keeps useAdminOrders disabled while a MANAGER is on the board tab", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        expect(mockUseAdminOrders).toHaveBeenCalledWith("branch-1", expect.any(Function), false, expect.any(Function));
        expect(screen.queryByTestId("history-component")).toBeNull();
    });

    it("enables useAdminOrders once a MANAGER switches to the orders tab", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        fireEvent.click(screen.getByTestId("topbar-switch-surface"));

        expect(mockUseAdminOrders).toHaveBeenLastCalledWith("branch-1", expect.any(Function), true, expect.any(Function));
    });

    it("keeps useAdminOrders enabled for a non-manager, who has no board to switch to", () => {
        renderAdminHomePage(StaffRoles.COOK);

        expect(mockUseAdminOrders).toHaveBeenLastCalledWith("branch-1", expect.any(Function), true, expect.any(Function));
    });
});

describe("AdminHomePage board tab gating", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    // The tab strip is gone; the surface toggle lives in the nav drawer, gated there on
    // isManagerRole. What AdminHomePage still owns is the other half of that gate: a role below
    // manager must never render the board, whatever tab state it somehow ends up in.
    it.each([StaffRoles.COOK, StaffRoles.SUPERVISOR, null])(
        "never renders the board for role %s, even after a surface switch",
        role => {
            renderAdminHomePage(role);

            expect(screen.queryByTestId("task-board-panel")).toBeNull();

            fireEvent.click(screen.getByTestId("topbar-switch-surface"));

            expect(screen.queryByTestId("task-board-panel")).toBeNull();
        }
    );

    it("never renders the board for role REVIEWER", () => {
        renderAdminHomePage(StaffRoles.REVIEWER);

        expect(screen.queryByTestId("task-board-panel")).toBeNull();
    });

    it("opens on the task board, not the order desk, for role MANAGER", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(screen.queryByText("S Dough")).toBeNull();
    });

    it("opens on the task board, not the order desk, for role SUPER_MANAGER", () => {
        renderAdminHomePage(StaffRoles.SUPER_MANAGER);

        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(screen.queryByText("S Dough")).toBeNull();
    });

    it("opens on the task board, not the order desk, for role OWNER", () => {
        renderAdminHomePage(StaffRoles.OWNER);

        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(screen.queryByText("S Dough")).toBeNull();
    });

    it("switches both ways between the board and the order desk, for role MANAGER", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        // Manager-and-above land on the board; the order desk is one tap away.
        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(screen.queryByText("S Dough")).toBeNull();

        fireEvent.click(screen.getByTestId("topbar-switch-surface"));

        expect(screen.queryByText("S Dough")).toBeTruthy();
        expect(screen.queryByTestId("task-board-panel")).toBeNull();

        fireEvent.click(screen.getByTestId("topbar-switch-surface"));

        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(screen.queryByText("S Dough")).toBeNull();
    });

    // The other half of the isManagerRole branch: a role with no board access must still land on
    // the order desk, not on a board it has no tab to leave.
    it("opens on the order desk for a non-manager role", () => {
        renderAdminHomePage(StaffRoles.COOK);

        expect(screen.queryByText("S Dough")).toBeTruthy();
        expect(screen.queryByTestId("task-board-panel")).toBeNull();
    });

    it("renders TaskBoardScreen with role passed through, for role MANAGER", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(screen.queryByTestId("staff-board-sidebar-stub")).toBeNull();
    });

    it("renders TaskBoardScreen with the sidebar stub absent, for role SUPER_MANAGER", () => {
        renderAdminHomePage(StaffRoles.SUPER_MANAGER);

        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(screen.queryByTestId("staff-board-sidebar-stub")).toBeNull();
    });

    it("renders TaskBoardScreen with role passed through, for role OWNER", () => {
        renderAdminHomePage(StaffRoles.OWNER);

        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(screen.getByTestId("staff-board-sidebar-stub")).toBeTruthy();
    });
});

// The Keeta Open-API orders are read once, here, so they reach staff on every tab: the order desk's own
// subscriptions live only on the orders tab, and a manager lands on the board.
describe("AdminHomePage Keeta Open-API orders", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("follows the selected branch on the board tab, where a manager lands", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(mockUseKeetaOrderFeed).toHaveBeenLastCalledWith("branch-1");
    });

    it("follows the selected branch on the orders tab too", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        fireEvent.click(screen.getByTestId("topbar-switch-surface"));

        expect(screen.queryByTestId("task-board-panel")).toBeNull();
        expect(mockUseKeetaOrderFeed).toHaveBeenLastCalledWith("branch-1");
    });

    it("follows the selected branch for a role that never leaves the order desk", () => {
        renderAdminHomePage(StaffRoles.COOK);

        expect(mockUseKeetaOrderFeed).toHaveBeenLastCalledWith("branch-1");
    });

    // Keeta's open/closed state moved to a pill in the top bar (KeetaStorePills).
    it("puts no Keeta store banner above the orders", () => {
        renderAdminHomePage(StaffRoles.COOK);

        expect(screen.queryByTestId("keeta-store-banner")).toBeNull();
    });

    it("follows no branch for a REVIEWER, whom the endpoint denies", () => {
        renderAdminHomePage(StaffRoles.REVIEWER);

        expect(mockUseKeetaOrderFeed).toHaveBeenLastCalledWith(null);
    });

    it("asks for the feed before it renders the order desk's hook, and hands that hook the feed's predicate", () => {
        const feed = makeKeetaOrderFeed();

        renderAdminHomePage(StaffRoles.COOK, "/admin", feed);

        expect(mockUseAdminOrders).toHaveBeenLastCalledWith("branch-1", expect.any(Function), true, feed.isOpenApiOrder);
        expect(mockUseKeetaOrderFeed.mock.invocationCallOrder[0]).toBeLessThan(mockUseAdminOrders.mock.invocationCallOrder[0]);
    });

    it("renders both entry shells on the board tab and on the orders tab", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        expect(screen.getByTestId("keeta-order-intake")).toBeTruthy();
        expect(screen.getByTestId("keeta-order-notices")).toBeTruthy();

        fireEvent.click(screen.getByTestId("topbar-switch-surface"));

        expect(screen.getByTestId("keeta-order-intake")).toBeTruthy();
        expect(screen.getByTestId("keeta-order-notices")).toBeTruthy();
    });

    it("renders both entry shells while the history, a full-screen surface, is on screen", () => {
        renderAdminHomePage(StaffRoles.REVIEWER);

        expect(screen.getByTestId("history-component")).toBeTruthy();
        expect(screen.getByTestId("keeta-order-intake")).toBeTruthy();
        expect(screen.getByTestId("keeta-order-notices")).toBeTruthy();
    });

    it("provides the feed to what it renders, through the feed context", () => {
        renderAdminHomePage(StaffRoles.COOK, "/admin", makeKeetaOrderFeed({ enabled: true }));

        expect(screen.getByTestId("keeta-order-intake").getAttribute("data-enabled")).toBe("true");
    });

    it("provides the inert feed when the integration is not known to be on", () => {
        renderAdminHomePage(StaffRoles.COOK);

        expect(screen.getByTestId("keeta-order-intake").getAttribute("data-enabled")).toBe("null");
    });
});

// Account Manager left the tab strip for the nav drawer's Management section, where it opens as
// a full-screen surface alongside Inventory and Accounting. AdminHomePage's own job shrank to
// holding the open flag and handing it, with the caller's role, to AdminPageModals -- which is
// all these assert. The screen's behaviour lives in AccountManagerScreen.test.tsx.
//
// One deliberate consequence: `ordersLive` no longer drops while the roster is on screen. It
// tracks the tab strip, and Account Manager is no longer a tab -- so the order desk keeps its
// STOMP subscriptions underneath, exactly as it does under every other management surface. That
// is a fix, not a regression: those topics are not durable, and the old teardown lost frames.
describe("AdminHomePage Account Manager surface", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("keeps Account Manager closed until something opens it", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        expect(screen.getByTestId("admin-page-modals").getAttribute("data-account-manager-open")).toBe("false");
    });

    it("opens it from the nav action and passes the caller's role through", () => {
        renderAdminHomePage(StaffRoles.OWNER);

        fireEvent.click(screen.getByTestId("topbar-open-account-manager"));

        const modals = screen.getByTestId("admin-page-modals");
        expect(modals.getAttribute("data-account-manager-open")).toBe("true");
        expect(modals.getAttribute("data-role")).toBe(StaffRoles.OWNER);
    });

    it("closes it again from onAccountManagerClose", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        fireEvent.click(screen.getByTestId("topbar-open-account-manager"));
        fireEvent.click(screen.getByTestId("close-account-manager"));

        expect(screen.getByTestId("admin-page-modals").getAttribute("data-account-manager-open")).toBe("false");
    });

    // As a tab, the roster used to tear the order desk's STOMP subscriptions down -- and those
    // topics are not durable, so every frame published meanwhile was lost. As a surface layered
    // over the desk it must not: opening it from the order-desk tab has to leave ordersLive true.
    it("leaves the order desk subscribed while the roster is open", () => {
        renderAdminHomePage(StaffRoles.MANAGER);
        fireEvent.click(screen.getByTestId("topbar-switch-surface"));
        expect(mockUseAdminOrders).toHaveBeenLastCalledWith("branch-1", expect.any(Function), true, expect.any(Function));

        fireEvent.click(screen.getByTestId("topbar-open-account-manager"));

        expect(mockUseAdminOrders).toHaveBeenLastCalledWith("branch-1", expect.any(Function), true, expect.any(Function));
    });

    it("no longer offers a staff tab in the strip", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        expect(screen.queryByTestId("admin-tab-staff")).toBeNull();
    });
});

// Write-offs open from the nav drawer as a full-screen surface hosted by AdminPageModals.
// AdminHomePage only holds the open flag; the screen's behaviour lives in WriteOffsScreen.test.tsx.
describe("AdminHomePage Spoilage surface", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("keeps Spoilage closed until something opens it", () => {
        renderAdminHomePage(StaffRoles.COOK);

        expect(screen.getByTestId("admin-page-modals").getAttribute("data-write-offs-open")).toBe("false");
    });

    it("opens it from the nav action", () => {
        renderAdminHomePage(StaffRoles.COOK);

        fireEvent.click(screen.getByTestId("topbar-open-write-offs"));

        expect(screen.getByTestId("admin-page-modals").getAttribute("data-write-offs-open")).toBe("true");
    });

    it("closes it again from onWriteOffsClose", () => {
        renderAdminHomePage(StaffRoles.COOK);

        fireEvent.click(screen.getByTestId("topbar-open-write-offs"));
        fireEvent.click(screen.getByTestId("close-write-offs"));

        expect(screen.getByTestId("admin-page-modals").getAttribute("data-write-offs-open")).toBe("false");
    });
});

// The owner's Aggregators screen opens the same way: a nav action sets the flag, and AdminPageModals gets it
// with the caller's role -- the OWNER-only gate on actually mounting the screen lives there (see
// AdminPageModals.aggregators.test.tsx), so these assert only the wiring.
describe("AdminHomePage Aggregators surface", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("keeps Aggregators closed until something opens it", () => {
        renderAdminHomePage(StaffRoles.OWNER);

        expect(screen.getByTestId("admin-page-modals").getAttribute("data-aggregators-open")).toBe("false");
    });

    it("opens it from the nav action and passes the caller's role through", () => {
        renderAdminHomePage(StaffRoles.OWNER);

        fireEvent.click(screen.getByTestId("topbar-open-keeta"));

        const modals = screen.getByTestId("admin-page-modals");
        expect(modals.getAttribute("data-aggregators-open")).toBe("true");
        expect(modals.getAttribute("data-role")).toBe(StaffRoles.OWNER);
    });

    it("closes it again from onAggregatorsClose", () => {
        renderAdminHomePage(StaffRoles.OWNER);

        fireEvent.click(screen.getByTestId("topbar-open-keeta"));
        fireEvent.click(screen.getByTestId("close-keeta"));

        expect(screen.getByTestId("admin-page-modals").getAttribute("data-aggregators-open")).toBe("false");
    });
});

describe("AdminHomePage Menu surface", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("keeps the Menu screen closed until something opens it", () => {
        renderAdminHomePage(StaffRoles.OWNER);

        expect(screen.getByTestId("admin-page-modals").getAttribute("data-menu-editor-open")).toBe("false");
    });

    it("opens it from the nav action and closes it from onMenuEditorClose", () => {
        renderAdminHomePage(StaffRoles.OWNER);

        fireEvent.click(screen.getByTestId("topbar-open-menu-editor"));
        expect(screen.getByTestId("admin-page-modals").getAttribute("data-menu-editor-open")).toBe("true");

        fireEvent.click(screen.getByTestId("close-menu-editor"));
        expect(screen.getByTestId("admin-page-modals").getAttribute("data-menu-editor-open")).toBe("false");
    });
});

// task-spec.md Sub-task D3: a Telegram-clicked link lands on /admin?taskCardId=&assigneeId=.
describe("AdminHomePage deep link (taskCardId/assigneeId)", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("parses taskCardId/assigneeId from the URL and passes them through to TaskBoardScreen", () => {
        renderAdminHomePage(StaffRoles.MANAGER, "/admin?taskCardId=42&assigneeId=7");

        const panel = screen.getByTestId("task-board-panel");
        expect(panel.getAttribute("data-auto-open-card-id")).toBe("42");
        expect(panel.getAttribute("data-auto-open-assignee-id")).toBe("7");
    });

    it("passes undefined for both params when the URL carries neither", () => {
        renderAdminHomePage(StaffRoles.MANAGER);

        const panel = screen.getByTestId("task-board-panel");
        expect(panel.getAttribute("data-auto-open-card-id")).toBe("");
        expect(panel.getAttribute("data-auto-open-assignee-id")).toBe("");
    });

    it("falls back to undefined for a non-numeric taskCardId rather than erroring", () => {
        renderAdminHomePage(StaffRoles.MANAGER, "/admin?taskCardId=not-a-number");

        expect(screen.getByTestId("task-board-panel").getAttribute("data-auto-open-card-id")).toBe("");
    });

    // review-feedback-D.md Issue 2: Number("") and Number("  ") are 0, and Number.isFinite(0) is
    // true, so a blank param used to resolve to 0 rather than undefined.
    it("falls back to undefined for a blank taskCardId rather than 0", () => {
        renderAdminHomePage(StaffRoles.MANAGER, "/admin?taskCardId=&assigneeId=");

        const panel = screen.getByTestId("task-board-panel");
        expect(panel.getAttribute("data-auto-open-card-id")).toBe("");
        expect(panel.getAttribute("data-auto-open-assignee-id")).toBe("");
    });

    it("falls back to undefined for a fractional or non-positive taskCardId", () => {
        renderAdminHomePage(StaffRoles.MANAGER, "/admin?taskCardId=1.5&assigneeId=0");

        const panel = screen.getByTestId("task-board-panel");
        expect(panel.getAttribute("data-auto-open-card-id")).toBe("");
        expect(panel.getAttribute("data-auto-open-assignee-id")).toBe("");
    });

    it("strips taskCardId/assigneeId from the URL once TaskBoardScreen reports the deep link handled", () => {
        renderAdminHomePage(StaffRoles.MANAGER, "/admin?taskCardId=42&assigneeId=7");

        fireEvent.click(screen.getByTestId("task-board-panel-auto-open-handled"));

        // AdminHomePage re-renders with the params cleared; the stub echoes back undefined ("").
        const panel = screen.getByTestId("task-board-panel");
        expect(panel.getAttribute("data-auto-open-card-id")).toBe("");
        expect(panel.getAttribute("data-auto-open-assignee-id")).toBe("");
    });
});

describe("AdminHomePage New Order", () => {
    it("opens the quick new-order popup for the board's branch instead of leaving for the menu page", () => {
        renderAdminHomePage(StaffRoles.MANAGER);
        expect(screen.queryByTestId("order-create-dialog")).toBeNull();

        fireEvent.click(screen.getByTestId("topbar-new-order"));

        expect(screen.getByTestId("order-create-dialog").getAttribute("data-branch-id")).toBe("branch-1");
        // Still on the board: nothing navigated away.
        expect(screen.getByTestId("admin-topbar")).toBeTruthy();
    });
});
