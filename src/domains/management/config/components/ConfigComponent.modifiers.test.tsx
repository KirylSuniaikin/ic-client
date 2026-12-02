/* eslint-disable testing-library/no-node-access -- the order of the scroll area's children IS what the first test pins */
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import ConfigComponent from "./ConfigComponent";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { fetchBaseAppInfo, updateAvailability } from "../../../../shared/api/public";
import { getDoughInventory } from "../../../../shared/api/management";
import {
    fetchStaffAddonAvailability,
    fetchStaffKeetaOptions,
    saveStaffAddonAvailability,
    setStaffKeetaOptionEnabled,
} from "../../../../shared/api/staffModifiers";
import { KeetaApiError } from "../../keeta/types";
import { makeStatusChange } from "../../keeta/keetaCatalogFixtures.testutil";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { MenuItem } from "../../../menu/types";
import type { BaseAppInfoResponse } from "../../../order/types";
import type { DoughStatus } from "../../dough/types";
import {
    makeStaffAddonResult,
    makeStaffAddons,
    makeStaffKeetaGroups,
} from "../modifierAvailabilityFixtures.testutil";

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/staffModifiers");

const mockFetchBaseAppInfo = jest.mocked(fetchBaseAppInfo);
const mockGetDoughInventory = jest.mocked(getDoughInventory);
const mockUpdateAvailability = jest.mocked(updateAvailability);
const mockAddons = jest.mocked(fetchStaffAddonAvailability);
const mockOptions = jest.mocked(fetchStaffKeetaOptions);
const mockSaveBatch = jest.mocked(saveStaffAddonAvailability);
const mockSetOption = jest.mocked(setStaffKeetaOptionEnabled);

const BRANCH_A: IBranch = { id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en", latitude: null, longitude: null };
const BRANCH_B: IBranch = { id: "branch-b", externalId: "B", branchNo: 2, branchName: "Riffa", locale: "en", latitude: null, longitude: null };

const MENU: MenuItem[] = [
    { available: true, category: "Pizzas", description: "", id: 1, is_best_seller: false, name: "Pepperoni", photo: "", price: 4.5, size: "M" },
    { available: false, category: "Beverages", description: "", id: 3, is_best_seller: false, name: "Cola", photo: "", price: 1, size: "" },
];
const DOUGH: DoughStatus = { S: 10, M: 10, L: 10, Brick: 10, availability: { S: true, M: true, L: true, "Brick dough": true } };

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

function renderConfig(onClose: () => void = jest.fn()): () => void {
    render(
        <ManagementBranchScopeProvider branches={[BRANCH_A, BRANCH_B]} homeBranch={BRANCH_A}>
            <ConfigComponent isOpen onClose={onClose} selectedBranch={BRANCH_A} role={StaffRoles.OWNER} />
        </ManagementBranchScopeProvider>
    );
    return onClose;
}

async function renderLoaded(onClose?: () => void): Promise<() => void> {
    const closer = renderConfig(onClose);
    await screen.findByTestId("modifier-availability-section");
    return closer;
}

function modifierSwitch(testId: string): HTMLInputElement {
    return screen.getByTestId(`modifier-switch-${testId}`) as HTMLInputElement;
}

function saveButton(): HTMLButtonElement {
    return screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
}

function pressSave(): void {
    fireEvent.click(saveButton());
}

function switchBranch(branchName: string): void {
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: branchName }));
}

beforeEach(() => {
    mockFetchBaseAppInfo.mockResolvedValue({ menu: MENU, extraIngr: [], toppings: [], isSDoughAvailable: true, userInfo: null } as BaseAppInfoResponse);
    mockGetDoughInventory.mockResolvedValue(DOUGH);
    mockUpdateAvailability.mockResolvedValue("ok");
    mockAddons.mockResolvedValue(makeStaffAddons());
    mockOptions.mockResolvedValue(makeStaffKeetaGroups());
    mockSaveBatch.mockResolvedValue(makeStaffAddonResult());
    mockSetOption.mockResolvedValue(makeStatusChange({ outcome: "PUSHED", enabled: false }));
});

describe("ConfigComponent: the Modifiers section", () => {
    it("sits after the item rows in the scroll area", async () => {
        await renderLoaded();

        const area = screen.getByText("Menu Availability").parentElement;
        if (area === null) throw new Error("no scroll area");
        const children = Array.from(area.children);
        // dough, heading, two item rows, then the section.
        expect(children).toHaveLength(5);
        expect(children[4]).toBe(screen.getByTestId("modifier-availability-section"));
        expect(children.slice(2, 4).map(row => row.textContent)).toEqual(["Pepperoni", "Cola"]);
    });

    it("enables Save when a modifier is staged and disables it again when it is switched back", async () => {
        await renderLoaded();
        expect(saveButton().disabled).toBe(true);

        fireEvent.click(modifierSwitch("extra-1"));
        expect(saveButton().disabled).toBe(false);

        fireEvent.click(modifierSwitch("extra-1"));
        expect(saveButton().disabled).toBe(true);
    });

    it("asks before a branch switch with a staged modifier, and Discard clears it", async () => {
        await renderLoaded();
        fireEvent.click(modifierSwitch("extra-1"));

        switchBranch("Riffa");
        expect(await screen.findByText("Discard changes?")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Discard & Switch" }));

        await waitFor(() => expect(mockFetchBaseAppInfo).toHaveBeenLastCalledWith(null, "branch-b"));
        await screen.findByTestId("modifier-availability-section");
        expect(modifierSwitch("extra-1").checked).toBe(true);
        expect(saveButton().disabled).toBe(true);
        expect(mockAddons).toHaveBeenCalledTimes(1);
    });

    it("saves the items, then the batch, then each Keeta-only option, and closes", async () => {
        const onClose = await renderLoaded();
        fireEvent.click(screen.getByText("Cola").parentElement?.querySelector("input") as HTMLInputElement);
        fireEvent.click(modifierSwitch("extra-1"));
        fireEvent.click(modifierSwitch("keeta-101"));
        fireEvent.click(modifierSwitch("keeta-201"));

        pressSave();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        const order = [
            mockUpdateAvailability.mock.invocationCallOrder[0],
            mockSaveBatch.mock.invocationCallOrder[0],
            mockSetOption.mock.invocationCallOrder[0],
            mockSetOption.mock.invocationCallOrder[1],
        ];
        expect([...order].sort((a, b) => a - b)).toEqual(order);
        expect(mockSetOption.mock.calls).toEqual([[101, false], [201, false]]);
        expect(screen.queryByTestId("modifier-save-notices")).toBeNull();
    });

    it("does not call updateAvailability when only modifiers changed", async () => {
        const onClose = await renderLoaded();
        fireEvent.click(modifierSwitch("drizzle-11"));

        pressSave();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdateAvailability).not.toHaveBeenCalled();
        expect(mockSaveBatch).toHaveBeenCalledWith({ extras: [], drizzles: [{ id: 11, available: false }] });
    });

    it("keeps the screen open and shows the sentence when a required group is hit", async () => {
        mockSaveBatch.mockResolvedValue(makeStaffAddonResult({
            requiredGroups: [{ groupId: 9, groupCode: "size", groupName: "Size", products: [{ id: 1, code: "p1", displayName: "Margherita" }] }],
        }));
        const onClose = await renderLoaded();
        fireEvent.click(modifierSwitch("extra-1"));

        pressSave();

        expect((await screen.findByTestId("modifier-notice-0")).textContent).toContain("Margherita");
        expect(onClose).not.toHaveBeenCalled();
    });

    it("keeps the screen open on a failed batch, shows the error and sends no Keeta-only call", async () => {
        mockSaveBatch.mockRejectedValue(new KeetaApiError("boom", 500, null));
        const onClose = await renderLoaded();
        fireEvent.click(modifierSwitch("extra-1"));
        fireEvent.click(modifierSwitch("keeta-101"));

        pressSave();

        expect((await screen.findByTestId("modifier-notice-0")).textContent).toContain("Could not save the modifiers: boom");
        expect(mockSetOption).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("keeps the screen open on a failed updateAvailability and sends nothing else", async () => {
        mockUpdateAvailability.mockRejectedValue(new Error("offline"));
        const onClose = await renderLoaded();
        fireEvent.click(screen.getByText("Cola").parentElement?.querySelector("input") as HTMLInputElement);
        fireEvent.click(modifierSwitch("extra-1"));

        pressSave();

        expect((await screen.findByTestId("modifier-notice-0")).textContent).toContain("Could not save the menu availability: offline");
        expect(mockSaveBatch).not.toHaveBeenCalled();
        expect(mockSetOption).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(saveButton().disabled).toBe(false);
    });

    it("leaves a refused Keeta-only change staged, with Save still enabled", async () => {
        mockSetOption.mockResolvedValue(makeStatusChange({ outcome: "FAILED", enabled: true, message: "Keeta said no" }));
        const onClose = await renderLoaded();
        fireEvent.click(modifierSwitch("keeta-101"));

        pressSave();

        await screen.findByTestId("modifier-notice-0");
        expect(modifierSwitch("keeta-101").checked).toBe(false);
        expect(saveButton().disabled).toBe(false);
        expect(onClose).not.toHaveBeenCalled();
    });

    it("clears the notices on the next toggle", async () => {
        mockSetOption.mockResolvedValue(makeStatusChange({ outcome: "FAILED", enabled: true, message: "Keeta said no" }));
        await renderLoaded();
        fireEvent.click(modifierSwitch("keeta-101"));
        pressSave();
        await screen.findByTestId("modifier-notice-0");

        fireEvent.click(modifierSwitch("extra-2"));

        expect(screen.queryByTestId("modifier-save-notices")).toBeNull();
    });

    it("disables the switches and Save while a save runs, and ignores a second press", async () => {
        const slow = deferred<ReturnType<typeof makeStaffAddonResult>>();
        mockSaveBatch.mockReturnValue(slow.promise);
        await renderLoaded();
        fireEvent.click(modifierSwitch("extra-1"));

        pressSave();

        await waitFor(() => expect(saveButton().disabled).toBe(true));
        expect(modifierSwitch("extra-2").disabled).toBe(true);
        expect(modifierSwitch("keeta-101").disabled).toBe(true);
        pressSave();
        expect(mockSaveBatch).toHaveBeenCalledTimes(1);

        await act(async () => {
            slow.resolve(makeStaffAddonResult());
            await slow.promise;
        });
    });

    it("shows no section and no alert when there are no modifiers", async () => {
        mockAddons.mockResolvedValue({ extras: [], drizzles: [] });
        mockOptions.mockResolvedValue([]);
        renderConfig();
        await screen.findByText("Menu Availability");
        await waitFor(() => expect(mockOptions).toHaveBeenCalled());

        expect(screen.queryByTestId("modifier-availability-section")).toBeNull();
    });

    it("shows one inline alert when the staff endpoint fails, and the item list still works", async () => {
        mockAddons.mockRejectedValue(new KeetaApiError("forbidden", 403, null));
        renderConfig();

        expect((await screen.findByTestId("modifier-availability-error")).textContent).toContain("Could not load the modifiers: forbidden");
        expect(screen.getByText("Pepperoni")).toBeTruthy();
    });
});
