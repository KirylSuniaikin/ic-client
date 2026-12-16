import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConfigComponent from "./ConfigComponent";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { fetchBaseAppInfo } from "../../../../shared/api/public";
import { getDoughInventory } from "../../../../shared/api/management";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { BaseAppInfoResponse } from "../../../order/types";
import type { DoughStatus } from "../../dough/types";

/**
 * Wiring only: the dough-widget switch must mount on the Delivery tab beside DeliverySwitch and
 * receive the scoped branch's own value. The switch's behaviour is covered by its own suite.
 */

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/management");

jest.mock("./ScheduleView", () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock("./DeliverySwitch", () => ({
    __esModule: true,
    default: () => <div>DeliverySwitchProbe</div>,
}));

jest.mock("./DeliveryZonesSection", () => ({
    __esModule: true,
    default: () => <div>DeliveryZonesSectionProbe</div>,
}));

const mockDoughWidgetSwitch = jest.fn();
jest.mock("./DoughWidgetSwitch", () => ({
    __esModule: true,
    default: (props: unknown) => {
        mockDoughWidgetSwitch(props);
        return <div>DoughWidgetSwitchProbe</div>;
    },
}));

const mockFetchBaseAppInfo = jest.mocked(fetchBaseAppInfo);
const mockGetDoughInventory = jest.mocked(getDoughInventory);

const BRANCH_A = {
    id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en",
    latitude: 26.2285, longitude: 50.586, deliveryEnabled: true, doughWidgetEnabled: false,
} as unknown as IBranch;

function renderConfig(role: StaffRoles = StaffRoles.SUPER_MANAGER): void {
    render(
        <ManagementBranchScopeProvider branches={[BRANCH_A]} homeBranch={BRANCH_A}>
            <ConfigComponent isOpen onClose={jest.fn()} selectedBranch={BRANCH_A} role={role} />
        </ManagementBranchScopeProvider>,
    );
}

beforeEach(() => {
    jest.clearAllMocks();
    mockFetchBaseAppInfo.mockResolvedValue({ menu: [] } as unknown as BaseAppInfoResponse);
    mockGetDoughInventory.mockResolvedValue({ S: 0, M: 0, L: 0, Brick: 0 } as unknown as DoughStatus);
});

describe("ConfigComponent — the dough widget switch", () => {
    it("mounts beside the delivery switch with the scoped branch's own value", async () => {
        renderConfig();
        await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());
        await userEvent.click(screen.getByRole("button", { name: "Delivery" }));

        expect(screen.getByText("DeliverySwitchProbe")).toBeTruthy();
        expect(screen.getByText("DoughWidgetSwitchProbe")).toBeTruthy();
        expect(mockDoughWidgetSwitch).toHaveBeenLastCalledWith(expect.objectContaining({
            branchId: "branch-a",
            doughWidgetEnabled: false,
        }));
    });

    it("stays off the Menu tab", async () => {
        renderConfig();
        await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());

        expect(screen.queryByText("DoughWidgetSwitchProbe")).toBeNull();
    });

    it("is unreachable for a role that cannot open the Delivery tab", async () => {
        renderConfig(StaffRoles.COOK);
        await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());

        expect(screen.queryByText("DoughWidgetSwitchProbe")).toBeNull();
    });
});
