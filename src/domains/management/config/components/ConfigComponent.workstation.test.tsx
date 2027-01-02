import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import ConfigComponent from "./ConfigComponent";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { fetchBaseAppInfo } from "../../../../shared/api/public";
import { getDoughInventory } from "../../../../shared/api/management";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { BaseAppInfoResponse } from "../../../order/types";
import type { DoughStatus } from "../../dough/types";

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/management");

jest.mock("./ScheduleView", () => ({ __esModule: true, default: () => <div>ScheduleProbe</div> }));
jest.mock("./DeliverySwitch", () => ({ __esModule: true, default: () => <div>DeliverySwitchProbe</div> }));
jest.mock("./DoughWidgetSwitch", () => ({ __esModule: true, default: () => <div>DoughWidgetProbe</div> }));
jest.mock("./DeliveryZonesSection", () => ({ __esModule: true, default: () => <div>ZonesProbe</div> }));
jest.mock("./PenaltiesView", () => ({ __esModule: true, default: () => <div>PenaltiesProbe</div> }));
jest.mock("./PayrollView", () => ({ __esModule: true, default: () => <div>PayrollProbe</div> }));

const BRANCH_A: IBranch = {
    id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en",
    latitude: 26.2285, longitude: 50.586, deliveryEnabled: true, doughWidgetEnabled: false,
};
const BRANCH_B: IBranch = { ...BRANCH_A, id: "branch-b", branchName: "Riffa" };

function renderConfig(role: StaffRoles, branches: IBranch[]): void {
    render(
        <ManagementBranchScopeProvider branches={branches} homeBranch={BRANCH_A}>
            <ConfigComponent isOpen onClose={jest.fn()} selectedBranch={BRANCH_A} role={role} />
        </ManagementBranchScopeProvider>,
    );
}

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(fetchBaseAppInfo).mockResolvedValue({ menu: [] } as unknown as BaseAppInfoResponse);
    jest.mocked(getDoughInventory).mockResolvedValue({ S: 0, M: 0, L: 0, Brick: 0 } as unknown as DoughStatus);
});

describe("ConfigComponent — WORKSTATION", () => {
    it("shows availability and the Sounds tab only: no other sections", async () => {
        renderConfig(StaffRoles.WORKSTATION, [BRANCH_A]);
        await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());

        expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual(["Menu", "Sounds"]);
        expect(screen.queryByText("DeliverySwitchProbe")).toBeNull();
        expect(screen.queryByText("DoughWidgetProbe")).toBeNull();
        expect(screen.queryByText("ScheduleProbe")).toBeNull();
        expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
        expect(screen.queryByRole("checkbox", { name: "Order sound" })).toBeNull();
    });

    it("switches this tablet's sounds off and back on from the Sounds tab", async () => {
        renderConfig(StaffRoles.WORKSTATION, [BRANCH_A]);
        fireEvent.click(await screen.findByRole("tab", { name: "Sounds" }));

        for (const [label, key] of [["Order sound", "orderSoundMuted"], ["Closing reminder", "closingReminderMuted"]]) {
            const sound = screen.getByRole("checkbox", { name: label });
            expect(sound).toHaveProperty("checked", true);

            fireEvent.click(sound);
            expect(sound).toHaveProperty("checked", false);
            expect(window.localStorage.getItem(key)).toBe("true");

            fireEvent.click(sound);
            expect(sound).toHaveProperty("checked", true);
            expect(window.localStorage.getItem(key)).toBeNull();
        }
        expect(screen.queryByText("Menu Availability")).toBeNull();
    });

    it("reads its own branch and shows no branch picker even if several are in scope", async () => {
        renderConfig(StaffRoles.WORKSTATION, [BRANCH_A, BRANCH_B]);
        await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());

        expect(jest.mocked(fetchBaseAppInfo)).toHaveBeenCalledWith(null, "branch-a");
        expect(screen.queryByText("Branch", { selector: "label" })).toBeNull();
    });

    it("control: a SUPER_MANAGER with the same two branches does get the picker", async () => {
        renderConfig(StaffRoles.SUPER_MANAGER, [BRANCH_A, BRANCH_B]);
        await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());

        expect(screen.getByText("Branch", { selector: "label" })).toBeTruthy();
    });
});

describe("ConfigComponent — MANAGER", () => {
    it("still sees the Menu, Schedule and Delivery sections", async () => {
        renderConfig(StaffRoles.MANAGER, [BRANCH_A]);
        await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());

        expect(screen.getByRole("tab", { name: "Menu" })).toBeTruthy();
        expect(screen.getByRole("tab", { name: "Schedule" })).toBeTruthy();
        expect(screen.getByRole("tab", { name: "Delivery" })).toBeTruthy();

        fireEvent.click(screen.getByRole("tab", { name: "Delivery" }));
        await waitFor(() => expect(screen.getByText("DeliverySwitchProbe")).toBeTruthy());
        expect(screen.getByText("DoughWidgetProbe")).toBeTruthy();

        fireEvent.click(screen.getByRole("tab", { name: "Schedule" }));
        await waitFor(() => expect(screen.getByText("ScheduleProbe")).toBeTruthy());
    });
});
