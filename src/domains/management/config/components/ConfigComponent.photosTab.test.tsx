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
 * The Photos tab: who gets it and which branch it manages. The section itself is a probe here; its
 * behaviour has its own suite (BranchPhotosSection.test.tsx).
 */

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/management");

jest.mock("./ScheduleView", () => ({ __esModule: true, default: () => null }));
jest.mock("./BranchPhotosSection", () => ({
    __esModule: true,
    default: ({ branchId }: { branchId: string }) => <div>PhotosProbe:{branchId}</div>,
}));

// Built through unknown because the test needs only the fields the Config screen reads.
const BRANCH_A = {
    id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en",
    latitude: 26.2285, longitude: 50.586, deliveryEnabled: true, doughWidgetEnabled: false,
    stationsEnabled: false,
} as unknown as IBranch;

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

async function waitForMenuTab(): Promise<void> {
    await waitFor(() => expect(screen.getByText("Menu Availability")).toBeTruthy());
}

beforeEach(() => {
    jest.clearAllMocks();
    // The Config screen reads only the menu list from this payload.
    jest.mocked(fetchBaseAppInfo).mockResolvedValue({ menu: [] } as unknown as BaseAppInfoResponse);
    jest.mocked(getDoughInventory).mockResolvedValue({ S: 0, M: 0, L: 0, Brick: 0 } as unknown as DoughStatus);
});

describe.each([
    ["phone", 390],
    ["desktop", 1280],
])("ConfigComponent — Photos tab at %s width", (_label, width) => {
    beforeEach(() => setViewport(width));

    it.each([StaffRoles.OWNER, StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])(
        "%s opens the photos of the scoped branch",
        async (role) => {
            renderConfig(role);
            await waitForMenuTab();

            await userEvent.click(screen.getByRole("tab", { name: "Photos" }));

            expect(screen.getByText("PhotosProbe:branch-a")).toBeTruthy();
        },
    );

    it("does not mount the photos until the tab is opened", async () => {
        renderConfig(StaffRoles.OWNER);
        await waitForMenuTab();

        expect(screen.queryByText("PhotosProbe:branch-a")).toBeNull();
    });

    it("WORKSTATION has no Photos tab", async () => {
        renderConfig(StaffRoles.WORKSTATION);
        await waitForMenuTab();

        expect(screen.queryByRole("tab", { name: "Photos" })).toBeNull();
    });
});
