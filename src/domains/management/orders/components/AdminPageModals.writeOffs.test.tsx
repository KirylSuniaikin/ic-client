import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";

// Stand-in for the real screen, so this file asserts only AdminPageModals' gating and props.
// The screen's own behaviour lives in WriteOffsScreen.test.tsx.
function mockWriteOffsScreen({ open, onClose, branch, role }: {
    open: boolean;
    onClose: () => void;
    branch: IBranch;
    role: StaffRoles | null;
}): JSX.Element {
    return (
        <div data-testid="write-offs-screen" data-open={String(open)} data-branch={branch.id} data-role={role ?? ""}>
            <button onClick={onClose}>close</button>
        </div>
    );
}

jest.mock("../../writeoffs/components/WriteOffsScreen", () => ({
    WriteOffsScreen: mockWriteOffsScreen,
}));

import { AdminPageModals } from "./AdminPageModals";

const branch: IBranch = {
    id: "branch-uuid",
    externalId: "ext-1",
    branchNo: 1,
    branchName: "Main",
    locale: "en",
    latitude: null,
    longitude: null,
};

function renderModals(writeOffsOpen: boolean, selectedBranch: IBranch | null, onWriteOffsClose = jest.fn<void, []>()) {
    render(
        <AdminPageModals
            selectedBranch={selectedBranch}
            userId={3}
            username="ali"
            purchasePopupOpen={false}
            onPurchaseClose={jest.fn<void, []>()}
            blacklistOpen={false}
            onBlacklistClose={jest.fn<void, []>()}
            cashRegisterOpen={false}
            onCashRegisterClose={jest.fn<void, []>()}
            managementPageOpen={false}
            onManagementPageClose={jest.fn<void, []>()}
            shiftManagementPageOpen={false}
            onShiftManagementPageClose={jest.fn<void, []>()}
            accountingOpen={false}
            onAccountingClose={jest.fn<void, []>()}
            courierDispatcherOpen={false}
            onCourierDispatcherClose={jest.fn<void, []>()}
            accountManagerOpen={false}
            onAccountManagerClose={jest.fn<void, []>()}
            writeOffsOpen={writeOffsOpen}
            onWriteOffsClose={onWriteOffsClose}
            menuEditorOpen={false}
            onMenuEditorClose={jest.fn<void, []>()}
            aggregatorsOpen={false}
            onAggregatorsClose={jest.fn<void, []>()}
            role={StaffRoles.COOK}
        />
    );
    return { onWriteOffsClose };
}

describe("AdminPageModals Spoilage", () => {
    it("renders the screen with the selected branch and role when open", () => {
        renderModals(true, branch);

        const screenEl = screen.getByTestId("write-offs-screen");
        expect(screenEl.getAttribute("data-open")).toBe("true");
        expect(screenEl.getAttribute("data-branch")).toBe("branch-uuid");
        expect(screenEl.getAttribute("data-role")).toBe(StaffRoles.COOK);
    });

    it("renders nothing while closed", () => {
        renderModals(false, branch);

        expect(screen.queryByTestId("write-offs-screen")).toBeNull();
    });

    it("renders nothing while no branch is selected", () => {
        renderModals(true, null);

        expect(screen.queryByTestId("write-offs-screen")).toBeNull();
    });

    it("wires the screen's close to onWriteOffsClose", () => {
        const { onWriteOffsClose } = renderModals(true, branch);

        fireEvent.click(screen.getByRole("button", { name: "close" }));

        expect(onWriteOffsClose).toHaveBeenCalledTimes(1);
    });
});
