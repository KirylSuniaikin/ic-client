import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import { AdminPageModals } from "./AdminPageModals";

// Only the Keeta wiring is under test; every other surface AdminPageModals hosts has its own test file
// and drags in a large tree, so each is stubbed. Stub names start with `mock` so babel-plugin-jest-hoist
// allows the factories to reference them.
function mockKeetaAdminScreen(): JSX.Element {
    return <div data-testid="keeta-admin-screen-stub" />;
}

function mockNothing(): null {
    return null;
}

jest.mock("../../keeta/components/KeetaAdminScreen", () => ({ KeetaAdminScreen: mockKeetaAdminScreen }));
jest.mock("../../couriers/components/CourierDispatcherPanel", () => ({ CourierDispatcherPanel: mockNothing }));
jest.mock("../../purchases/components/PurchasePopup", () => ({ PurchasePopup: mockNothing }));
jest.mock("../../blacklist/components/BlacklistHomepage", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../cash-register/components/CashRegisterPopup", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../inventory/components/InventoryPage", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../shift/components/ShiftHomePage", () => ({ ShiftHomePage: mockNothing }));
jest.mock("../../accounting/components/AccountingHomePage", () => ({ AccountingHomePage: mockNothing }));
jest.mock("../../staff/components/AccountManagerScreen", () => ({ __esModule: true, default: mockNothing }));

function renderModals(keetaOpen: boolean, role: StaffRoles | null): void {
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
            keetaOpen={keetaOpen}
            onKeetaClose={() => undefined}
            role={role}
        />
    );
}

// The nav hides the Keeta row from everyone but the OWNER, and the backend 403s them anyway; this is the
// third lock: a stale open flag with a role that changed underneath it must still mount nothing.
describe("AdminPageModals Keeta screen", () => {
    it("mounts the screen for an OWNER when it is open", () => {
        renderModals(true, StaffRoles.OWNER);

        expect(screen.getByTestId("keeta-admin-screen-stub")).toBeTruthy();
    });

    it("mounts nothing for an OWNER while it is closed", () => {
        renderModals(false, StaffRoles.OWNER);

        expect(screen.queryByTestId("keeta-admin-screen-stub")).toBeNull();
    });

    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER, StaffRoles.SUPERVISOR, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
        "mounts nothing for role %s even when the flag is open",
        role => {
            renderModals(true, role);

            expect(screen.queryByTestId("keeta-admin-screen-stub")).toBeNull();
        }
    );
});
