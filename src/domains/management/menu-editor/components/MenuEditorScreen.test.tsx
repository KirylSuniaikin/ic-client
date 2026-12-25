import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import LtrBoundary from "../../../../shared/components/LtrBoundary";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import * as menuAdminApi from "../../../../shared/api/menuAdmin";
import {
    createMenuItem,
    dryRunKeeta,
    fetchAggregators,
    fetchExtras,
    fetchIngredients,
    fetchMenuCategories,
    fetchMenuItems,
    fetchToppings,
    pushKeeta,
} from "../../../../shared/api/menuAdmin";
import * as keetaApi from "../../../../shared/api/keeta";
import * as managementApi from "../../../../shared/api/management";
import { fetchProducts } from "../../../../shared/api/management";
import { fetchItemModifiers, fetchModifierGroup, fetchModifierGroups, fetchModifierTargets } from "../../../../shared/api/modifierGroups";
import { CONVERTED_GROUPS, makeItemModifiers, makeModifierGroup, makeModifierOption, makeModifierTargets } from "../modifierGroupFixtures.testutil";
import { setPhone } from "../../purchases/components/testMedia";
import { useModifierGroupsFeature } from "../../_shared/hooks/useModifierGroupsFeature";
import { fetchRecipeItems } from "../../../../shared/api/recipes";
import type { IBranch } from "../../inventory/types";
import {
    BUILT_IN_CATEGORIES,
    makeAggregatorShop,
    makeAggregators,
    makeCategory,
    makeGroup,
    makeGroupSummary,
    makeSizeDetail,
} from "../menuEditorFixtures.testutil";
import { makeIssue, makeSyncReport } from "../../keeta/keetaFixtures.testutil";
import { MenuAdminApiError } from "../types";
import { MenuEditorScreen } from "./MenuEditorScreen";
import { StaffRoles } from "../../../auth/types";
import { fetchKeetaItemAvailableTime, fetchKeetaGroups, fetchKeetaProduct } from "../../../../shared/api/keeta";
import { makeItemAvailableTime, makeProduct } from "../../keeta/keetaCatalogFixtures.testutil";
import type { KeetaSyncTarget } from "../../keeta/types";
/** The store a check was asked for; the menu's sync always names stores, never branches. */
function shopOf(target: KeetaSyncTarget): number | null {
    return "shopId" in target ? target.shopId : null;
}


jest.mock("../../../../shared/api/menuAdmin");
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/keeta");
jest.mock("../../../../shared/api/modifierGroups");
jest.mock("../../_shared/hooks/useModifierGroupsFeature");

beforeEach(() => {
    jest.mocked(useModifierGroupsFeature).mockReturnValue({ loading: false, enabled: false });
});
jest.mock("../../../../shared/api/recipes");

const mockFetchMenuItems = jest.mocked(fetchMenuItems);
const mockFetchExtras = jest.mocked(fetchExtras);
const mockFetchToppings = jest.mocked(fetchToppings);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockCreateMenuItem = jest.mocked(createMenuItem);
const mockFetchProducts = jest.mocked(fetchProducts);
const mockFetchCategories = jest.mocked(fetchMenuCategories);
const mockFetchAggregators = jest.mocked(fetchAggregators);
const mockDryRun = jest.mocked(dryRunKeeta);
const mockPush = jest.mocked(pushKeeta);

const TWO_STORES = makeAggregators({
    shops: [
        makeAggregatorShop({ shopId: 101, shopName: "IC Pizza Al Hidd", upToDate: true }),
        makeAggregatorShop({ shopId: 202, shopName: "IC Pizza Seef", branchName: "Seef", upToDate: false }),
    ],
});

const BRANCH: IBranch = { id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en", latitude: null, longitude: null };

function renderScreen(open: boolean = true, onClose: () => void = () => undefined, role: StaffRoles = StaffRoles.OWNER): void {
    render(
        <ManagementBranchScopeProvider branches={[BRANCH]} homeBranch={BRANCH}>
            <MenuEditorScreen open={open} onClose={onClose} role={role} />
        </ManagementBranchScopeProvider>
    );
}

/** The header reads the channels' stores at mount; waiting for its answer keeps the update inside the test. */
async function settleChannels(): Promise<void> {
    await waitFor(() => expect(screen.getByTestId("menu-channel-chip-keeta").getAttribute("data-state")).not.toBe("loading"));
}

/** Every call made to any function of the (automocked) menuAdmin module. */
function menuAdminCalls(): number {
    return Object.values(menuAdminApi).reduce(
        (total, member) => (jest.isMockFunction(member) ? total + member.mock.calls.length : total),
        0
    );
}

beforeEach(() => {
    window.localStorage.clear();
    mockFetchMenuItems.mockResolvedValue([makeGroupSummary({ groupId: 10, name: "Margherita" })]);
    mockFetchExtras.mockResolvedValue([]);
    mockFetchToppings.mockResolvedValue([]);
    mockFetchIngredients.mockResolvedValue([]);
    mockFetchProducts.mockResolvedValue([]);
    jest.mocked(fetchRecipeItems).mockResolvedValue([]);
    mockFetchCategories.mockResolvedValue([...BUILT_IN_CATEGORIES, makeCategory()]);
    mockFetchAggregators.mockResolvedValue(TWO_STORES);
    jest.mocked(fetchKeetaItemAvailableTime).mockResolvedValue(makeItemAvailableTime());
    // The editor reads the item's Keeta products (one per size) and the choice groups for its Channels and Modifiers cards.
    jest.mocked(fetchKeetaProduct).mockImplementation(async id => makeProduct({ id, menuItemId: null, groups: [] }));
    jest.mocked(fetchKeetaGroups).mockResolvedValue([]);
});

describe("MenuEditorScreen", () => {
    it("is titled Menu and shows the owner's cards in order", async () => {
        renderScreen();
        await settleChannels();

        expect(screen.getByTestId("menu-editor-screen")).toBeTruthy();
        expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual([
            "Categories",
            "Items",
            "Modifiers",
            "Ingredients",
            "Prep products",
        ]);
        expect(screen.getByText("Menu")).toBeTruthy();
    });

    it("requests only the channels' stores at mount, for the Sync to channels chips", async () => {
        renderScreen();

        await screen.findByText("Keeta: Changes to send");
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
        expect(menuAdminCalls()).toBe(1);
    });

    it("starts Categories folded and reads the categories once when it is opened", async () => {
        renderScreen();
        expect(screen.getByTestId("menu-section-categories-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(mockFetchCategories).not.toHaveBeenCalled();
        await settleChannels();

        fireEvent.click(screen.getByTestId("menu-section-categories-toggle"));

        await waitFor(() => expect(within(screen.getByTestId("menu-categories")).getByText("Wraps")).toBeTruthy());
        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
        // The categories, and the channels' stores the header reads at mount.
        expect(menuAdminCalls()).toBe(2);
    });

    it("reads the items once when Items is opened", async () => {
        renderScreen();
        await settleChannels();

        fireEvent.click(screen.getByTestId("menu-section-items-toggle"));

        await waitFor(() => expect(within(screen.getByTestId("menu-items")).getByText("Margherita")).toBeTruthy());
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("shows the snackbar on the screen when an item is saved from the Items card", async () => {
        mockCreateMenuItem.mockResolvedValue(
            makeGroup({
                groupId: 77,
                category: "Sides",
                name: "Onion Rings",
                position: 5,
                visibleBranchIds: [],
                sizes: [makeSizeDetail({ menuItemId: 771, size: null, price: 1.5, keetaPrice: 1.6, recipe: [] })],
            })
        );
        renderScreen();
        fireEvent.click(screen.getByTestId("menu-section-items-toggle"));
        await screen.findByTestId("menu-item-row-10");
        fireEvent.click(screen.getByTestId("menu-items-chip-sides"));
        fireEvent.click(screen.getByTestId("menu-items-add"));
        fireEvent.change(await screen.findByTestId("menu-item-name"), { target: { value: "Onion Rings" } });
        fireEvent.change(screen.getByTestId("menu-item-price-single"), { target: { value: "1.5" } });
        fireEvent.change(screen.getByTestId("menu-item-keeta-single"), { target: { value: "1.6" } });

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        expect(await screen.findByText("Onion Rings created")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("menu-item-name")).toBeNull());
    });

    it("closes from the back button", async () => {
        const onClose = jest.fn();
        renderScreen(true, onClose);
        await settleChannels();

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("renders nothing while it is closed", () => {
        renderScreen(false);

        expect(screen.queryByTestId("menu-editor-screen")).toBeNull();
        expect(menuAdminCalls()).toBe(0);
    });

    describe("inside the English-pinned admin while the app language is Arabic", () => {
        afterEach(async () => {
            await i18n.changeLanguage("en");
        });

        it("renders English, not the Arabic bundle", async () => {
            await i18n.changeLanguage("ar");
            render(
                <LtrBoundary>
                    <ManagementBranchScopeProvider branches={[BRANCH]} homeBranch={BRANCH}>
                        <MenuEditorScreen open onClose={() => undefined} role={StaffRoles.OWNER} />
                    </ManagementBranchScopeProvider>
                </LtrBoundary>
            );

            await settleChannels();
            expect(screen.getByText("Menu")).toBeTruthy();
            expect(screen.getByText("Modifiers")).toBeTruthy();
            expect(screen.getByText("Sync to channels")).toBeTruthy();
            expect(screen.queryByText("القائمة")).toBeNull();
        });
    });
});

describe("MenuEditorScreen: a manager", () => {
    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER])(
        "shows %s Recipes and Prep products, with no channel sync and no owner-only request",
        async role => {
            renderScreen(true, () => undefined, role);

            fireEvent.click(screen.getByTestId("menu-section-recipes-toggle"));
            fireEvent.click(screen.getByTestId("menu-section-preps-toggle"));

            expect(await screen.findByTestId("menu-recipes")).toBeTruthy();
            expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual(["Recipes", "Prep products"]);
            expect(screen.queryByTestId("menu-sync-channels")).toBeNull();
            expect(screen.queryByTestId("menu-channel-chip-keeta")).toBeNull();
            expect(menuAdminCalls()).toBe(0);
            expect(jest.mocked(fetchKeetaGroups)).not.toHaveBeenCalled();
        }
    );
});

describe("MenuEditorScreen: the recipe editor's sections", () => {
    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER])("gives %s the Menu title and a Back button that closes", role => {
        const onClose = jest.fn();
        renderScreen(true, onClose, role);

        expect(screen.getByText("Menu")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: /back/i }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("makes no Keeta or menu admin call for a manager, even with every owner card remembered open", async () => {
        for (const section of ["categories", "items", "modifiers", "ingredients", "recipes", "preps"]) {
            window.localStorage.setItem(`menuAdmin.section.${section}`, "expanded");
        }

        renderScreen(true, () => undefined, StaffRoles.MANAGER);

        expect(await screen.findByTestId("menu-recipes")).toBeTruthy();
        expect(await screen.findByTestId("menu-preps")).toBeTruthy();
        // The module also exports constants; one function's type stands for them all, as only the calls are read.
        const keetaFunctions = Object.values(keetaApi).filter((member): member is typeof fetchKeetaGroups => typeof member === "function");
        const keetaCalls = keetaFunctions.flatMap(member => jest.mocked(member).mock.calls);
        expect(keetaCalls).toEqual([]);
        expect(menuAdminCalls()).toBe(0);
    });

    it("lets the owner open Prep products, and offers the owner no Recipes card", async () => {
        renderScreen();
        await settleChannels();
        expect(screen.queryByTestId("menu-preps")).toBeNull();

        fireEvent.click(screen.getByTestId("menu-section-preps-toggle"));

        expect(await screen.findByTestId("menu-preps")).toBeTruthy();
        expect(screen.queryByTestId("menu-section-recipes")).toBeNull();
    });
});

describe("MenuEditorScreen: Sync to channels", () => {
    it("shows the Sync button in the top bar and one chip per channel", async () => {
        renderScreen();

        await settleChannels();
        const chip = screen.getByTestId("menu-channel-chip-keeta");
        expect(chip.textContent).toBe("Keeta: Changes to send");
        expect(chip.getAttribute("data-state")).toBe("changes");
        expect(within(screen.getByRole("banner")).getByTestId("menu-sync-channels").textContent).toBe("Sync to channels");
        expect(screen.getByTestId("menu-sync-channels").hasAttribute("disabled")).toBe(false);
    });

    it("says Up to date when every store is", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ upToDate: true })] }));
        renderScreen();

        await waitFor(() => expect(screen.getByTestId("menu-channel-chip-keeta").textContent).toBe("Keeta: Up to date"));
    });

    it("cannot sync while no store is linked, and says so on the chip", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [] }));
        renderScreen();

        await waitFor(() => expect(screen.getByTestId("menu-channel-chip-keeta").textContent).toBe("Keeta: No store linked"));
        expect(screen.getByTestId("menu-sync-channels").hasAttribute("disabled")).toBe(true);
    });

    it("shows a failed read with Retry, and reads again on Retry", async () => {
        mockFetchAggregators.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        renderScreen();

        expect((await screen.findByTestId("menu-channel-error")).textContent).toContain("Request failed (HTTP 500)");
        expect(screen.getByTestId("menu-channel-chip-keeta").textContent).toBe("Keeta: Could not check");
        fireEvent.click(screen.getByTestId("menu-channel-retry"));

        await waitFor(() => expect(screen.getByTestId("menu-channel-chip-keeta").textContent).toBe("Keeta: Changes to send"));
        expect(mockFetchAggregators).toHaveBeenCalledTimes(2);
    });

    it("asks first, naming every channel with its stores, and sends nothing on Cancel", async () => {
        renderScreen();
        await screen.findByText("Keeta: Changes to send");

        fireEvent.click(screen.getByTestId("menu-sync-channels"));

        const sheet = await screen.findByTestId("menu-sync-confirm");
        expect(within(sheet).getByText("Sync the menu to every channel?")).toBeTruthy();
        expect(sheet.textContent).toContain("Channels: Keeta (2 stores).");
        fireEvent.click(screen.getByTestId("menu-sync-confirm-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-sync-confirm")).toBeNull());
        expect(mockDryRun).not.toHaveBeenCalled();
        expect(mockPush).not.toHaveBeenCalled();
    });

    it("checks and pushes every store, one after another, then shows each store's answer and reads the stores again", async () => {
        mockDryRun.mockImplementation(async target => makeSyncReport({ shopId: shopOf(target) ?? undefined }));
        mockPush.mockImplementation(async shopId => makeSyncReport({ outcome: "SUBMITTED", shopId, taskId: shopId * 10, payload: null }));
        renderScreen();
        await screen.findByText("Keeta: Changes to send");

        fireEvent.click(screen.getByTestId("menu-sync-channels"));
        fireEvent.click(await screen.findByTestId("menu-sync-confirm-confirm"));

        expect((await screen.findByTestId("menu-aggregators-push-result-202")).textContent).toContain("Keeta task 2020.");
        expect(screen.getByTestId("menu-aggregators-push-result-101").textContent).toContain("Keeta task 1010.");
        expect(mockDryRun.mock.calls.map(([target]) => shopOf(target))).toEqual([101, 202]);
        expect(mockPush.mock.calls.map(([shopId]) => shopId)).toEqual([101, 202]);
        expect(screen.getByTestId("menu-sync-result-101").textContent).toContain("Keeta · IC Pizza Al Hidd");
        await waitFor(() => expect(screen.queryByTestId("menu-sync-confirm")).toBeNull());
        await waitFor(() => expect(mockFetchAggregators).toHaveBeenCalledTimes(3));
    });

    it("pushes nothing to a store whose check fails, still syncs the others, and lists the problems", async () => {
        mockDryRun.mockImplementation(async target =>
            shopOf(target) === 101
                ? makeSyncReport({ shopId: 101, valid: false, errors: [makeIssue({ code: "MISSING_PRICE", itemName: "Margherita" })] })
                : makeSyncReport({ shopId: shopOf(target) ?? undefined })
        );
        mockPush.mockImplementation(async shopId => makeSyncReport({ outcome: "SUBMITTED", shopId, taskId: 7, payload: null }));
        renderScreen();
        await screen.findByText("Keeta: Changes to send");

        fireEvent.click(screen.getByTestId("menu-sync-channels"));
        fireEvent.click(await screen.findByTestId("menu-sync-confirm-confirm"));

        expect(await screen.findByTestId("menu-aggregators-problems-101")).toBeTruthy();
        expect(await screen.findByTestId("menu-aggregators-push-result-202")).toBeTruthy();
        expect(mockPush.mock.calls.map(([shopId]) => shopId)).toEqual([202]);
    });

    it("keeps the confirm open with the reason when a request fails outright, and tries no later store", async () => {
        mockDryRun.mockRejectedValue(new MenuAdminApiError(503, null, "Request failed (HTTP 503)"));
        renderScreen();
        await screen.findByText("Keeta: Changes to send");

        fireEvent.click(screen.getByTestId("menu-sync-channels"));
        fireEvent.click(await screen.findByTestId("menu-sync-confirm-confirm"));

        expect((await screen.findByTestId("menu-sync-confirm-error")).textContent).toContain("Request failed (HTTP 503)");
        expect(mockDryRun).toHaveBeenCalledTimes(1);
        expect(mockPush).not.toHaveBeenCalled();
        expect(screen.getByTestId("menu-sync-confirm")).toBeTruthy();
    });
});

describe("MenuEditorScreen: a manager, with modifier groups on", () => {
    function callsTo(module: object): number {
        return Object.values(module).reduce<number>(
            (total, member) => (jest.isMockFunction(member) ? total + member.mock.calls.length : total),
            0
        );
    }

    function renderManager(): void {
        render(
            <ManagementBranchScopeProvider branches={[BRANCH]} homeBranch={BRANCH}>
                <MenuEditorScreen open onClose={() => undefined} role={StaffRoles.MANAGER} />
            </ManagementBranchScopeProvider>
        );
    }

    beforeEach(() => {
        window.localStorage.setItem("menuAdmin.section.modifiers", "expanded");
        jest.mocked(useModifierGroupsFeature).mockReturnValue({ loading: false, enabled: true });
        jest.mocked(fetchModifierGroups).mockResolvedValue([...CONVERTED_GROUPS]);
        jest.mocked(fetchRecipeItems).mockResolvedValue([]);
    });

    it.each([true, false])("adds Modifiers to Recipes and Prep products, with no Sync button or channel strip (phone: %s)", async phone => {
        setPhone(phone);
        renderManager();

        await screen.findByTestId("menu-modifier-groups");
        expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual(["Recipes", "Prep products", "Modifiers"]);
        expect(screen.queryByTestId("menu-sync-channels")).toBeNull();
        expect(screen.queryByTestId("menu-channel-chip-keeta")).toBeNull();
        expect(screen.queryByTestId("menu-modifiers-tabs")).toBeNull();
        expect(screen.queryByTestId("menu-section-categories")).toBeNull();
        expect(screen.queryByTestId("menu-section-items")).toBeNull();
        expect(screen.queryByTestId("menu-section-ingredients")).toBeNull();
    });

    it("makes no call to the menuAdmin, keeta or management modules, and reads the groups once", async () => {
        renderManager();

        await screen.findByTestId(`modifier-group-row-${CONVERTED_GROUPS[0].id}`);

        expect(menuAdminCalls()).toBe(0);
        expect(callsTo(keetaApi)).toBe(0);
        expect(callsTo(managementApi)).toBe(0);
        expect(jest.mocked(fetchModifierGroups)).toHaveBeenCalledTimes(1);
        expect(jest.mocked(fetchModifierGroups)).toHaveBeenCalledWith(false);
    });

    it("opens the group sheet from a row", async () => {
        jest.mocked(fetchModifierGroup).mockResolvedValue(makeModifierGroup({ id: CONVERTED_GROUPS[0].id }));
        jest.mocked(fetchModifierTargets).mockResolvedValue(makeModifierTargets());
        renderManager();

        fireEvent.click(await screen.findByTestId(`modifier-group-open-${CONVERTED_GROUPS[0].id}`));

        expect(await screen.findByTestId("menu-modifier-group-sheet")).toBeTruthy();
    });

    it("opens the option sheet from an option row inside the group sheet", async () => {
        const group = CONVERTED_GROUPS[0];
        jest.mocked(fetchModifierGroup).mockResolvedValue(makeModifierGroup({ ...group, options: [makeModifierOption({ id: 901, groupId: group.id })] }));
        jest.mocked(fetchModifierTargets).mockResolvedValue(makeModifierTargets());
        renderManager();

        fireEvent.click(await screen.findByTestId(`modifier-group-open-${group.id}`));
        fireEvent.click(await screen.findByTestId("modifier-group-option-open-901"));

        expect(await screen.findByTestId("menu-modifier-option-sheet")).toBeTruthy();
    });

    it("opens the Items picker, and picking an item opens the item sheet, with still no owner call", async () => {
        jest.mocked(fetchModifierTargets).mockResolvedValue(makeModifierTargets());
        jest.mocked(fetchItemModifiers).mockResolvedValue(makeItemModifiers());
        renderManager();

        fireEvent.click(await screen.findByTestId("menu-modifier-groups-items"));
        expect(await screen.findByTestId("menu-modifier-items-picker")).toBeTruthy();
        fireEvent.click(await screen.findByTestId("menu-modifier-items-row-10"));

        expect(await screen.findByTestId("menu-item-modifier-groups-sheet")).toBeTruthy();
        expect(menuAdminCalls()).toBe(0);
        expect(callsTo(keetaApi)).toBe(0);
        expect(callsTo(managementApi)).toBe(0);
    });
});
