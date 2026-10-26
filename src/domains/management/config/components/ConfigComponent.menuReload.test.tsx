/* eslint-disable testing-library/no-node-access -- the structure of a menu row (the switch beside its name) IS what these tests read */
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import type { ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../shared/i18n";

import ConfigComponent from "./ConfigComponent";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { fetchBaseAppInfo, updateAvailability } from "../../../../shared/api/public";
import { getDoughInventory } from "../../../../shared/api/management";
import { fetchMenuItem, fetchMenuItems, updateMenuItem } from "../../../../shared/api/menuAdmin";
import { makeGroup, makeGroupSummary } from "../../menu-editor/menuEditorFixtures.testutil";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { MenuItem } from "../../../menu/types";
import type { BaseAppInfoResponse } from "../../../order/types";
import type { DoughStatus } from "../../dough/types";

/**
 * What the menu editor's writes do to Config's Menu tab: the tab follows them silently when it holds no
 * unsaved edits, and says so, without touching the edits, when it does.
 *
 * The editor itself is a probe here: this file is about Config's wiring (the props it hands over, whether the
 * editor stays mounted through a reload), not about the editor's sections, which have suites of their own. The
 * last describe lets the probe wrap the real sections instead, to follow one item save from the editor to the reload.
 */

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/management");
// Called only by the last describe, which renders the real sections; the probe itself never touches it.
jest.mock("../../../../shared/api/menuAdmin");

type ProbeProps = { availability: ReactNode; onMenuChanged: () => void };
type SectionsComponent = (props: ProbeProps) => React.JSX.Element;
const mockProbeProps = jest.fn<void, [ProbeProps]>();
const mockProbeMounted = jest.fn<void, []>();
const mockProbeUnmounted = jest.fn<void, []>();
// The real sections, set by the last describe only; while it is null the probe stands in for them.
let mockRealSections: SectionsComponent | null = null;

jest.mock("../../menu-editor/components/MenuEditorSections", () => {
    // `require` is untyped; the cast to the module's own type restores it, as the other component mocks of this project do.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { useEffect } = require("react") as typeof import("react");
    return {
        MenuEditorSections: (props: ProbeProps) => {
            mockProbeProps(props);
            useEffect(() => {
                mockProbeMounted();
                return () => mockProbeUnmounted();
            }, []);
            const Real = mockRealSections;
            if (Real !== null) return <Real {...props} />;
            return <div data-testid="menu-editor-probe">{props.availability}</div>;
        },
    };
});

const mockFetchBaseAppInfo = jest.mocked(fetchBaseAppInfo);
const mockGetDoughInventory = jest.mocked(getDoughInventory);
const mockUpdateAvailability = jest.mocked(updateAvailability);
const mockFetchMenuItems = jest.mocked(fetchMenuItems);
const mockFetchMenuItem = jest.mocked(fetchMenuItem);
const mockUpdateMenuItem = jest.mocked(updateMenuItem);

const BRANCH_A: IBranch = { id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en", latitude: null, longitude: null };
const BRANCH_B: IBranch = { id: "branch-b", externalId: "B", branchNo: 2, branchName: "Riffa", locale: "en", latitude: null, longitude: null };
const BRANCH_C: IBranch = { id: "branch-c", externalId: "C", branchNo: 3, branchName: "Muharraq", locale: "en", latitude: null, longitude: null };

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

// What the menu holds before the owner saves an item: Pepperoni on, Cola off.
const MENU_BEFORE: MenuItem[] = [
    makeMenuItem({ id: 1, name: "Pepperoni", size: "S" }),
    makeMenuItem({ id: 3, name: "Cola", category: "Beverages", size: "", available: false }),
];
// And after: the owner's new pizza is on the menu.
const MENU_AFTER: MenuItem[] = [...MENU_BEFORE, makeMenuItem({ id: 4, name: "Hawaiian", size: "M" })];

function baseInfo(menu: MenuItem[]): BaseAppInfoResponse {
    return { menu, extraIngr: [], toppings: [], isSDoughAvailable: true, userInfo: null };
}

const DOUGH: DoughStatus = { S: 10, M: 10, L: 10, Brick: 10, availability: { S: true, M: true, L: true, "Brick dough": true } };

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (failure: unknown) => void } {
    let resolve: (value: T) => void = () => undefined;
    let reject: (failure: unknown) => void = () => undefined;
    const promise = new Promise<T>((settle, fail) => {
        resolve = settle;
        reject = fail;
    });
    return { promise, resolve, reject };
}

function renderConfig(role: StaffRoles | null, branches: IBranch[] = [BRANCH_A]): void {
    render(
        <ManagementBranchScopeProvider branches={branches} homeBranch={BRANCH_A}>
            <ConfigComponent isOpen onClose={jest.fn()} selectedBranch={BRANCH_A} role={role} />
        </ManagementBranchScopeProvider>
    );
}

/** The owner's Menu tab once it has loaded: the probe is back after the loading screen. */
async function renderOwner(branches: IBranch[] = [BRANCH_A]): Promise<void> {
    renderConfig(StaffRoles.OWNER, branches);
    await screen.findByTestId("menu-editor-probe");
    // The probe is mounted once before the first load starts and once after it; what counts is what happens next.
    mockProbeMounted.mockClear();
    mockProbeUnmounted.mockClear();
}

/** The editor reporting an item write, as it does after Create, Save, Archive or Restore. */
function menuChanged(): void {
    const calls = mockProbeProps.mock.calls;
    const latest = calls[calls.length - 1][0];
    act(() => latest.onMenuChanged());
}

/**
 * A silent read that has started while the owner holds no edits, with its answer held back. The returned function
 * lets the answer arrive, carrying the given menu.
 */
function holdSilentRead(): (menu: MenuItem[]) => Promise<void> {
    const held = deferred<BaseAppInfoResponse>();
    mockFetchBaseAppInfo.mockReturnValueOnce(held.promise);
    menuChanged();
    return async (menu: MenuItem[]): Promise<void> => {
        await act(async () => {
            held.resolve(baseInfo(menu));
            await held.promise;
        });
    };
}

/** Picks a branch in the top bar's selector, which stays on screen through the loading screen. */
function switchBranch(branchName: string): void {
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(screen.getByRole("option", { name: branchName }));
}

function groupSwitch(name: string): HTMLInputElement {
    const row = screen.getByText(name).parentElement;
    if (row === null) throw new Error(`the row of ${name} has no parent`);
    const control = within(row).getByRole("switch");
    if (!(control instanceof HTMLInputElement)) throw new Error(`the switch of ${name} is not an input`);
    return control;
}

/** The first dough field, the S dough, which the tests type into. */
function doughInput(): HTMLInputElement {
    const field = screen.getAllByRole("textbox")[0];
    if (!(field instanceof HTMLInputElement)) throw new Error("the first text field is not an input");
    return field;
}

function saveButton(): HTMLElement {
    return screen.getByRole("button", { name: "Save availability" });
}

function isSaveDisabled(): boolean {
    return saveButton().hasAttribute("disabled");
}

beforeEach(() => {
    window.localStorage.clear();
    mockRealSections = null;
    mockFetchBaseAppInfo.mockResolvedValueOnce(baseInfo(MENU_BEFORE)).mockResolvedValue(baseInfo(MENU_AFTER));
    mockGetDoughInventory.mockResolvedValue(DOUGH);
    mockUpdateAvailability.mockResolvedValue("ok");
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("ConfigComponent — the owner's menu follows an item write silently", () => {
    it("hands the editor a callback for item writes, along with today's availability body", async () => {
        await renderOwner();

        const calls = mockProbeProps.mock.calls;
        expect(typeof calls[calls.length - 1][0].onMenuChanged).toBe("function");
        expect(screen.getByText("Menu Availability")).toBeTruthy();
    });

    it("reads the menu and the dough again for the same branch", async () => {
        await renderOwner();

        menuChanged();

        await waitFor(() => expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(2));
        expect(mockFetchBaseAppInfo).toHaveBeenLastCalledWith(null, "branch-a");
        expect(mockGetDoughInventory).toHaveBeenCalledTimes(2);
        expect(mockGetDoughInventory).toHaveBeenLastCalledWith("branch-a");
    });

    it("never shows the loading screen while it reads, and keeps the editor mounted", async () => {
        await renderOwner();
        const reread = deferred<BaseAppInfoResponse>();
        mockFetchBaseAppInfo.mockReturnValueOnce(reread.promise);

        menuChanged();

        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
        expect(screen.getByTestId("menu-editor-probe")).toBeTruthy();
        await act(async () => {
            reread.resolve(baseInfo(MENU_AFTER));
            await reread.promise;
        });
        await screen.findByText("Hawaiian");
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
        expect(mockProbeMounted).not.toHaveBeenCalled();
        expect(mockProbeUnmounted).not.toHaveBeenCalled();
    });

    it("shows the rows of the new answer", async () => {
        await renderOwner();
        expect(screen.queryByText("Hawaiian")).toBeNull();

        menuChanged();

        expect(await screen.findByText("Hawaiian")).toBeTruthy();
        expect(screen.getByText("Pepperoni")).toBeTruthy();
        expect(screen.getByText("Cola")).toBeTruthy();
    });

    it("raises no alert and leaves Save disabled", async () => {
        await renderOwner();

        menuChanged();
        await screen.findByText("Hawaiian");

        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
        expect(isSaveDisabled()).toBe(true);
    });

    it("keeps the screen and its rows when the read fails, and does not alert", async () => {
        await renderOwner();
        mockFetchBaseAppInfo.mockRejectedValueOnce(new Error("offline"));
        const logged = jest.spyOn(console, "error").mockImplementation(() => undefined);

        menuChanged();

        await waitFor(() => expect(logged).toHaveBeenCalled());
        expect(screen.getByText("Pepperoni")).toBeTruthy();
        expect(screen.queryByText("Hawaiian")).toBeNull();
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
        expect(mockProbeUnmounted).not.toHaveBeenCalled();
    });

    it("lets the later read win when two answer out of order", async () => {
        await renderOwner();
        const first = deferred<BaseAppInfoResponse>();
        const second = deferred<BaseAppInfoResponse>();
        mockFetchBaseAppInfo.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

        menuChanged();
        menuChanged();
        await act(async () => {
            second.resolve(baseInfo(MENU_AFTER));
            await second.promise;
        });
        await screen.findByText("Hawaiian");
        await act(async () => {
            first.resolve(baseInfo([makeMenuItem({ id: 9, name: "Stale Special" })]));
            await first.promise;
        });

        expect(screen.getByText("Hawaiian")).toBeTruthy();
        expect(screen.queryByText("Stale Special")).toBeNull();
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
    });

    it("drops the answer of a read for the branch the owner has left", async () => {
        await renderOwner([BRANCH_A, BRANCH_B]);
        const old = deferred<BaseAppInfoResponse>();
        mockFetchBaseAppInfo.mockReturnValueOnce(old.promise);
        menuChanged();

        fireEvent.mouseDown(screen.getByRole("combobox"));
        fireEvent.click(screen.getByRole("option", { name: "Riffa" }));
        await screen.findByText("Hawaiian");
        await act(async () => {
            old.resolve(baseInfo([makeMenuItem({ id: 9, name: "Al Hidd Only" })]));
            await old.promise;
        });

        expect(mockFetchBaseAppInfo).toHaveBeenLastCalledWith(null, "branch-b");
        expect(screen.getByText("Hawaiian")).toBeTruthy();
        expect(screen.queryByText("Al Hidd Only")).toBeNull();
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
    });

    it("shows the loading screen when the branch is switched, as before, and then the new branch's rows", async () => {
        await renderOwner([BRANCH_A, BRANCH_B]);
        const switched = deferred<BaseAppInfoResponse>();
        mockFetchBaseAppInfo.mockReturnValueOnce(switched.promise);

        fireEvent.mouseDown(screen.getByRole("combobox"));
        fireEvent.click(screen.getByRole("option", { name: "Riffa" }));

        expect(await screen.findByTestId("loading-indicator")).toBeTruthy();
        await act(async () => {
            switched.resolve(baseInfo(MENU_AFTER));
            await switched.promise;
        });
        expect(await screen.findByText("Hawaiian")).toBeTruthy();
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
    });
});

describe("ConfigComponent — branch switches that overlap", () => {
    it("lets the branch chosen last win when the answer for an earlier choice arrives after it", async () => {
        await renderOwner([BRANCH_A, BRANCH_B, BRANCH_C]);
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
        await renderOwner([BRANCH_A, BRANCH_B, BRANCH_C]);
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

describe("ConfigComponent — unsaved availability edits are never overwritten", () => {
    it("raises the alert instead of reading when a group is toggled, and keeps the toggle", async () => {
        await renderOwner();
        fireEvent.click(groupSwitch("Cola"));

        menuChanged();

        const alert = await screen.findByTestId("menu-stale-alert");
        expect(alert.textContent).toContain("The menu changed. Refresh to see it here.");
        expect(within(alert).getByRole("button", { name: "Refresh" })).toBeTruthy();
        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(1);
        expect(mockGetDoughInventory).toHaveBeenCalledTimes(1);
        expect(groupSwitch("Cola").checked).toBe(true);
        expect(isSaveDisabled()).toBe(false);
    });

    it("counts an unsaved dough edit as well", async () => {
        await renderOwner();
        fireEvent.change(doughInput(), { target: { value: "7" } });

        menuChanged();

        expect(await screen.findByTestId("menu-stale-alert")).toBeTruthy();
        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(1);
    });

    it("puts the alert above the editor, and the editor stays", async () => {
        await renderOwner();
        fireEvent.click(groupSwitch("Cola"));

        menuChanged();

        const alert = await screen.findByTestId("menu-stale-alert");
        const probe = screen.getByTestId("menu-editor-probe");
        expect(alert.compareDocumentPosition(probe) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(mockProbeUnmounted).not.toHaveBeenCalled();
    });

    it("asks before refreshing when there are unsaved edits, naming what would be lost", async () => {
        await renderOwner();
        fireEvent.click(groupSwitch("Cola"));
        menuChanged();

        fireEvent.click(await screen.findByTestId("menu-stale-refresh"));

        const sheet = await screen.findByTestId("menu-refresh-sheet");
        expect(within(sheet).getByText("Discard availability changes?")).toBeTruthy();
        expect(within(sheet).getByText("Refreshing replaces your unsaved availability and dough changes with the saved menu.")).toBeTruthy();
        expect(within(sheet).getByTestId("menu-refresh-sheet-confirm").textContent).toBe("Discard and refresh");
        expect(within(sheet).getByTestId("menu-refresh-sheet-cancel").textContent).toBe("Keep editing");
        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(1);
    });

    it("changes nothing when the owner chooses Keep editing", async () => {
        await renderOwner();
        fireEvent.click(groupSwitch("Cola"));
        menuChanged();
        fireEvent.click(await screen.findByTestId("menu-stale-refresh"));
        await screen.findByTestId("menu-refresh-sheet");

        fireEvent.click(screen.getByTestId("menu-refresh-sheet-cancel"));

        await waitFor(() => expect(screen.queryByTestId("menu-refresh-sheet")).toBeNull());
        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-stale-alert")).toBeTruthy();
        expect(groupSwitch("Cola").checked).toBe(true);
        expect(isSaveDisabled()).toBe(false);
    });

    it("discards the edits, reads the menu again and takes the alert away when the owner confirms", async () => {
        await renderOwner();
        fireEvent.click(groupSwitch("Cola"));
        fireEvent.change(doughInput(), { target: { value: "7" } });
        menuChanged();
        fireEvent.click(await screen.findByTestId("menu-stale-refresh"));
        await screen.findByTestId("menu-refresh-sheet");

        fireEvent.click(screen.getByTestId("menu-refresh-sheet-confirm"));

        expect(await screen.findByText("Hawaiian")).toBeTruthy();
        // The question fades out first; until it is gone the page behind it is hidden from role queries.
        await waitFor(() => expect(screen.queryByTestId("menu-refresh-sheet")).toBeNull());
        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(2);
        expect(mockGetDoughInventory).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
        expect(groupSwitch("Cola").checked).toBe(false);
        expect(doughInput().value).toBe("10");
        expect(isSaveDisabled()).toBe(true);
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
        expect(mockProbeUnmounted).not.toHaveBeenCalled();
    });

    it("refreshes at once, with no question, when the edits were undone since", async () => {
        await renderOwner();
        fireEvent.click(groupSwitch("Cola"));
        menuChanged();
        await screen.findByTestId("menu-stale-alert");
        fireEvent.click(groupSwitch("Cola"));
        expect(isSaveDisabled()).toBe(true);

        fireEvent.click(screen.getByTestId("menu-stale-refresh"));

        expect(await screen.findByText("Hawaiian")).toBeTruthy();
        expect(screen.queryByTestId("menu-refresh-sheet")).toBeNull();
        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(2);
    });

    it("keeps the alert until a read succeeds", async () => {
        await renderOwner();
        fireEvent.click(groupSwitch("Cola"));
        menuChanged();
        await screen.findByTestId("menu-stale-alert");
        fireEvent.click(groupSwitch("Cola"));
        mockFetchBaseAppInfo.mockRejectedValueOnce(new Error("offline"));
        const logged = jest.spyOn(console, "error").mockImplementation(() => undefined);

        fireEvent.click(screen.getByTestId("menu-stale-refresh"));

        await waitFor(() => expect(logged).toHaveBeenCalled());
        expect(screen.getByTestId("menu-stale-alert")).toBeTruthy();
        fireEvent.click(screen.getByTestId("menu-stale-refresh"));
        await waitFor(() => expect(screen.queryByTestId("menu-stale-alert")).toBeNull());
    });

    it("takes the alert away when the owner switches branch, since that reads the whole menu afresh", async () => {
        await renderOwner([BRANCH_A, BRANCH_B]);
        fireEvent.click(groupSwitch("Cola"));
        menuChanged();
        await screen.findByTestId("menu-stale-alert");

        fireEvent.mouseDown(screen.getByRole("combobox"));
        fireEvent.click(screen.getByRole("option", { name: "Riffa" }));
        fireEvent.click(await screen.findByRole("button", { name: "Discard & Switch" }));

        expect(await screen.findByText("Hawaiian")).toBeTruthy();
        expect(mockFetchBaseAppInfo).toHaveBeenLastCalledWith(null, "branch-b");
        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
        expect(isSaveDisabled()).toBe(true);
    });

    it("lets a later save, then a write, read silently again", async () => {
        await renderOwner();
        fireEvent.click(groupSwitch("Cola"));
        menuChanged();
        await screen.findByTestId("menu-stale-alert");
        fireEvent.click(groupSwitch("Cola"));
        fireEvent.click(screen.getByTestId("menu-stale-refresh"));
        await screen.findByText("Hawaiian");

        menuChanged();

        await waitFor(() => expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(3));
        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
    });

    it("still saves the owner's edits with today's payload while the alert is up", async () => {
        await renderOwner();
        fireEvent.click(groupSwitch("Cola"));
        menuChanged();
        await screen.findByTestId("menu-stale-alert");

        fireEvent.click(saveButton());

        await waitFor(() => expect(mockUpdateAvailability).toHaveBeenCalledTimes(1));
        expect(mockUpdateAvailability).toHaveBeenCalledWith([{ type: "group", name: "Cola", enabled: true }], "branch-a", undefined);
    });
});

describe("ConfigComponent — edits made while a silent read is still out", () => {
    it("keeps a group the owner toggled, raises the alert and saves exactly that toggle", async () => {
        await renderOwner();
        const answer = holdSilentRead();
        fireEvent.click(groupSwitch("Cola"));

        await answer(MENU_AFTER);

        expect(await screen.findByTestId("menu-stale-alert")).toBeTruthy();
        expect(groupSwitch("Cola").checked).toBe(true);
        expect(screen.queryByText("Hawaiian")).toBeNull();
        expect(isSaveDisabled()).toBe(false);
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
        fireEvent.click(saveButton());
        await waitFor(() => expect(mockUpdateAvailability).toHaveBeenCalledTimes(1));
        expect(mockUpdateAvailability).toHaveBeenCalledWith([{ type: "group", name: "Cola", enabled: true }], "branch-a", undefined);
    });

    it("keeps a dough count the owner typed, raises the alert and saves that count", async () => {
        await renderOwner();
        const answer = holdSilentRead();
        fireEvent.change(doughInput(), { target: { value: "7" } });

        await answer(MENU_AFTER);

        expect(await screen.findByTestId("menu-stale-alert")).toBeTruthy();
        expect(doughInput().value).toBe("7");
        expect(screen.queryByText("Hawaiian")).toBeNull();
        expect(isSaveDisabled()).toBe(false);
        fireEvent.click(saveButton());
        await waitFor(() => expect(mockUpdateAvailability).toHaveBeenCalledTimes(1));
        expect(mockUpdateAvailability).toHaveBeenCalledWith([], "branch-a", { ...DOUGH, S: 7 });
    });

    it("applies the answer after all when the edit was undone before it arrived", async () => {
        await renderOwner();
        const answer = holdSilentRead();
        fireEvent.click(groupSwitch("Cola"));
        fireEvent.click(groupSwitch("Cola"));

        await answer(MENU_AFTER);

        expect(await screen.findByText("Hawaiian")).toBeTruthy();
        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
        expect(isSaveDisabled()).toBe(true);
    });

    it("leaves the rest to the Refresh question, which reads the menu again once the owner agrees to discard", async () => {
        await renderOwner();
        const answer = holdSilentRead();
        fireEvent.click(groupSwitch("Cola"));
        await answer(MENU_AFTER);
        fireEvent.click(await screen.findByTestId("menu-stale-refresh"));
        await screen.findByTestId("menu-refresh-sheet");

        fireEvent.click(screen.getByTestId("menu-refresh-sheet-confirm"));

        expect(await screen.findByText("Hawaiian")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("menu-refresh-sheet")).toBeNull());
        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
        expect(groupSwitch("Cola").checked).toBe(false);
        expect(isSaveDisabled()).toBe(true);
    });

    it("still reads the menu afresh, without the alert, when nothing was edited while it was out", async () => {
        await renderOwner();
        const answer = holdSilentRead();

        await answer(MENU_AFTER);

        expect(await screen.findByText("Hawaiian")).toBeTruthy();
        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
    });
});

describe("ConfigComponent — every other role", () => {
    it.each([StaffRoles.COOK, StaffRoles.SUPERVISOR, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, null])(
        "never mounts the editor, the alert or the refresh question for %s",
        async role => {
            renderConfig(role);
            await screen.findByText("Menu Availability");

            expect(screen.queryByTestId("menu-editor-probe")).toBeNull();
            expect(mockProbeProps).not.toHaveBeenCalled();
            expect(mockProbeMounted).not.toHaveBeenCalled();
            expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
            expect(screen.queryByTestId("menu-refresh-sheet")).toBeNull();
        }
    );
});

describe("ConfigComponent — an item saved in the real editor", () => {
    const TRUFFLE = makeGroup({ groupId: 60, category: "Pizzas", name: "Truffle Special", nameAr: null, description: "Black truffle" });

    beforeEach(() => {
        // `requireActual` is untyped; the cast to the module's own type restores it, as the other component mocks of this project do.
        const actual = jest.requireActual("../../menu-editor/components/MenuEditorSections") as typeof import("../../menu-editor/components/MenuEditorSections");
        mockRealSections = actual.MenuEditorSections;
        mockFetchMenuItems.mockResolvedValue([makeGroupSummary({ groupId: 60, category: "Pizzas", name: "Truffle Special", nameAr: null })]);
        mockFetchMenuItem.mockResolvedValue(TRUFFLE);
        mockUpdateMenuItem.mockImplementation(async (groupId, request) => makeGroup({ ...TRUFFLE, groupId, description: request.description }));
    });

    /** The owner's Menu tab, the Items card opened and the item's editor on screen. */
    async function openTruffleEditor(): Promise<void> {
        await screen.findByTestId("menu-editor-sections");
        fireEvent.click(screen.getByTestId("menu-section-items-toggle"));
        fireEvent.click(await screen.findByTestId("menu-item-open-60"));
        await screen.findByTestId("menu-item-name");
    }

    function typeDescription(text: string): void {
        fireEvent.change(screen.getByTestId("menu-item-description"), { target: { value: text } });
    }

    it("keeps the editor open, with its notice, through the silent reload that the save causes", async () => {
        renderConfig(StaffRoles.OWNER);
        await openTruffleEditor();
        typeDescription("Black truffle and cream");
        const reread = deferred<BaseAppInfoResponse>();
        mockFetchBaseAppInfo.mockReturnValueOnce(reread.promise);

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        await screen.findByTestId("menu-item-saved");
        await waitFor(() => expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(2));
        expect(mockGetDoughInventory).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
        expect(screen.getByTestId("menu-item-editor")).toBeTruthy();
        await act(async () => {
            reread.resolve(baseInfo(MENU_AFTER));
            await reread.promise;
        });
        expect(await screen.findByText("Hawaiian")).toBeTruthy();
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
        expect(screen.getByTestId("menu-item-saved").textContent).toBe("Saved.");
        expect(screen.getByTestId("menu-item-description")).toHaveProperty("value", "Black truffle and cream");
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("keeps a group toggled after the editor closed, while the reload that the save caused is still out", async () => {
        renderConfig(StaffRoles.OWNER);
        await openTruffleEditor();
        typeDescription("Black truffle and cream");
        const reread = deferred<BaseAppInfoResponse>();
        mockFetchBaseAppInfo.mockReturnValueOnce(reread.promise);
        fireEvent.click(screen.getByTestId("menu-item-submit"));
        await screen.findByTestId("menu-item-saved");
        await waitFor(() => expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(2));
        fireEvent.click(screen.getByTestId("menu-item-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-item-editor")).toBeNull());
        fireEvent.click(groupSwitch("Cola"));

        await act(async () => {
            reread.resolve(baseInfo(MENU_AFTER));
            await reread.promise;
        });

        expect(await screen.findByTestId("menu-stale-alert")).toBeTruthy();
        expect(groupSwitch("Cola").checked).toBe(true);
        expect(screen.queryByText("Hawaiian")).toBeNull();
        expect(isSaveDisabled()).toBe(false);
    });

    it("raises the stale alert, and reads nothing, when the owner holds unsaved availability edits", async () => {
        renderConfig(StaffRoles.OWNER);
        await screen.findByTestId("menu-editor-sections");
        fireEvent.click(groupSwitch("Cola"));
        await openTruffleEditor();
        typeDescription("Black truffle and cream");

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        await screen.findByTestId("menu-item-saved");
        expect(await screen.findByTestId("menu-stale-alert")).toBeTruthy();
        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(1);
        expect(mockGetDoughInventory).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-item-editor")).toBeTruthy();
        // The open editor hides the page behind it from role queries, so the Save bar is asked for with `hidden`.
        expect(screen.getByRole("button", { name: "Save availability", hidden: true }).hasAttribute("disabled")).toBe(false);
    });

    it("does not read the menu again for an edit the server refused", async () => {
        mockUpdateMenuItem.mockRejectedValue(new Error("offline"));
        renderConfig(StaffRoles.OWNER);
        await openTruffleEditor();
        typeDescription("Black truffle and cream");

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        await screen.findByTestId("menu-item-error");
        expect(mockFetchBaseAppInfo).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("menu-stale-alert")).toBeNull();
    });
});
