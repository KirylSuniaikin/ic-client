import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import { useModifierGroupsFeature } from "../../_shared/hooks/useModifierGroupsFeature";
import { AdminPageModals } from "./AdminPageModals";

jest.mock("../../_shared/hooks/useModifierGroupsFeature");

beforeEach(() => {
    jest.mocked(useModifierGroupsFeature).mockReturnValue({ loading: false, enabled: false });
});

// Only the Aggregators wiring is under test; every other surface AdminPageModals hosts has its own test file
// and drags in a large tree, so each is stubbed. Stub names start with `mock` so babel-plugin-jest-hoist
// allows the factories to reference them.
function mockAggregatorsScreen({ onClose }: { onClose: () => void }): JSX.Element {
    return <button data-testid="aggregators-screen-stub" onClick={onClose}>stub</button>;
}

function mockNothing(): null {
    return null;
}

function mockMenuEditorScreen({ onClose, role }: { onClose: () => void; role: string | null }): JSX.Element {
    return <button data-testid="menu-editor-screen-stub" data-role={role} onClick={onClose}>stub</button>;
}

jest.mock("../../menu-editor/components/MenuEditorScreen", () => ({ MenuEditorScreen: mockMenuEditorScreen }));
jest.mock("../../aggregators/components/AggregatorsScreen", () => ({ AggregatorsScreen: mockAggregatorsScreen }));
jest.mock("../../couriers/components/CourierDispatcherPanel", () => ({ CourierDispatcherPanel: mockNothing }));
jest.mock("../../purchases/components/PurchasePopup", () => ({ PurchasePopup: mockNothing }));
jest.mock("../../blacklist/components/BlacklistHomepage", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../cash-register/components/CashRegisterPopup", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../inventory/components/InventoryPage", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../shift/components/ShiftHomePage", () => ({ ShiftHomePage: mockNothing }));
jest.mock("../../accounting/components/AccountingHomePage", () => ({ AccountingHomePage: mockNothing }));
jest.mock("../../staff/components/AccountManagerScreen", () => ({ __esModule: true, default: mockNothing }));

function renderModals(
    aggregatorsOpen: boolean,
    role: StaffRoles | null,
    onClose: () => void = () => undefined,
    menuEditorOpen = false,
    onMenuEditorClose: () => void = () => undefined
): void {
    render(
        <AdminPageModals
            selectedBranch={null}
            userId={1}
            username="owner"
            purchasePopupOpen={false}
            onPurchaseClose={() => undefined}
            blacklistOpen={false}
            onBlacklistClose={() => undefined}
            cashRegisterOpen={false}
            onCashRegisterClose={() => undefined}
            managementPageOpen={false}
            onManagementPageClose={() => undefined}
            shiftManagementPageOpen={false}
            onShiftManagementPageClose={() => undefined}
            accountingOpen={false}
            onAccountingClose={() => undefined}
            courierDispatcherOpen={false}
            onCourierDispatcherClose={() => undefined}
            accountManagerOpen={false}
            onAccountManagerClose={() => undefined}
            writeOffsOpen={false}
            onWriteOffsClose={() => undefined}
            menuEditorOpen={menuEditorOpen}
            onMenuEditorClose={onMenuEditorClose}
            aggregatorsOpen={aggregatorsOpen}
            onAggregatorsClose={onClose}
            role={role}
        />
    );
}

// The nav hides the Aggregators row from everyone but the OWNER, and the backend 403s them anyway; this is the
// third lock: a stale open flag with a role that changed underneath it must still mount nothing.
describe("AdminPageModals Aggregators screen", () => {
    it("mounts the screen for an OWNER when it is open", () => {
        renderModals(true, StaffRoles.OWNER);

        expect(screen.getByTestId("aggregators-screen-stub")).toBeTruthy();
    });

    it("closes through onAggregatorsClose", () => {
        const onClose = jest.fn();
        renderModals(true, StaffRoles.OWNER, onClose);

        fireEvent.click(screen.getByTestId("aggregators-screen-stub"));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("mounts nothing for an OWNER while it is closed", () => {
        renderModals(false, StaffRoles.OWNER);

        expect(screen.queryByTestId("aggregators-screen-stub")).toBeNull();
    });

    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER, StaffRoles.WORKSTATION, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
        "mounts nothing for role %s even when the flag is open",
        role => {
            renderModals(true, role);

            expect(screen.queryByTestId("aggregators-screen-stub")).toBeNull();
        }
    );
});

describe("AdminPageModals Menu screen", () => {
    it("mounts the screen for an OWNER when it is open", () => {
        renderModals(false, StaffRoles.OWNER, undefined, true);

        expect(screen.getByTestId("menu-editor-screen-stub")).toBeTruthy();
    });

    it("closes through onMenuEditorClose", () => {
        const onClose = jest.fn();
        renderModals(false, StaffRoles.OWNER, undefined, true, onClose);

        fireEvent.click(screen.getByTestId("menu-editor-screen-stub"));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("mounts nothing for an OWNER while it is closed", () => {
        renderModals(false, StaffRoles.OWNER);

        expect(screen.queryByTestId("menu-editor-screen-stub")).toBeNull();
    });

    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])("mounts the screen for role %s, telling it the role", role => {
        renderModals(false, role, undefined, true);

        expect(screen.getByTestId("menu-editor-screen-stub").getAttribute("data-role")).toBe(role);
    });

    it.each([StaffRoles.WORKSTATION, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
        "mounts nothing for role %s even when the flag is open",
        role => {
            renderModals(false, role, undefined, true);

            expect(screen.queryByTestId("menu-editor-screen-stub")).toBeNull();
        }
    );
});
