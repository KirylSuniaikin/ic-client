import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import { AdminPageModals } from "./AdminPageModals";

// Only the Inventory wiring is under test; every other surface is stubbed (see the aggregators file for why).
// Stub names start with `mock` so babel-plugin-jest-hoist allows the factories to reference them.
function mockInventoryPage({ canCreate }: { canCreate?: boolean }): JSX.Element {
    return <div data-testid="inventory-page-stub" data-can-create={String(canCreate)} />;
}

function mockNothing(): null {
    return null;
}

jest.mock("../../inventory/components/InventoryPage", () => ({ __esModule: true, default: mockInventoryPage }));
jest.mock("../../menu-editor/components/MenuEditorScreen", () => ({ MenuEditorScreen: mockNothing }));
jest.mock("../../aggregators/components/AggregatorsScreen", () => ({ AggregatorsScreen: mockNothing }));
jest.mock("../../couriers/components/CourierDispatcherPanel", () => ({ CourierDispatcherPanel: mockNothing }));
jest.mock("../../purchases/components/PurchasePopup", () => ({ PurchasePopup: mockNothing }));
jest.mock("../../blacklist/components/BlacklistHomepage", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../cash-register/components/CashRegisterPopup", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../shift/components/ShiftHomePage", () => ({ ShiftHomePage: mockNothing }));
jest.mock("../../accounting/components/AccountingHomePage", () => ({ AccountingHomePage: mockNothing }));
jest.mock("../../staff/components/AccountManagerScreen", () => ({ __esModule: true, default: mockNothing }));
jest.mock("../../writeoffs/components/WriteOffsScreen", () => ({ WriteOffsScreen: mockNothing }));

const branch: IBranch = {
    id: "branch-uuid", externalId: "ext-1", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null,
};

function renderModals(role: StaffRoles | null): void {
    render(
        <AdminPageModals
            selectedBranch={branch}
            userId={1}
            username="tablet"
            purchasePopupOpen={false}
            onPurchaseClose={() => undefined}
            blacklistOpen={false}
            onBlacklistClose={() => undefined}
            cashRegisterOpen={false}
            onCashRegisterClose={() => undefined}
            managementPageOpen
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
            menuEditorOpen={false}
            onMenuEditorClose={() => undefined}
            aggregatorsOpen={false}
            onAggregatorsClose={() => undefined}
            role={role}
        />
    );
}

describe("AdminPageModals Inventory screen", () => {
    it("opens Inventory for a WORKSTATION without the way to create a report", () => {
        renderModals(StaffRoles.WORKSTATION);

        expect(screen.getByTestId("inventory-page-stub").getAttribute("data-can-create")).toBe("false");
    });

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER, null])(
        "keeps report creation for role %s",
        role => {
            renderModals(role);

            expect(screen.getByTestId("inventory-page-stub").getAttribute("data-can-create")).toBe("true");
        }
    );
});
