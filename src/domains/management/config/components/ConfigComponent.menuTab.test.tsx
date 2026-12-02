/* eslint-disable testing-library/no-node-access -- the structure of the Menu tab (what sits in its scroll area, a row beside its switch) IS what these tests pin */
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../shared/i18n";

import ConfigComponent from "./ConfigComponent";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import * as menuAdminApi from "../../../../shared/api/menuAdmin";
import { fetchBaseAppInfo, updateAvailability } from "../../../../shared/api/public";
import { getDoughInventory } from "../../../../shared/api/management";
import { fetchStaffAddonAvailability, fetchStaffKeetaOptions } from "../../../../shared/api/staffModifiers";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { MenuItem } from "../../../menu/types";
import type { BaseAppInfoResponse } from "../../../order/types";
import type { DoughStatus } from "../../dough/types";

/**
 * Config's Menu tab is the same for every role, the OWNER included: the editor lives on its own Menu screen.
 *
 * The project has no snapshot tests, so "exactly today's Menu tab" is pinned structurally: the scroll area
 * holds today's children and nothing else, the Save button reads "Save", nothing of the editor is in the DOM,
 * and the menuAdmin API and its stored fold choices are never touched.
 */

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/staffModifiers");
jest.mock("../../../../shared/api/menuAdmin");

const mockFetchBaseAppInfo = jest.mocked(fetchBaseAppInfo);
const mockGetDoughInventory = jest.mocked(getDoughInventory);
const mockUpdateAvailability = jest.mocked(updateAvailability);

const BRANCH_A: IBranch = { id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en", latitude: null, longitude: null };
const BRANCH_B: IBranch = { id: "branch-b", externalId: "B", branchNo: 2, branchName: "Riffa", locale: "en", latitude: null, longitude: null };

function makeMenuItem(overrides: Partial<MenuItem>): MenuItem {
    return {
        available: true,
        category: "Pizzas",
        description: "",
        id: 1,
        is_best_seller: false,
        name: "Pepperoni",
        photo: "",
        price: 4.5,
        size: "M",
        ...overrides,
    };
}

// Two groups by name: Pepperoni (two sizes, on) and Cola (one row, off).
const MENU: MenuItem[] = [
    makeMenuItem({ id: 1, name: "Pepperoni", size: "S" }),
    makeMenuItem({ id: 2, name: "Pepperoni", size: "M" }),
    makeMenuItem({ id: 3, name: "Cola", category: "Beverages", size: "", available: false }),
];
const GROUP_NAMES = ["Pepperoni", "Cola"];

function baseInfo(menu: MenuItem[]): BaseAppInfoResponse {
    return { menu, extraIngr: [], toppings: [], isSDoughAvailable: true, userInfo: null };
}

const BRANCH_C: IBranch = { id: "branch-c", externalId: "C", branchNo: 3, branchName: "Muharraq", locale: "en", latitude: null, longitude: null };

const DOUGH: DoughStatus = { S: 10, M: 10, L: 10, Brick: 10, availability: { S: true, M: true, L: true, "Brick dough": true } };

function renderConfig(role: StaffRoles | null, branches: IBranch[] = [BRANCH_A, BRANCH_B]): void {
    render(
        <ManagementBranchScopeProvider branches={branches} homeBranch={BRANCH_A}>
            <ConfigComponent isOpen onClose={jest.fn()} selectedBranch={BRANCH_A} role={role} />
        </ManagementBranchScopeProvider>
    );
}

async function renderLoadedConfig(role: StaffRoles | null, branches?: IBranch[]): Promise<void> {
    renderConfig(role, branches);
    await screen.findByText("Menu Availability");
}

/** Every call made to any function of the (automocked) menuAdmin module. */
function menuAdminCalls(): number {
    return Object.values(menuAdminApi).reduce(
        (total, member) => (jest.isMockFunction(member) ? total + member.mock.calls.length : total),
        0
    );
}

/** The scroll area of the Menu tab: the parent of the "Menu Availability" heading. */
function plainScrollArea(): HTMLElement {
    const parent = screen.getByText("Menu Availability").parentElement;
    if (parent === null) throw new Error("the Menu Availability heading has no parent");
    return parent;
}

function groupSwitch(name: string): HTMLElement {
    const row = screen.getByText(name).parentElement;
    if (row === null) throw new Error(`the row of ${name} has no parent`);
    return within(row).getByRole("switch");
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

/** Picks a branch in the top bar's selector, which stays on screen through the loading screen. */
function switchBranch(branchName: string): void {
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: branchName }));
}

beforeEach(() => {
    window.localStorage.clear();
    mockFetchBaseAppInfo.mockResolvedValue(baseInfo(MENU));
    mockGetDoughInventory.mockResolvedValue(DOUGH);
    jest.mocked(fetchStaffAddonAvailability).mockResolvedValue({ extras: [], drizzles: [] });
    jest.mocked(fetchStaffKeetaOptions).mockResolvedValue([]);
    mockUpdateAvailability.mockResolvedValue("ok");
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("ConfigComponent — the Menu tab for every role", () => {
    const EVERY_ROLE = [StaffRoles.OWNER, StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER, StaffRoles.SUPERVISOR, StaffRoles.COOK, null];

    it.each(EVERY_ROLE)("holds exactly today's children in the scroll area for %s", async role => {
        await renderLoadedConfig(role);

        const children = Array.from(plainScrollArea().children);
        // The dough section, the heading, and one row per group: nothing else.
        expect(children).toHaveLength(2 + GROUP_NAMES.length);
        expect(children[0].textContent).toContain("Dough inventory");
        expect(children[1].textContent).toBe("Menu Availability");
        expect(children.slice(2).map(row => row.textContent)).toEqual(GROUP_NAMES);
    });

    it.each(EVERY_ROLE)("labels the Save button \"Save\" for %s", async role => {
        await renderLoadedConfig(role);

        expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Save availability" })).toBeNull();
    });

    it.each(EVERY_ROLE)("renders nothing of the editor for %s", async role => {
        await renderLoadedConfig(role);

        expect(document.querySelector('[data-testid^="menu-"]')).toBeNull();
        expect(screen.queryByText("Ingredients")).toBeNull();
        expect(screen.queryByText("Availability")).toBeNull();
    });

    it.each(EVERY_ROLE)("makes no menuAdmin request and reads no fold choice for %s", async role => {
        const getItem = jest.spyOn(Storage.prototype, "getItem");

        await renderLoadedConfig(role);

        expect(menuAdminCalls()).toBe(0);
        expect(getItem.mock.calls.filter(([key]) => key.startsWith("menuAdmin."))).toEqual([]);
    });

    it.each(EVERY_ROLE)("still reads the menu and the dough once each for %s", async role => {
        await renderLoadedConfig(role);

        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(1);
        expect(mockFetchBaseAppInfo).toHaveBeenCalledWith(null, "branch-a");
        expect(mockGetDoughInventory).toHaveBeenCalledTimes(1);
        expect(mockGetDoughInventory).toHaveBeenCalledWith("branch-a");
    });

    it.each([StaffRoles.OWNER, StaffRoles.COOK])("sends today's payload when %s saves", async role => {
        await renderLoadedConfig(role);

        fireEvent.click(groupSwitch("Cola"));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(mockUpdateAvailability).toHaveBeenCalledTimes(1));
        expect(mockUpdateAvailability).toHaveBeenCalledWith([{ type: "group", name: "Cola", enabled: true }], "branch-a", undefined);
    });
});

describe.each([StaffRoles.OWNER, StaffRoles.MANAGER])("ConfigComponent — branch switches that overlap, for %s", role => {
    it("lets the branch chosen last win when the answer for an earlier choice arrives after it", async () => {
        await renderLoadedConfig(role, [BRANCH_A, BRANCH_B, BRANCH_C]);
        const slowRiffa = deferred<BaseAppInfoResponse>();
        mockFetchBaseAppInfo
            .mockReturnValueOnce(slowRiffa.promise)
            .mockResolvedValueOnce(baseInfo([makeMenuItem({ id: 7, name: "Muharraq Special" })]));

        switchBranch("Riffa");
        await screen.findByTestId("loading-indicator");
        switchBranch("Muharraq");
        expect(await screen.findByText("Muharraq Special")).toBeTruthy();
        await act(async () => {
            slowRiffa.resolve(baseInfo([makeMenuItem({ id: 9, name: "Riffa Only" })]));
            await slowRiffa.promise;
        });

        expect(mockFetchBaseAppInfo).toHaveBeenLastCalledWith(null, "branch-c");
        expect(screen.getByText("Muharraq Special")).toBeTruthy();
        expect(screen.queryByText("Riffa Only")).toBeNull();
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
    });

    it("keeps the loading screen up until the branch chosen last has answered, however early the earlier one did", async () => {
        await renderLoadedConfig(role, [BRANCH_A, BRANCH_B, BRANCH_C]);
        const quickRiffa = deferred<BaseAppInfoResponse>();
        const slowMuharraq = deferred<BaseAppInfoResponse>();
        mockFetchBaseAppInfo.mockReturnValueOnce(quickRiffa.promise).mockReturnValueOnce(slowMuharraq.promise);

        switchBranch("Riffa");
        await screen.findByTestId("loading-indicator");
        switchBranch("Muharraq");
        await act(async () => {
            quickRiffa.resolve(baseInfo([makeMenuItem({ id: 9, name: "Riffa Only" })]));
            await quickRiffa.promise;
        });

        expect(screen.getByTestId("loading-indicator")).toBeTruthy();
        expect(screen.queryByText("Riffa Only")).toBeNull();
        await act(async () => {
            slowMuharraq.resolve(baseInfo([makeMenuItem({ id: 7, name: "Muharraq Special" })]));
            await slowMuharraq.promise;
        });
        expect(await screen.findByText("Muharraq Special")).toBeTruthy();
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
    });
});
