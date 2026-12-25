import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import AdminNavDrawer from "./AdminNavDrawer";
import type { AdminNavHandlers } from "./adminNavItems";
import { StaffRoles } from "../../../auth/types";
import { useModifierGroupsFeature } from "../hooks/useModifierGroupsFeature";

jest.mock("../hooks/useModifierGroupsFeature");

const mockFeature = jest.mocked(useModifierGroupsFeature);

beforeEach(() => {
    mockFeature.mockReturnValue({ loading: false, enabled: false });
});

function makeHandlers(): AdminNavHandlers {
    return {
        onGoToMenu: jest.fn(),
        onShiftManagementPageOpen: jest.fn(),
        onOpenHistory: jest.fn(),
        onOpenConfig: jest.fn(),
        onOpenStatistics: jest.fn(),
        onManagementPageOpen: jest.fn(),
        onPurchaseOpen: jest.fn(),
        onCashRegisterOpen: jest.fn(),
        onAccountingOpen: jest.fn(),
        onCourierDispatcherOpen: jest.fn(),
        onBlacklistopen: jest.fn(),
    onAccountManagerOpen: jest.fn(),
    onWriteOffsOpen: jest.fn(),
    onMenuEditorOpen: jest.fn(),
    onAggregatorsOpen: jest.fn(),
    onSwitchSurface: jest.fn(),
        logout: jest.fn(),
    };
}

const getCashStage = (stage: string): string => (stage === "OPEN_SHIFT_CASH_CHECK" ? "Open Cash" : "Close Cash");
const getShiftStage = (stage: string): string => (stage === "OPEN_SHIFT_EVENT" ? "Open Shift" : "Close Shift");

function renderDrawer(role: StaffRoles | null, handlers: AdminNavHandlers, onClose = jest.fn()) {
    render(
        <AdminNavDrawer
            open
            onClose={onClose}
            role={role}
            userName="Test User"
            cashStage="OPEN_SHIFT_CASH_CHECK"
            shiftStage="OPEN_SHIFT_EVENT"
            onCashClick={jest.fn()}
            onShiftStageClick={jest.fn()}
            getCashStage={getCashStage}
            getShiftStage={getShiftStage}
            handlers={handlers}
            activeTab="orders"
        />
    );
    return onClose;
}

describe("AdminNavDrawer", () => {
    it("renders the Operations / Money / Management captions in that order for a MANAGER", () => {
        renderDrawer(StaffRoles.MANAGER, makeHandlers());

        const operations = screen.getByText("Operations");
        const money = screen.getByText("Money");
        const management = screen.getByText("Management");

        expect(operations.compareDocumentPosition(money) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(money.compareDocumentPosition(management) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("renders the promoted Cash/Shift buttons above the grouped sections", () => {
        renderDrawer(StaffRoles.MANAGER, makeHandlers());

        const openCash = screen.getByText("Open Cash");
        const operations = screen.getByText("Operations");

        expect(openCash.compareDocumentPosition(operations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("hides the promoted Cash/Shift buttons for a REVIEWER", () => {
        renderDrawer(StaffRoles.REVIEWER, makeHandlers());

        expect(screen.queryByText("Open Cash")).toBeNull();
        expect(screen.queryByText("Open Shift")).toBeNull();
    });

    it("hides the promoted Cash/Shift buttons for a WORKSTATION even when the props are supplied", () => {
        renderDrawer(StaffRoles.WORKSTATION, makeHandlers());

        expect(screen.queryByText("Open Cash")).toBeNull();
        expect(screen.queryByText("Open Shift")).toBeNull();
    });

    it("shows the promoted Cash/Shift buttons for a MANAGER when the props are supplied", () => {
        renderDrawer(StaffRoles.MANAGER, makeHandlers());

        expect(screen.getByText("Open Cash")).toBeTruthy();
        expect(screen.getByText("Open Shift")).toBeTruthy();
    });

    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.OWNER, StaffRoles.COOK, null])(
        "hides the promoted Cash/Shift buttons for role %s even when the props are supplied",
        role => {
            renderDrawer(role, makeHandlers());

            expect(screen.queryByText("Open Cash")).toBeNull();
            expect(screen.queryByText("Open Shift")).toBeNull();
        }
    );

    it("renders no Cash/Shift buttons for a MANAGER when the site-action props are absent", () => {
        render(
            <AdminNavDrawer
                open
                onClose={jest.fn()}
                role={StaffRoles.MANAGER}
                userName="Test User"
                handlers={{logout: jest.fn()}}
                activeTab="orders"
            />
        );

        expect(screen.queryByText("Open Cash")).toBeNull();
        expect(screen.queryByText("Open Shift")).toBeNull();
        expect(screen.getByText("Logout")).toBeTruthy();
    });

    it("renders exactly New Order, Order History, Config and Logout for a WORKSTATION", () => {
        renderDrawer(StaffRoles.WORKSTATION, makeHandlers());

        expect(screen.getByText("New Order")).toBeTruthy();
        expect(screen.getByText("Order History")).toBeTruthy();
        expect(screen.getByText("Config")).toBeTruthy();
        expect(screen.getByText("Logout")).toBeTruthy();
        expect(screen.queryByText("Shifts")).toBeNull();
        expect(screen.queryByText("Money")).toBeNull();
        expect(screen.queryByText("Statistics")).toBeNull();
    });

    it("renders no New Order and no Accounting row for a SUPER_MANAGER", () => {
        renderDrawer(StaffRoles.SUPER_MANAGER, makeHandlers());
        expect(screen.queryByText("New Order")).toBeNull();
        expect(screen.queryByText("Accounting")).toBeNull();
    });

    it("renders the Accounting row for an OWNER", () => {
        renderDrawer(StaffRoles.OWNER, makeHandlers());
        expect(screen.getByText("Accounting")).toBeTruthy();
    });

    it("renders Logout below a divider, after every section", () => {
        renderDrawer(StaffRoles.MANAGER, makeHandlers());

        const divider = screen.getByRole("separator");
        const logout = screen.getByText("Logout");
        const management = screen.getByText("Management");

        expect(management.compareDocumentPosition(divider) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(divider.compareDocumentPosition(logout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("closes the drawer then invokes the handler when a section row is clicked", () => {
        const handlers = makeHandlers();
        const onClose = renderDrawer(StaffRoles.MANAGER, handlers);

        fireEvent.click(screen.getByText("Purchase"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(handlers.onPurchaseOpen).toHaveBeenCalledTimes(1);
    });

    it("closes the drawer then invokes logout when the Logout row is clicked", () => {
        const handlers = makeHandlers();
        const onClose = renderDrawer(StaffRoles.MANAGER, handlers);

        fireEvent.click(screen.getByText("Logout"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(handlers.logout).toHaveBeenCalledTimes(1);
    });

    it("renders the userName and role in the header, and closes on the close button", () => {
        const onClose = renderDrawer(StaffRoles.MANAGER, makeHandlers());

        expect(screen.getByText("Test User")).toBeTruthy();
        expect(screen.getByText(StaffRoles.MANAGER)).toBeTruthy();

        fireEvent.click(screen.getByLabelText("Close"));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes the drawer BEFORE invoking a section row's handler, not after (ordering)", () => {
        const calls: string[] = [];
        const onClose = jest.fn(() => calls.push("close"));
        const handlers = makeHandlers();
        handlers.onPurchaseOpen = jest.fn(() => calls.push("handler"));
        renderDrawer(StaffRoles.MANAGER, handlers, onClose);

        fireEvent.click(screen.getByText("Purchase"));

        expect(calls).toEqual(["close", "handler"]);
    });

    it("closes the drawer BEFORE invoking logout, not after (ordering)", () => {
        const calls: string[] = [];
        const onClose = jest.fn(() => calls.push("close"));
        const handlers = makeHandlers();
        handlers.logout = jest.fn(() => calls.push("handler"));
        renderDrawer(StaffRoles.MANAGER, handlers, onClose);

        fireEvent.click(screen.getByText("Logout"));

        expect(calls).toEqual(["close", "handler"]);
    });

    it("closes the drawer BEFORE invoking the promoted Cash button's handler, not after (ordering)", () => {
        const calls: string[] = [];
        const onClose = jest.fn(() => calls.push("close"));
        const onCashClick = jest.fn(() => calls.push("handler"));
        render(
            <AdminNavDrawer
                open
                onClose={onClose}
                role={StaffRoles.MANAGER}
                userName="Test User"
                cashStage="OPEN_SHIFT_CASH_CHECK"
                shiftStage="OPEN_SHIFT_EVENT"
                onCashClick={onCashClick}
                onShiftStageClick={jest.fn()}
                getCashStage={getCashStage}
                getShiftStage={getShiftStage}
                handlers={makeHandlers()}
                activeTab="orders"
            />
        );

        fireEvent.click(screen.getByText("Open Cash"));

        expect(calls).toEqual(["close", "handler"]);
    });

    it("does not render section captions with no items for that role (REVIEWER: only Operations)", () => {
        renderDrawer(StaffRoles.REVIEWER, makeHandlers());

        expect(screen.getByText("Operations")).toBeTruthy();
        expect(screen.queryByText("Money")).toBeNull();
        expect(screen.queryByText("Management")).toBeNull();
    });
});

describe("AdminNavDrawer — the Menu row and the modifier groups flag", () => {
    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER])("shows %s Menu only with modifier groups on, asking for the flag", role => {
        mockFeature.mockReturnValue({ loading: false, enabled: true });
        renderDrawer(role, makeHandlers());

        expect(screen.getByText("Menu")).toBeTruthy();
        expect(mockFeature).toHaveBeenLastCalledWith(true);
    });

    it("shows a manager no Menu while the flag is loading", () => {
        mockFeature.mockReturnValue({ loading: true, enabled: false });
        renderDrawer(StaffRoles.MANAGER, makeHandlers());

        expect(screen.queryByText("Menu")).toBeNull();
    });

    it("does not ask for the flag while the drawer is closed", () => {
        render(
            <AdminNavDrawer
                open={false}
                onClose={jest.fn()}
                role={StaffRoles.MANAGER}
                userName="Test User"
                cashStage="OPEN_SHIFT_CASH_CHECK"
                shiftStage="OPEN_SHIFT_EVENT"
                onCashClick={jest.fn()}
                onShiftStageClick={jest.fn()}
                getCashStage={getCashStage}
                getShiftStage={getShiftStage}
                handlers={makeHandlers()}
                activeTab="orders"
            />
        );

        expect(mockFeature).toHaveBeenLastCalledWith(false);
    });

    it.each([StaffRoles.OWNER, StaffRoles.COOK, StaffRoles.WORKSTATION])("does not ask for the flag for %s", role => {
        renderDrawer(role, makeHandlers());

        expect(mockFeature).toHaveBeenLastCalledWith(false);
    });
});

describe("AdminNavDrawer — phone and desktop widths", () => {
    const originalWidth = window.innerWidth;
    afterEach(() => {
        window.innerWidth = originalWidth;
    });

    const MANAGER_LABELS = ["Order History", "Shifts", "Cash Register", "Purchase", "Inventory", "Statistics", "Config", "Blacklist", "Logout"];
    const CASES: ReadonlyArray<readonly [StaffRoles, number, readonly string[]]> = [
        [StaffRoles.WORKSTATION, 375, ["New Order", "Order History", "Config", "Logout"]],
        [StaffRoles.WORKSTATION, 1280, ["New Order", "Order History", "Config", "Logout"]],
        [StaffRoles.MANAGER, 375, MANAGER_LABELS],
        [StaffRoles.MANAGER, 1280, MANAGER_LABELS],
        [StaffRoles.SUPER_MANAGER, 375, MANAGER_LABELS],
        [StaffRoles.SUPER_MANAGER, 1280, MANAGER_LABELS],
    ];

    it.each(CASES)("renders every row for %s at width %i without dropping any", (role, width, labels) => {
        window.innerWidth = width;
        renderDrawer(role, makeHandlers());

        labels.forEach(label => {
            expect(screen.getByText(label)).toBeTruthy();
        });
        expect(screen.queryByText("Accounting")).toBeNull();
    });
});
