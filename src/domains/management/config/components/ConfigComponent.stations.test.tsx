import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConfigComponent from "./ConfigComponent";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { fetchBaseAppInfo } from "../../../../shared/api/public";
import { getDoughInventory, putStationsEnabled } from "../../../../shared/api/management";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { BaseAppInfoResponse } from "../../../order/types";
import type { DoughStatus } from "../../dough/types";

/**
 * The stations switch is real here (not a probe) so the toggle reaches the API with the scoped
 * branch id. Its siblings are probes: their behaviour has its own suites.
 */

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/management");

jest.mock("./ScheduleView", () => ({ __esModule: true, default: () => null }));
jest.mock("./DeliverySwitch", () => ({ __esModule: true, default: () => <div>DeliverySwitchProbe</div> }));
jest.mock("./DoughWidgetSwitch", () => ({ __esModule: true, default: () => <div>DoughWidgetProbe</div> }));
jest.mock("./DeliveryZonesSection", () => ({ __esModule: true, default: () => <div>ZonesProbe</div> }));

const BRANCH_A = {
    id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en",
    latitude: 26.2285, longitude: 50.586, deliveryEnabled: true, doughWidgetEnabled: false,
    stationsEnabled: false,
} as unknown as IBranch;

const SWITCH = "Stations for this branch";

function setViewport(width: number): void {
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: width < 600,
            media: query,
            onchange: null,
            addListener: (): void => {},
            removeListener: (): void => {},
            addEventListener: (): void => {},
            removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function renderConfig(role: StaffRoles): void {
    render(
        <ManagementBranchScopeProvider branches={[BRANCH_A]} homeBranch={BRANCH_A}>
            <ConfigComponent isOpen onClose={jest.fn()} selectedBranch={BRANCH_A} role={role} />
        </ManagementBranchScopeProvider>,
    );
}

async function openDelivery(): Promise<void> {
    await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());
    await userEvent.click(screen.getByRole("button", { name: "Delivery" }));
}

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(fetchBaseAppInfo).mockResolvedValue({ menu: [] } as unknown as BaseAppInfoResponse);
    jest.mocked(getDoughInventory).mockResolvedValue({ S: 0, M: 0, L: 0, Brick: 0 } as unknown as DoughStatus);
    jest.mocked(putStationsEnabled).mockResolvedValue({ branchId: "branch-a", stationsEnabled: true });
});

describe.each([
    ["phone", 390],
    ["desktop", 1280],
])("ConfigComponent — stations switch at %s width", (_label, width) => {
    beforeEach(() => setViewport(width));

    it.each([StaffRoles.OWNER, StaffRoles.SUPER_MANAGER])("%s sees the switch", async (role) => {
        renderConfig(role);
        await openDelivery();

        expect(screen.getByLabelText(SWITCH)).toBeTruthy();
    });

    it("MANAGER does not see it but still sees the Delivery and Dough-widget switches", async () => {
        renderConfig(StaffRoles.MANAGER);
        await openDelivery();

        expect(screen.getByText("DeliverySwitchProbe")).toBeTruthy();
        expect(screen.getByText("DoughWidgetProbe")).toBeTruthy();
        expect(screen.queryByLabelText(SWITCH)).toBeNull();
    });

    it("WORKSTATION has no Delivery tab and no switch", async () => {
        renderConfig(StaffRoles.WORKSTATION);
        await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());

        expect(screen.queryByRole("button", { name: "Delivery" })).toBeNull();
        expect(screen.queryByLabelText(SWITCH)).toBeNull();
    });

    it("toggling saves for the scoped branch", async () => {
        renderConfig(StaffRoles.OWNER);
        await openDelivery();

        await userEvent.click(screen.getByLabelText(SWITCH));

        await waitFor(() =>
            expect(jest.mocked(putStationsEnabled)).toHaveBeenCalledWith("branch-a", true));
    });
});
