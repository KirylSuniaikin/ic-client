/* eslint-disable testing-library/no-node-access -- the structure of the Menu tab (what sits in its scroll area, a row beside its switch) IS what these tests pin */
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../shared/i18n";

import ConfigComponent from "./ConfigComponent";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import * as menuAdminApi from "../../../../shared/api/menuAdmin";
import { fetchBaseAppInfo, updateAvailability } from "../../../../shared/api/public";
import { fetchProducts, getDoughInventory } from "../../../../shared/api/management";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { MenuItem } from "../../../menu/types";
import type { BaseAppInfoResponse } from "../../../order/types";
import type { DoughStatus } from "../../dough/types";

/**
 * What the owner's menu editor changes on Config's Menu tab, and what it must leave alone.
 *
 * The project has no snapshot tests, so "every other role sees exactly today's Menu tab" is pinned
 * structurally: the scroll area holds today's children and nothing else, the Save button reads "Save",
 * nothing of the editor is in the DOM, and the menuAdmin API and its stored fold choices are never
 * touched. The reviewer diffs the rendered markup against the commit before the editor on top.
 */

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/menuAdmin");

const mockFetchBaseAppInfo = jest.mocked(fetchBaseAppInfo);
const mockGetDoughInventory = jest.mocked(getDoughInventory);
const mockFetchProducts = jest.mocked(fetchProducts);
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

const DOUGH: DoughStatus = { S: 10, M: 10, L: 10, Brick: 10, availability: { S: true, M: true, L: true, "Brick dough": true } };

function renderConfig(role: StaffRoles | null): void {
    render(
        <ManagementBranchScopeProvider branches={[BRANCH_A, BRANCH_B]} homeBranch={BRANCH_A}>
            <ConfigComponent isOpen onClose={jest.fn()} selectedBranch={BRANCH_A} role={role} />
        </ManagementBranchScopeProvider>
    );
}

async function renderLoadedConfig(role: StaffRoles | null): Promise<void> {
    renderConfig(role);
    await screen.findByText("Menu Availability");
}

/** Every call made to any function of the (automocked) menuAdmin module. */
function menuAdminCalls(): number {
    return Object.values(menuAdminApi).reduce(
        (total, member) => (jest.isMockFunction(member) ? total + member.mock.calls.length : total),
        0
    );
}

/** The scroll area of the Menu tab: the parent of the "Menu Availability" heading, for a role without the editor. */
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

function isSwitchedOn(name: string): boolean {
    const control = groupSwitch(name);
    if (!(control instanceof HTMLInputElement)) throw new Error(`the switch of ${name} is not an input`);
    return control.checked;
}

beforeEach(() => {
    window.localStorage.clear();
    mockFetchBaseAppInfo.mockResolvedValue(baseInfo(MENU));
    mockGetDoughInventory.mockResolvedValue(DOUGH);
    mockUpdateAvailability.mockResolvedValue("ok");
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("ConfigComponent — the Menu tab for every role but the owner", () => {
    const NON_OWNERS = [StaffRoles.COOK, StaffRoles.SUPERVISOR, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, null];

    it.each(NON_OWNERS)("holds exactly today's children in the scroll area for %s", async role => {
        await renderLoadedConfig(role);

        const children = Array.from(plainScrollArea().children);
        // The dough section, the heading, and one row per group: nothing else.
        expect(children).toHaveLength(2 + GROUP_NAMES.length);
        expect(children[0].textContent).toContain("Dough inventory");
        expect(children[1].textContent).toBe("Menu Availability");
        expect(children.slice(2).map(row => row.textContent)).toEqual(GROUP_NAMES);
    });

    it.each(NON_OWNERS)("labels the Save button \"Save\" for %s", async role => {
        await renderLoadedConfig(role);

        expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Save availability" })).toBeNull();
    });

    it.each(NON_OWNERS)("renders nothing of the editor for %s", async role => {
        await renderLoadedConfig(role);

        expect(document.querySelector('[data-testid^="menu-"]')).toBeNull();
        expect(screen.queryByText("Ingredients")).toBeNull();
        expect(screen.queryByText("Availability")).toBeNull();
    });

    it.each(NON_OWNERS)("makes no menuAdmin request and reads no fold choice for %s", async role => {
        const getItem = jest.spyOn(Storage.prototype, "getItem");

        await renderLoadedConfig(role);

        expect(menuAdminCalls()).toBe(0);
        expect(getItem.mock.calls.filter(([key]) => key.startsWith("menuAdmin."))).toEqual([]);
    });

    it.each(NON_OWNERS)("still reads the menu and the dough once each for %s", async role => {
        await renderLoadedConfig(role);

        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(1);
        expect(mockFetchBaseAppInfo).toHaveBeenCalledWith(null, "branch-a");
        expect(mockGetDoughInventory).toHaveBeenCalledTimes(1);
        expect(mockGetDoughInventory).toHaveBeenCalledWith("branch-a");
    });

    it.each([StaffRoles.COOK, StaffRoles.SUPER_MANAGER])("sends today's payload when %s saves", async role => {
        await renderLoadedConfig(role);

        fireEvent.click(groupSwitch("Cola"));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(mockUpdateAvailability).toHaveBeenCalledTimes(1));
        expect(mockUpdateAvailability).toHaveBeenCalledWith([{ type: "group", name: "Cola", enabled: true }], "branch-a", undefined);
    });
});

describe("ConfigComponent — the Menu tab for the owner", () => {
    it("shows the editor's sections", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);

        const grid = screen.getByTestId("menu-editor-sections");
        expect(Array.from(grid.children).map(card => card.getAttribute("data-testid"))).toEqual([
            "menu-section-availability",
            "menu-section-items",
            "menu-section-addons",
            "menu-section-ingredients",
            "menu-section-aggregators",
        ]);
    });

    it("opens Availability around today's body, rows and all", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);

        expect(screen.getByTestId("menu-section-availability-toggle").getAttribute("aria-expanded")).toBe("true");
        const body = screen.getByTestId("menu-section-availability-body");
        expect(body.hidden).toBe(false);
        expect(within(body).getByText("Dough inventory")).toBeTruthy();
        expect(within(body).getByText("Menu Availability")).toBeTruthy();
        for (const name of GROUP_NAMES) {
            expect(within(body).getByText(name)).toBeTruthy();
        }
    });

    it("keeps the other sections folded, and requests nothing for them", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);

        expect(screen.getByTestId("menu-section-ingredients-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByTestId("menu-ingredients")).toBeNull();
        expect(screen.getByTestId("menu-section-addons-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByTestId("menu-addons")).toBeNull();
        expect(screen.getByTestId("menu-section-items-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByTestId("menu-items")).toBeNull();
        expect(screen.getByTestId("menu-section-aggregators-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByTestId("menu-aggregators")).toBeNull();
        expect(menuAdminCalls()).toBe(0);
        expect(mockFetchProducts).not.toHaveBeenCalled();
    });

    it("reads the menu and the dough once each, as before", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);

        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(1);
        expect(mockGetDoughInventory).toHaveBeenCalledTimes(1);
    });

    it("labels the Save bar \"Save availability\"", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);

        expect(screen.getByRole("button", { name: "Save availability" })).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    });

    it("keeps Save disabled until something changes, as before", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);
        const save = screen.getByRole("button", { name: "Save availability" });
        expect(save.hasAttribute("disabled")).toBe(true);

        fireEvent.click(groupSwitch("Cola"));

        expect(save.hasAttribute("disabled")).toBe(false);
    });

    it("sends the very payload a non-owner's save sends", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);

        fireEvent.click(groupSwitch("Cola"));
        fireEvent.click(screen.getByRole("button", { name: "Save availability" }));

        await waitFor(() => expect(mockUpdateAvailability).toHaveBeenCalledTimes(1));
        expect(mockUpdateAvailability).toHaveBeenCalledWith([{ type: "group", name: "Cola", enabled: true }], "branch-a", undefined);
    });

    it("renders today's body once, inside the Availability card, and nowhere else", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);

        const body = screen.getByTestId("menu-section-availability-body");
        expect(screen.getAllByText("Menu Availability")).toHaveLength(1);
        for (const name of GROUP_NAMES) {
            expect(screen.getAllByText(name)).toHaveLength(1);
            expect(within(body).getByText(name)).toBeTruthy();
        }
    });

    it("keeps an unsaved availability edit, and a Save that works, while the Availability card is folded", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);
        fireEvent.click(groupSwitch("Cola"));

        fireEvent.click(screen.getByTestId("menu-section-availability-toggle"));

        expect(screen.getByTestId("menu-section-availability-body").hidden).toBe(true);
        expect(screen.getByRole("button", { name: "Save availability" }).hasAttribute("disabled")).toBe(false);
        fireEvent.click(screen.getByTestId("menu-section-availability-toggle"));
        expect(isSwitchedOn("Cola")).toBe(true);
        fireEvent.click(screen.getByRole("button", { name: "Save availability" }));
        await waitFor(() => expect(mockUpdateAvailability).toHaveBeenCalledTimes(1));
        expect(mockUpdateAvailability).toHaveBeenCalledWith([{ type: "group", name: "Cola", enabled: true }], "branch-a", undefined);
    });

    it("keeps the other tabs and the branch selector it had", async () => {
        await renderLoadedConfig(StaffRoles.OWNER);

        for (const tab of ["Menu", "Schedule", "Delivery", "Penalties", "Payroll"]) {
            expect(screen.getByRole("button", { name: tab })).toBeTruthy();
        }
        expect(screen.getByText("Branch", { selector: "label" })).toBeTruthy();
    });
});
