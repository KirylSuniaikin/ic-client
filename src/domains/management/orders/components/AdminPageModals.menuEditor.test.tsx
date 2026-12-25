import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import { AdminPageModals } from "./AdminPageModals";

// Only the Menu wiring is under test; the stub shows which mode it was mounted in. Stub names start with `mock`
// so babel-plugin-jest-hoist allows the factories to reference them.
function mockMenuEditorScreen({ modifiersOnly }: { modifiersOnly?: boolean }): JSX.Element {
    return <div data-testid="menu-editor-screen-stub" data-modifiers-only={String(modifiersOnly)} />;
}

function mockNothing(): null {
    return null;
}

jest.mock("../../menu-editor/components/MenuEditorScreen", () => ({ MenuEditorScreen: mockMenuEditorScreen }));
jest.mock("../../aggregators/components/AggregatorsScreen", () => ({ AggregatorsScreen: mockNothing }));
jest.mock("../../couriers/components/CourierDispatcherPanel", () => ({ CourierDispatcherPanel: mockNothing }));
jest.mock("../../purchases/components/PurchasePopup", () => ({ PurchasePopup: mockNothing }));
jest.mock("../../blacklist/components/BlacklistHomepage", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../cash-register/components/CashRegisterPopup", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../inventory/components/InventoryPage", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../shift/components/ShiftHomePage", () => ({ ShiftHomePage: mockNothing }));
jest.mock("../../accounting/components/AccountingHomePage", () => ({ AccountingHomePage: mockNothing }));
jest.mock("../../staff/components/AccountManagerScreen", () => ({ __esModule: true, default: mockNothing }));

function renderModals(role: StaffRoles | null, menuEditorOpen: boolean): void {
    render(
        <AdminPageModals
            selectedBranch={null}
            userId={1}
            username="user"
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
            onMenuEditorClose={() => undefined}
            aggregatorsOpen={false}
            onAggregatorsClose={() => undefined}
            role={role}
        />
    );
}

describe("AdminPageModals Menu screen by role", () => {
    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER])("mounts the modifiers-only screen for %s", role => {
        renderModals(role, true);

        expect(screen.getByTestId("menu-editor-screen-stub").getAttribute("data-modifiers-only")).toBe("true");
    });

    it("mounts the full screen for an OWNER", () => {
        renderModals(StaffRoles.OWNER, true);

        expect(screen.getByTestId("menu-editor-screen-stub").getAttribute("data-modifiers-only")).toBe("false");
    });

    // A stale open flag after the role changed underneath it must still mount nothing.
    it.each([StaffRoles.COOK, StaffRoles.WORKSTATION, StaffRoles.REVIEWER, null])("mounts nothing for role %s with a stale open flag", role => {
        renderModals(role, true);

        expect(screen.queryByTestId("menu-editor-screen-stub")).toBeNull();
    });

    it.each([StaffRoles.MANAGER, StaffRoles.OWNER])("mounts nothing for %s while closed", role => {
        renderModals(role, false);

        expect(screen.queryByTestId("menu-editor-screen-stub")).toBeNull();
    });
});
