import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import ConfigComponent from "./ConfigComponent";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { resetModifierGroupsFeature } from "../../_shared/hooks/useModifierGroupsFeature";
import { fetchBaseAppInfo } from "../../../../shared/api/public";
import { getDoughInventory } from "../../../../shared/api/management";
import {
    fetchModifierGroupsFeature,
    fetchStaffAddonAvailability,
    fetchStaffKeetaOptions,
    fetchStaffOptionGroups,
    previewStaffOptionAvailability,
    saveStaffAddonAvailability,
    saveStaffOptionAvailability,
} from "../../../../shared/api/staffModifiers";
import { KeetaApiError } from "../../keeta/types";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { BaseAppInfoResponse } from "../../../order/types";
import type { DoughStatus } from "../../dough/types";
import type { ModifierGroupsFeatureResponse } from "../modifierAvailabilityTypes";
import {
    makeStaffAddonResult,
    makeStaffAddons,
    makeStaffKeetaGroups,
    makeStaffOptionGroups,
} from "../modifierAvailabilityFixtures.testutil";

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/staffModifiers");

// The real useModifierGroupsFeature runs here: only the HTTP module is mocked, so these tests pin what the
// screen requests for each answer of GET /feature.
const mockFeature = jest.mocked(fetchModifierGroupsFeature);
const mockAddons = jest.mocked(fetchStaffAddonAvailability);
const mockOptionGroups = jest.mocked(fetchStaffOptionGroups);

const BRANCH: IBranch = { id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en", latitude: null, longitude: null };
const DOUGH: DoughStatus = { S: 10, M: 10, L: 10, Brick: 10, availability: { S: true, M: true, L: true, "Brick dough": true } };

function renderConfig(onClose: () => void = jest.fn()): { unmount: () => void } {
    return render(
        <ManagementBranchScopeProvider branches={[BRANCH]} homeBranch={BRANCH}>
            <ConfigComponent isOpen onClose={onClose} selectedBranch={BRANCH} role={StaffRoles.OWNER} />
        </ManagementBranchScopeProvider>
    );
}

function expectNoOptionGroupRequests(): void {
    expect(mockOptionGroups).not.toHaveBeenCalled();
    expect(jest.mocked(previewStaffOptionAvailability)).not.toHaveBeenCalled();
    expect(jest.mocked(saveStaffOptionAvailability)).not.toHaveBeenCalled();
}

beforeEach(() => {
    jest.resetAllMocks();
    resetModifierGroupsFeature();
    jest.mocked(fetchBaseAppInfo).mockResolvedValue({ menu: [], extraIngr: [], toppings: [], isSDoughAvailable: true, userInfo: null } as BaseAppInfoResponse);
    jest.mocked(getDoughInventory).mockResolvedValue(DOUGH);
    mockAddons.mockResolvedValue(makeStaffAddons());
    jest.mocked(saveStaffAddonAvailability).mockResolvedValue(makeStaffAddonResult());
    jest.mocked(fetchStaffKeetaOptions).mockResolvedValue(makeStaffKeetaGroups());
    mockOptionGroups.mockResolvedValue(makeStaffOptionGroups());
});

describe("ConfigComponent: which modifier list GET /feature selects", () => {
    it.each([
        ["answers enabled false", () => Promise.resolve({ enabled: false })],
        ["answers 404", () => Promise.reject(new KeetaApiError("Not Found", 404))],
        ["fails", () => Promise.reject(new Error("offline"))],
    ])("shows the old lists and saves through /addons when it %s", async (_case, answer: () => Promise<ModifierGroupsFeatureResponse>) => {
        mockFeature.mockImplementation(answer);
        const onClose = jest.fn();
        renderConfig(onClose);

        fireEvent.click(await screen.findByTestId("modifier-switch-extra-1"));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(jest.mocked(saveStaffAddonAvailability)).toHaveBeenCalledWith({ extras: [{ groupId: 1, available: false }], drizzles: [] });
        expect(screen.queryByTestId("modifier-all-branches-switch")).toBeNull();
        expectNoOptionGroupRequests();
    });

    it("requests neither list until the answer arrives", async () => {
        let release: (response: ModifierGroupsFeatureResponse) => void = () => undefined;
        mockFeature.mockReturnValue(new Promise<ModifierGroupsFeatureResponse>(resolve => {
            release = resolve;
        }));
        renderConfig();
        await screen.findByTestId("config-modifiers-loading");

        expect(mockAddons).not.toHaveBeenCalled();
        expect(jest.mocked(fetchStaffKeetaOptions)).not.toHaveBeenCalled();
        expectNoOptionGroupRequests();

        await act(async () => {
            release({ enabled: false });
        });

        await screen.findByTestId("modifier-switch-extra-1");
        expect(screen.queryByTestId("config-modifiers-loading")).toBeNull();
        expect(mockAddons).toHaveBeenCalledTimes(1);
        expectNoOptionGroupRequests();
    });

    it("shows the branch's option groups and never requests /addons when it answers enabled true", async () => {
        mockFeature.mockResolvedValue({ enabled: true });
        renderConfig();

        await screen.findByTestId("modifier-option-group-3");

        expect(mockOptionGroups).toHaveBeenCalledWith("branch-a");
        expect(mockAddons).not.toHaveBeenCalled();
    });

    it("asks again the next time the screen opens after a failure", async () => {
        mockFeature.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ enabled: true });
        const first = renderConfig();
        await screen.findByTestId("modifier-switch-extra-1");
        first.unmount();

        renderConfig();

        await screen.findByTestId("modifier-option-group-3");
        expect(mockFeature).toHaveBeenCalledTimes(2);
    });
});
