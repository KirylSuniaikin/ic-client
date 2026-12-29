import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";
import { useModifierGroupsFeature } from "../../../_shared/hooks/useModifierGroupsFeature";

import { ItemsSection } from "./ItemsSection";
import { smallInputPaddingTop } from "../menuFieldSx.testutil";
import { useMenuCategories } from "../../hooks/useMenuCategories";
import { useMenuItems } from "../../hooks/useMenuItems";
import { IngredientStoreProvider, useIngredientStore } from "../../context/IngredientStoreContext";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import {
    archiveMenuItem,
    createIngredient,
    createMenuItem,
    fetchIngredients,
    fetchMenuCategories,
    fetchMenuItem,
    fetchMenuItems,
    reorderMenuItems,
    restoreMenuItem,
    updateMenuItem,
} from "../../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../../types";
import type { MenuItemGroupSummaryTO } from "../../types";
import type { IBranch } from "../../../inventory/types";
import { OWN_MENU_PHOTO_PATH } from "../../../../../shared/utils/imageMap";
import {
    BUILT_IN_CATEGORIES,
    makeCategory,
    makeCostSummary,
    makeGroup,
    makeGroupSummary,
    makeIngredient,
    makeSize,
    makeSizeDetail,
} from "../../menuEditorFixtures.testutil";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";
import { fetchKeetaItemAvailableTime, fetchKeetaGroups, fetchKeetaProduct } from "../../../../../shared/api/keeta";
import { makeItemAvailableTime, makeProduct } from "../../../keeta/keetaCatalogFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/keeta");
jest.mock("../../../_shared/hooks/useModifierGroupsFeature");

beforeEach(() => {
    jest.mocked(useModifierGroupsFeature).mockReturnValue({ loading: false, enabled: false });
});

installPointerEvents();

const mockFetchMenuItems = jest.mocked(fetchMenuItems);
const mockFetchMenuItem = jest.mocked(fetchMenuItem);
const mockReorderMenuItems = jest.mocked(reorderMenuItems);
const mockCreateMenuItem = jest.mocked(createMenuItem);
const mockUpdateMenuItem = jest.mocked(updateMenuItem);
const mockArchiveMenuItem = jest.mocked(archiveMenuItem);
const mockRestoreMenuItem = jest.mocked(restoreMenuItem);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockCreateIngredient = jest.mocked(createIngredient);
const mockFetchMenuCategories = jest.mocked(fetchMenuCategories);

/** GET /categories: the 8 built-ins in their order at deploy (Ramadan … Beverages), then the custom "Wraps" (id 9). */
const CATEGORIES = [...BUILT_IN_CATEGORIES, makeCategory()];

const OWN_PHOTO = `https://api.example.com${OWN_MENU_PHOTO_PATH}12.jpg`;
const LEGACY_LINK = "https://i.postimg.cc/abc123/old-photo.jpg";

function branch(id: string, name: string): IBranch {
    return { id, externalId: id, branchNo: 1, branchName: name, locale: "en", latitude: null, longitude: null };
}
const BRANCHES = [branch("branch-a", "Al Hidd"), branch("branch-b", "Riffa"), branch("branch-c", "Muharraq")];

/** A one-size group priced 1.2 (Keeta 1.3) whose cost is complete at 25.0%. */
function oneSize(groupId: number, category: string, position: number, name: string, overrides: Partial<MenuItemGroupSummaryTO> = {}): MenuItemGroupSummaryTO {
    return makeGroupSummary({
        groupId,
        category,
        position,
        name,
        nameAr: null,
        bestSeller: false,
        photo: null,
        sizes: [makeSize({ menuItemId: groupId * 10, size: null, price: 1.2, keetaPrice: 1.3, cost: makeCostSummary({ foodCostPercent: 25, complete: true }) })],
        visibleBranchIds: ["branch-a"],
        ...overrides,
    });
}

// Margherita is in the bundled photo map, so with no photo of its own its thumbnail comes from the map.
const MARGHERITA = makeGroupSummary({ groupId: 10, category: "Pizzas", name: "Margherita", nameAr: "مارغريتا", photo: null, bestSeller: true, position: 1, visibleBranchIds: ["branch-a", "branch-b"] });
const PEPPERONI = makeGroupSummary({ groupId: 11, category: "Pizzas", name: "Pepperoni", nameAr: null, photo: OWN_PHOTO, bestSeller: false, position: 2, visibleBranchIds: ["branch-a", "branch-b", "branch-c"] });
const HAWAIIAN = makeGroupSummary({ groupId: 12, category: "Pizzas", name: "Hawaiian", nameAr: null, photo: LEGACY_LINK, bestSeller: false, position: 3, visibleBranchIds: [] });
const BRICK = oneSize(15, "Brick Pizzas", 1, "Pepperoni Detroit Brick");
const COMBO = oneSize(16, "Combo Deals", 1, "Pizza Combo", { nameLocked: true, archivable: false });
const FRIES = oneSize(30, "Sides", 1, "Fries");
const WINGS = oneSize(31, "Sides", 2, "Wings", {
    nameAr: "أجنحة",
    visibleBranchIds: [],
    sizes: [makeSize({ menuItemId: 310, size: null, price: 2, keetaPrice: null, cost: null })],
});
const OLD_FRIES = oneSize(32, "Sides", 3, "Old Fries", { archived: true });
const COLA = oneSize(20, "Beverages", 1, "Cola");
const GELATO = oneSize(40, "Desserts", 1, "Gelato");
const WRAP = oneSize(50, "Wraps", 1, "Chicken Wrap");
const LIVE = [MARGHERITA, PEPPERONI, HAWAIIAN, BRICK, COMBO, FRIES, WINGS, COLA, GELATO, WRAP];

// Wired as the Menu screen wires it: the items follow the categories' order.
function Harness(): React.JSX.Element {
    const categories = useMenuCategories();
    const order = React.useMemo(() => categories.categories.map(category => category.category), [categories.categories]);
    const items = useMenuItems(order);
    return <ItemsSection items={items} categories={categories} />;
}

function IngredientWriter(): React.JSX.Element {
    const store = useIngredientStore();
    return (
        <button
            type="button"
            data-testid="write-ingredient"
            onClick={() => {
                void store.create({
                    name: "Garlic",
                    unit: "GRAMS",
                    label: null,
                    labelAr: null,
                    defaultDeletable: false,
                    defaultShowToCustomer: true,
                    productId: null,
                    manualCost: null,
                });
            }}
        >
            write
        </button>
    );
}

function renderSection(branches: IBranch[] = BRANCHES) {
    render(
        <ManagementBranchScopeProvider branches={branches} homeBranch={branches[0] ?? null}>
            <IngredientStoreProvider>
                <Harness />
                <IngredientWriter />
            </IngredientStoreProvider>
        </ManagementBranchScopeProvider>
    );
}

async function renderLoaded(branches: IBranch[] = BRANCHES): Promise<ReturnType<typeof renderSection>> {
    const view = renderSection(branches);
    await screen.findByTestId("menu-item-row-10");
    return view;
}

function rowIds(): string[] {
    return screen.queryAllByTestId(/^menu-item-row-/).map(row => (row.getAttribute("data-testid") ?? "").replace("menu-item-row-", ""));
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function choose(chip: string): void {
    fireEvent.click(screen.getByTestId(`menu-items-chip-${chip}`));
}

function search(text: string): void {
    fireEvent.change(screen.getByTestId("menu-items-search"), { target: { value: text } });
}

function archivedSwitch(): HTMLInputElement {
    const element = screen.getByRole("switch", { name: "Show archived" });
    if (!(element instanceof HTMLInputElement)) throw new Error("The archived switch is not an input");
    return element;
}

function inputOf(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

/** The editor leaves the DOM once its exit transition has run. */
async function editorClosed(): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId("menu-item-editor")).toBeNull());
}

function handleOf(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`menu-item-${id}-handle`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`The handle of item ${id} is not a button`);
    return element;
}

// The rows as they stand on screen: 50 px tall, with the list's 8 px gap between them.
const ROW_PITCH = 58;
const BOXES = {
    "menu-item-row-10": { top: 0, height: 50 },
    "menu-item-row-11": { top: ROW_PITCH, height: 50 },
    "menu-item-row-12": { top: 2 * ROW_PITCH, height: 50 },
};
// Where a press lands; only how far the pointer travels from there decides the drop.
const PRESS_Y = 25;

function dragItem(id: number, distance: number): void {
    dragBy(handleOf(id), PRESS_Y, PRESS_Y + distance);
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (failure: unknown) => void } {
    let resolve: (value: T) => void = () => undefined;
    let reject: (failure: unknown) => void = () => undefined;
    const promise = new Promise<T>((settle, fail) => {
        resolve = settle;
        reject = fail;
    });
    return { promise, resolve, reject };
}

beforeEach(() => {
    window.localStorage.clear();
    mockFetchMenuCategories.mockResolvedValue(CATEGORIES);
    mockFetchMenuItems.mockImplementation(async query => (query?.includeArchived === true ? [...LIVE, OLD_FRIES] : LIVE));
    mockFetchMenuItem.mockImplementation(async groupId => makeGroup({ groupId, name: LIVE.find(group => group.groupId === groupId)?.name ?? "Item" }));
    mockFetchIngredients.mockResolvedValue([]);
    mockCreateIngredient.mockResolvedValue(makeIngredient({ id: 99, name: "Garlic" }));
    jest.mocked(fetchKeetaItemAvailableTime).mockResolvedValue(makeItemAvailableTime());
    // The editor reads the item's Keeta products (one per size) and the choice groups for its Channels and Modifiers cards.
    jest.mocked(fetchKeetaProduct).mockImplementation(async id => makeProduct({ id, menuItemId: null, groups: [] }));
    jest.mocked(fetchKeetaGroups).mockResolvedValue([]);
    stubPointerCapture();
    mockBoxes(BOXES);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("ItemsSection: reading", () => {
    it("reads every category in one request, once, when it mounts", async () => {
        await renderLoaded();

        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
        expect(mockFetchMenuItems).toHaveBeenCalledWith({ includeArchived: false });
    });

    it("shows a spinner, not the empty text, while the first read is out", () => {
        mockFetchMenuItems.mockReturnValue(new Promise(() => undefined));
        renderSection();

        expect(screen.getByTestId("menu-items-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-items-empty")).toBeNull();
    });

    // MUI 7.3.4's small-input 1px top padding put the typed text at the top of the pill.
    it("pads the search box's text 8.5px from the top", async () => {
        await renderLoaded();

        expect(smallInputPaddingTop(screen.getByTestId("menu-items-search"))).toBe("8.5px");
    });

    it("says so when there are no items", async () => {
        mockFetchMenuItems.mockResolvedValue([]);
        renderSection();

        expect((await screen.findByTestId("menu-items-empty")).textContent).toBe("No items here.");
        expect(screen.queryByTestId("menu-items-loading")).toBeNull();
    });

    it("shows a failed read with a Retry that reads again", async () => {
        mockFetchMenuItems.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        renderSection();

        const alert = await screen.findByTestId("menu-items-error");
        expect(alert.textContent).toContain("Could not load the items: Request failed (HTTP 500)");
        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

        await screen.findByTestId("menu-item-row-10");
        expect(screen.queryByTestId("menu-items-error")).toBeNull();
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(2);
    });
});

describe("ItemsSection: the category chips", () => {
    it("starts on All, then lists the categories in the owner's order, a custom one after Beverages", async () => {
        await renderLoaded();

        const chips = screen.getAllByTestId(/^menu-items-chip-/);
        expect(chips.map(chip => chip.textContent)).toEqual([
            "All",
            "Ramadan",
            "Baguette Pizzas",
            "Brick Pizzas",
            "Combo Deals",
            "Pizzas",
            "Sides",
            "Sauces",
            "Beverages",
            "Wraps",
        ]);
        expect(chips.map(chip => chip.getAttribute("data-testid"))).toEqual([
            "menu-items-chip-all",
            "menu-items-chip-ramadan",
            "menu-items-chip-baguettePizzas",
            "menu-items-chip-brickPizzas",
            "menu-items-chip-comboDeals",
            "menu-items-chip-pizzas",
            "menu-items-chip-sides",
            "menu-items-chip-sauces",
            "menu-items-chip-beverages",
            "menu-items-chip-custom-9",
        ]);
        expect(screen.getByTestId("menu-items-chip-all").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("menu-items-chip-pizzas").getAttribute("aria-pressed")).toBe("false");
    });

    it("follows the owner's order when it changes", async () => {
        mockFetchMenuCategories.mockResolvedValue([makeCategory({ position: 5 }), ...BUILT_IN_CATEGORIES]);
        await renderLoaded();

        expect(screen.getAllByTestId(/^menu-items-chip-/).map(chip => chip.textContent).slice(0, 3)).toEqual(["All", "Wraps", "Ramadan"]);
        expect(rowIds()[0]).toBe("50");
    });

    it("lists every item under All, in the owner's category order with an unknown category last", async () => {
        await renderLoaded();

        expect(rowIds()).toEqual(["15", "16", "10", "11", "12", "30", "31", "20", "50", "40"]);
    });

    it("lists only a custom category's items on its chip", async () => {
        await renderLoaded();

        choose("custom-9");

        expect(rowIds()).toEqual(["50"]);
        expect(screen.getByTestId("menu-items-chip-custom-9").getAttribute("aria-pressed")).toBe("true");
    });

    it("reads the categories once, with the items", async () => {
        await renderLoaded();

        expect(mockFetchMenuCategories).toHaveBeenCalledTimes(1);
    });

    it("shows the loader, and no chip or row, until the categories are read", async () => {
        mockFetchMenuCategories.mockReturnValue(new Promise(() => undefined));
        renderSection();

        await waitFor(() => expect(mockFetchMenuItems).toHaveBeenCalledTimes(1));
        expect(screen.getByTestId("menu-items-loading")).toBeTruthy();
        expect(screen.queryAllByTestId(/^menu-items-chip-/)).toHaveLength(0);
        expect(screen.queryAllByTestId(/^menu-item-row-/)).toHaveLength(0);
    });

    it("shows a failed read of the categories, and no row, with a Retry that reads them again", async () => {
        mockFetchMenuCategories.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        renderSection();

        const alert = await screen.findByText("Could not load the categories: Request failed (HTTP 500)");
        expect(screen.queryAllByTestId(/^menu-item-row-/)).toHaveLength(0);
        expect(screen.queryAllByTestId(/^menu-items-chip-/)).toHaveLength(0);
        fireEvent.click(within(screen.getByTestId("menu-items")).getByRole("button", { name: "Retry" }));

        await screen.findByTestId("menu-item-row-10");
        expect(alert.isConnected).toBe(false);
        expect(mockFetchMenuCategories).toHaveBeenCalledTimes(2);
    });

    it("lists only the items of the chosen category, and marks the chip", async () => {
        await renderLoaded();

        choose("sides");

        expect(rowIds()).toEqual(["30", "31"]);
        expect(screen.getByTestId("menu-items-chip-sides").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("menu-items-chip-all").getAttribute("aria-pressed")).toBe("false");
    });

    it("shows the empty text for a category with no items", async () => {
        await renderLoaded();

        choose("ramadan");

        expect(screen.queryAllByTestId(/^menu-item-row-/)).toHaveLength(0);
        expect(textOf("menu-items-empty")).toBe("No items here.");
    });

    it("lists an item of a category the web does not know under All only", async () => {
        await renderLoaded();
        expect(textOf("menu-item-category-40")).toBe("Desserts");

        for (const chip of ["pizzas", "brickPizzas", "baguettePizzas", "comboDeals", "sides", "sauces", "beverages", "ramadan"]) {
            choose(chip);
            expect(screen.queryByTestId("menu-item-row-40")).toBeNull();
        }
    });

    it("names the category on a row under All and nowhere else", async () => {
        await renderLoaded();
        expect(textOf("menu-item-category-30")).toBe("Sides");
        expect(textOf("menu-item-category-15")).toBe("Brick Pizzas");

        choose("sides");

        expect(screen.queryByTestId("menu-item-category-30")).toBeNull();
    });

    it("reads nothing more when a chip is chosen: the chips filter what was read", async () => {
        await renderLoaded();

        choose("pizzas");
        choose("sides");
        choose("all");

        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });
});

describe("ItemsSection: search", () => {
    it("matches the English name, ignoring case and spaces around the text", async () => {
        await renderLoaded();

        search("  PEPP ");

        expect(rowIds()).toEqual(["15", "11"]);
    });

    it("matches the Arabic name", async () => {
        await renderLoaded();

        search("مارغ");

        expect(rowIds()).toEqual(["10"]);
    });

    it("matches an item whose Arabic name is missing by its English name only", async () => {
        await renderLoaded();

        search("gelato");
        expect(rowIds()).toEqual(["40"]);

        search("جيلاتو");
        expect(rowIds()).toEqual([]);
    });

    it("applies together with the chosen category", async () => {
        await renderLoaded();
        choose("pizzas");

        search("pepp");

        expect(rowIds()).toEqual(["11"]);
    });

    it("treats a search of only spaces as no search: nothing is filtered out and the handles stay", async () => {
        await renderLoaded();
        choose("pizzas");

        search("   ");

        expect(rowIds()).toEqual(["10", "11", "12"]);
        expect(screen.getAllByTestId(/^menu-item-\d+-handle$/)).toHaveLength(3);
    });

    it("lists everything again when the search is cleared", async () => {
        await renderLoaded();
        search("wings");
        expect(rowIds()).toEqual(["31"]);

        search("");

        expect(rowIds()).toHaveLength(LIVE.length);
    });

    it("says there is nothing when nothing matches", async () => {
        await renderLoaded();

        search("zzz");

        expect(textOf("menu-items-empty")).toBe("No items here.");
    });
});

describe("ItemsSection: a row", () => {
    it("shows both names, the Arabic one right to left", async () => {
        await renderLoaded();

        const open = screen.getByTestId("menu-item-open-10");
        expect(within(open).getByText("Margherita")).toBeTruthy();
        expect(within(open).getByText("مارغريتا").getAttribute("dir")).toBe("rtl");
        expect(within(screen.getByTestId("menu-item-open-11")).queryByText(/[؀-ۿ]/)).toBeNull();
    });

    it("takes the thumbnail of a name the bundled map knows from the map", async () => {
        await renderLoaded();

        expect(screen.getByTestId("menu-item-thumb-10").getAttribute("src")).toBe("/menuImages/Margherita-Pizza.webp");
    });

    it("lets our uploaded photo win over the map", async () => {
        mockFetchMenuItems.mockResolvedValue([makeGroupSummary({ ...MARGHERITA, photo: OWN_PHOTO })]);
        renderSection();
        await screen.findByTestId("menu-item-row-10");

        expect(screen.getByTestId("menu-item-thumb-10").getAttribute("src")).toBe(OWN_PHOTO);
    });

    it("lets the map win over a legacy link, and shows a legacy link as it is for a name the map does not know", async () => {
        mockFetchMenuItems.mockResolvedValue([
            makeGroupSummary({ ...HAWAIIAN, photo: LEGACY_LINK }),
            makeGroupSummary({ ...HAWAIIAN, groupId: 13, name: "Truffle Pizza", photo: LEGACY_LINK, position: 4 }),
        ]);
        renderSection();
        await screen.findByTestId("menu-item-row-12");

        expect(screen.getByTestId("menu-item-thumb-12").getAttribute("src")).toBe("/menuImages/Hawaiian-Pizza.webp");
        expect(screen.getByTestId("menu-item-thumb-13").getAttribute("src")).toBe(LEGACY_LINK);
    });

    it("shows a placeholder when there is no photo and the map has none", async () => {
        await renderLoaded();

        expect(screen.getByTestId("menu-item-no-thumb-30")).toBeTruthy();
        expect(screen.queryByTestId("menu-item-thumb-30")).toBeNull();
    });

    it("shows a chip per size with our price, the Keeta price and the food cost when it is complete", async () => {
        await renderLoaded();

        expect(textOf("menu-item-size-10-S")).toBe("S 3.500 · Keeta 3.900 · 25.7% food cost");
        expect(textOf("menu-item-size-10-M")).toBe("M 4.500 · Keeta 4.950 · 26.7% food cost");
        expect(textOf("menu-item-size-10-L")).toBe("L 5.500 · Keeta 5.990 · 29.1% food cost");
        expect(textOf("menu-item-size-30-single")).toBe("One size 1.200 · Keeta 1.300 · 25.0% food cost");
    });

    it("lists the sizes S, M, L even when the server gave them in another order", async () => {
        mockFetchMenuItems.mockResolvedValue([{ ...MARGHERITA, sizes: [...MARGHERITA.sizes].reverse() }]);
        renderSection();
        await screen.findByTestId("menu-item-row-10");

        const chips = screen.getAllByTestId(/^menu-item-size-10-/).map(chip => chip.getAttribute("data-testid"));
        expect(chips).toEqual(["menu-item-size-10-S", "menu-item-size-10-M", "menu-item-size-10-L"]);
    });

    it("warns about a size without a Keeta price, and only that size", async () => {
        await renderLoaded();

        expect(textOf("menu-item-no-keeta-31-single")).toBe("No Keeta price");
        expect(textOf("menu-item-size-31-single")).toBe("One size 2.000");
        expect(screen.queryByTestId("menu-item-no-keeta-30-single")).toBeNull();
        expect(screen.queryByTestId("menu-item-no-keeta-10-S")).toBeNull();
    });

    it("leaves the food cost out of a size whose cost is incomplete or unknown", async () => {
        mockFetchMenuItems.mockResolvedValue([
            makeGroupSummary({
                ...MARGHERITA,
                sizes: [
                    makeSize({ menuItemId: 101, size: "S", cost: makeCostSummary({ complete: false, foodCostPercent: 12 }) }),
                    makeSize({ menuItemId: 102, size: "M", cost: null }),
                    makeSize({ menuItemId: 103, size: "L", cost: makeCostSummary({ complete: true, foodCostPercent: 30 }) }),
                ],
            }),
        ]);
        renderSection();
        await screen.findByTestId("menu-item-row-10");

        expect(textOf("menu-item-size-10-S")).not.toContain("food cost");
        expect(textOf("menu-item-size-10-M")).not.toContain("food cost");
        expect(textOf("menu-item-size-10-L")).toContain("30.0% food cost");
    });

    it("marks a size whose food cost is above 30%, and not one at exactly 30%", async () => {
        mockFetchMenuItems.mockResolvedValue([
            makeGroupSummary({
                ...MARGHERITA,
                sizes: [
                    makeSize({ menuItemId: 101, size: "S", cost: makeCostSummary({ complete: true, foodCostPercent: 32.6 }) }),
                    makeSize({ menuItemId: 102, size: "M", cost: makeCostSummary({ complete: true, foodCostPercent: 30 }) }),
                    makeSize({ menuItemId: 103, size: "L", cost: makeCostSummary({ complete: false, foodCostPercent: 45 }) }),
                ],
            }),
        ]);
        renderSection();
        await screen.findByTestId("menu-item-row-10");

        expect(screen.getByTestId("menu-item-size-10-S").getAttribute("data-over-limit")).toBe("true");
        expect(textOf("menu-item-size-10-S")).toContain("32.6% food cost");
        expect(screen.getByTestId("menu-item-size-10-M").getAttribute("data-over-limit")).toBeNull();
        // An incomplete cost shows no food cost at all, so there is nothing to mark.
        expect(screen.getByTestId("menu-item-size-10-L").getAttribute("data-over-limit")).toBeNull();
    });

    it("says Hidden everywhere when no branch has it", async () => {
        await renderLoaded();

        expect(textOf("menu-item-visibility-12")).toBe("Hidden everywhere");
        expect(textOf("menu-item-visibility-31")).toBe("Hidden everywhere");
    });

    it("says On n of m branches, m being the branches the owner can see", async () => {
        await renderLoaded();

        expect(textOf("menu-item-visibility-10")).toBe("On 2 of 3 branches");
        expect(textOf("menu-item-visibility-30")).toBe("On 1 of 3 branches");
    });

    it("says On all branches when every branch has it", async () => {
        await renderLoaded();

        expect(textOf("menu-item-visibility-11")).toBe("On all branches");
    });

    it("counts a branch the owner's scope does not list, so it never reads more than all", async () => {
        await renderLoaded([BRANCHES[0]]);

        expect(textOf("menu-item-visibility-10")).toBe("On all branches");
    });

    it("flags a best seller and leaves the others unflagged", async () => {
        await renderLoaded();

        expect(textOf("menu-item-bestseller-10")).toBe("Best seller");
        expect(screen.queryByTestId("menu-item-bestseller-11")).toBeNull();
    });

    it("flags an item that is not on Keeta and leaves the others unflagged", async () => {
        mockFetchMenuItems.mockResolvedValue([makeGroupSummary({ ...MARGHERITA, onKeeta: false }), PEPPERONI]);
        await renderLoaded();

        expect(textOf("menu-item-not-on-keeta-10")).toBe("Not on Keeta");
        expect(screen.queryByTestId("menu-item-not-on-keeta-11")).toBeNull();
    });

    it("flags an item whose cost is incomplete or unknown for any size, and no other", async () => {
        mockFetchMenuItems.mockResolvedValue([
            makeGroupSummary({ ...MARGHERITA, sizes: [makeSize({ menuItemId: 101, size: "S" }), makeSize({ menuItemId: 102, size: "M", cost: makeCostSummary({ complete: false }) })] }),
            makeGroupSummary({ ...PEPPERONI, sizes: [makeSize({ menuItemId: 111, size: "S", cost: null })] }),
            makeGroupSummary({ ...HAWAIIAN, sizes: [makeSize({ menuItemId: 121, size: "S" }), makeSize({ menuItemId: 122, size: "M" })] }),
        ]);
        renderSection();
        await screen.findByTestId("menu-item-row-10");

        expect(textOf("menu-item-cost-incomplete-10")).toBe("Cost incomplete");
        expect(textOf("menu-item-cost-incomplete-11")).toBe("Cost incomplete");
        expect(screen.queryByTestId("menu-item-cost-incomplete-12")).toBeNull();
    });

    it("carries no Archived chip on a live row", async () => {
        await renderLoaded();

        expect(screen.queryByTestId("menu-item-archived-10")).toBeNull();
    });
});

describe("ItemsSection: archived items", () => {
    it("hides them until the switch is on, then reads again with includeArchived and shows the chip", async () => {
        await renderLoaded();
        expect(archivedSwitch().checked).toBe(false);
        expect(screen.queryByTestId("menu-item-row-32")).toBeNull();

        fireEvent.click(archivedSwitch());

        await screen.findByTestId("menu-item-row-32");
        expect(mockFetchMenuItems).toHaveBeenLastCalledWith({ includeArchived: true });
        expect(textOf("menu-item-archived-32")).toBe("Archived");
        expect(rowIds()).toContain("32");
    });

    it("reads without them again when the switch is turned off", async () => {
        await renderLoaded();
        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-item-row-32");

        fireEvent.click(archivedSwitch());

        await waitFor(() => expect(screen.queryByTestId("menu-item-row-32")).toBeNull());
        expect(mockFetchMenuItems).toHaveBeenLastCalledWith({ includeArchived: false });
    });

    it("keeps the rows on screen while the archived ones are read", async () => {
        await renderLoaded();
        mockFetchMenuItems.mockReturnValue(new Promise(() => undefined));

        fireEvent.click(archivedSwitch());

        expect(screen.getByTestId("menu-item-row-10")).toBeTruthy();
    });
});

describe("ItemsSection: the toolbar", () => {
    it("words the add button Add item and names the search field Search items", async () => {
        await renderLoaded();

        expect(textOf("menu-items-add")).toBe("Add item");
        expect(screen.getByRole("textbox", { name: "Search items" })).toBe(inputOf("menu-items-search"));
        expect(inputOf("menu-items-search").getAttribute("placeholder")).toBe("Search items");
    });

    it("names the archived switch Show archived and starts it off", async () => {
        await renderLoaded();

        expect(archivedSwitch().checked).toBe(false);
        expect(screen.getByText("Show archived")).toBeTruthy();
    });
});

describe("ItemsSection: adding an item", () => {
    it("is enabled under All and on a category that can be created", async () => {
        await renderLoaded();
        expect(screen.getByTestId("menu-items-add").hasAttribute("disabled")).toBe(false);

        choose("sides");

        expect(screen.getByTestId("menu-items-add").hasAttribute("disabled")).toBe(false);
    });

    it("is disabled on Combo Deals, which cannot be created", async () => {
        await renderLoaded();

        choose("comboDeals");

        expect(screen.getByTestId("menu-items-add").hasAttribute("disabled")).toBe(true);
    });

    it("opens the editor on a new item in the chosen category", async () => {
        await renderLoaded();
        choose("sides");

        fireEvent.click(screen.getByTestId("menu-items-add"));

        expect(await screen.findByTestId("menu-item-editor")).toBeTruthy();
        expect(screen.getByTestId("menu-item-price-single")).toBeTruthy();
        expect(screen.queryByTestId("menu-item-price-S")).toBeNull();
        expect(mockFetchMenuItem).not.toHaveBeenCalled();
    });

    it("opens the editor in Pizzas when All is chosen, though Pizzas is not first in the owner's order", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-items-add"));

        await screen.findByTestId("menu-item-editor");
        expect(within(screen.getByTestId("menu-item-category")).getByRole("combobox").textContent).toBe("Pizzas");
        expect(screen.getByTestId("menu-item-price-S")).toBeTruthy();
        expect(screen.getByTestId("menu-item-price-L")).toBeTruthy();
    });

    it("opens the editor in the first creatable category of the owner's order when Pizzas is gone", async () => {
        mockFetchMenuCategories.mockResolvedValue([...BUILT_IN_CATEGORIES.filter(category => category.category !== "Pizzas"), makeCategory()]);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-items-add"));

        await screen.findByTestId("menu-item-editor");
        expect(within(screen.getByTestId("menu-item-category")).getByRole("combobox").textContent).toBe("Ramadan");
    });

    it("opens the editor on a new item in a custom category, with its sizes", async () => {
        await renderLoaded();
        choose("custom-9");
        expect(screen.getByTestId("menu-items-add").hasAttribute("disabled")).toBe(false);

        fireEvent.click(screen.getByTestId("menu-items-add"));

        await screen.findByTestId("menu-item-editor");
        expect(within(screen.getByTestId("menu-item-category")).getByRole("combobox").textContent).toBe("Wraps");
        for (const key of ["S", "M", "L"]) {
            expect(screen.getByTestId(`menu-item-price-${key}`)).toBeTruthy();
        }
    });

    it("creates an item in a custom category end to end: the request carries its exact name, and the row joins its chip", async () => {
        mockCreateMenuItem.mockResolvedValue(
            makeGroup({
                groupId: 78,
                category: "Wraps",
                name: "Falafel Wrap",
                nameAr: null,
                position: 2,
                bestSeller: false,
                visibleBranchIds: [],
                sizes: [
                    makeSizeDetail({ menuItemId: 781, size: "S", price: 2, keetaPrice: 2.2, recipe: [] }),
                    makeSizeDetail({ menuItemId: 782, size: "M", price: 2.5, keetaPrice: 2.75, recipe: [] }),
                    makeSizeDetail({ menuItemId: 783, size: "L", price: 3, keetaPrice: 3.3, recipe: [] }),
                ],
            })
        );
        await renderLoaded();
        choose("custom-9");
        fireEvent.click(screen.getByTestId("menu-items-add"));
        fireEvent.change(await screen.findByTestId("menu-item-name"), { target: { value: "Falafel Wrap" } });
        for (const [key, price, keeta] of [["S", "2", "2.2"], ["M", "2.5", "2.75"], ["L", "3", "3.3"]]) {
            fireEvent.change(screen.getByTestId(`menu-item-price-${key}`), { target: { value: price } });
            fireEvent.change(screen.getByTestId(`menu-item-keeta-${key}`), { target: { value: keeta } });
        }

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        await screen.findByTestId("menu-item-row-78");
        expect(mockCreateMenuItem.mock.calls[0][0]).toMatchObject({ category: "Wraps", name: "Falafel Wrap" });
        expect(mockCreateMenuItem.mock.calls[0][0].sizes.map(row => row.size)).toEqual(["S", "M", "L"]);
        expect(rowIds()).toEqual(["50", "78"]);
        await editorClosed();
    });

    it("reads the categories again after a create, so their item counts stay true", async () => {
        mockCreateMenuItem.mockResolvedValue(
            makeGroup({ groupId: 77, category: "Sides", name: "Onion Rings", position: 5, sizes: [makeSizeDetail({ menuItemId: 771, size: null, recipe: [] })] })
        );
        await renderLoaded();
        choose("sides");
        fireEvent.click(screen.getByTestId("menu-items-add"));
        fireEvent.change(await screen.findByTestId("menu-item-name"), { target: { value: "Onion Rings" } });
        fireEvent.change(screen.getByTestId("menu-item-price-single"), { target: { value: "1.5" } });
        fireEvent.change(screen.getByTestId("menu-item-keeta-single"), { target: { value: "1.6" } });

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        await screen.findByTestId("menu-item-row-77");
        await waitFor(() => expect(mockFetchMenuCategories).toHaveBeenCalledTimes(2));
        await editorClosed();
    });

    it("does not read the categories again after a plain save, which changes no count", async () => {
        mockUpdateMenuItem.mockImplementation(async (groupId, request) => makeGroup({ groupId, name: request.name, category: "Pizzas", position: 2 }));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-item-open-11"));
        fireEvent.change(await screen.findByTestId("menu-item-name"), { target: { value: "Pepperoni Deluxe" } });

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        await editorClosed();
        expect(mockUpdateMenuItem).toHaveBeenCalledTimes(1);
        expect(mockFetchMenuCategories).toHaveBeenCalledTimes(1);
    });
});

describe("ItemsSection: opening an item", () => {
    it("reads the item and opens the editor on it", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-item-open-11"));

        await waitFor(() => expect(mockFetchMenuItem).toHaveBeenCalledWith(11));
        expect(await screen.findByTestId("menu-item-name")).toBeTruthy();
    });

    it("opens an item of a category the web does not know on the stored item, which keeps its own category", async () => {
        mockFetchMenuItem.mockResolvedValue(
            makeGroup({
                groupId: 40,
                category: "Desserts",
                name: "Gelato",
                sizes: [makeSizeDetail({ menuItemId: 401, size: null, price: 1.2, keetaPrice: 1.3, recipe: [] })],
            })
        );
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-item-open-40"));

        await waitFor(() => expect(inputOf("menu-item-name").value).toBe("Gelato"));
        expect(mockFetchMenuItem).toHaveBeenCalledWith(40);
        expect(textOf("menu-item-category-fixed")).toBe("Category: Desserts");
        expect(screen.getByTestId("menu-item-price-single")).toBeTruthy();
    });

    it("puts a saved item's new fields in its row", async () => {
        mockUpdateMenuItem.mockImplementation(async (groupId, request) => makeGroup({ groupId, name: request.name, category: "Pizzas", position: 2, bestSeller: true }));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-item-open-11"));
        const name = await screen.findByTestId("menu-item-name");

        fireEvent.change(name, { target: { value: "Pepperoni Deluxe" } });
        fireEvent.click(screen.getByTestId("menu-item-submit"));

        await waitFor(() => expect(within(screen.getByTestId("menu-item-open-11")).getByText("Pepperoni Deluxe")).toBeTruthy());
        expect(mockUpdateMenuItem).toHaveBeenCalledTimes(1);
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("appends a created item to the list and closes the editor", async () => {
        const created = makeGroup({
            groupId: 77,
            category: "Sides",
            name: "Onion Rings",
            nameAr: null,
            position: 5,
            bestSeller: false,
            visibleBranchIds: [],
            sizes: [makeSizeDetail({ menuItemId: 771, size: null, price: 1.5, keetaPrice: 1.6, recipe: [] })],
        });
        mockCreateMenuItem.mockResolvedValue(created);
        await renderLoaded();
        choose("sides");
        fireEvent.click(screen.getByTestId("menu-items-add"));
        fireEvent.change(await screen.findByTestId("menu-item-name"), { target: { value: "Onion Rings" } });
        fireEvent.change(screen.getByTestId("menu-item-price-single"), { target: { value: "1.5" } });
        fireEvent.change(screen.getByTestId("menu-item-keeta-single"), { target: { value: "1.6" } });

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        await screen.findByTestId("menu-item-row-77");
        expect(rowIds()).toEqual(["30", "31", "77"]);
        await editorClosed();
        expect(mockFetchMenuItem).not.toHaveBeenCalled();
    });
});

describe("ItemsSection: the editor's life", () => {
    const ONION_RINGS = makeGroup({
        groupId: 77,
        category: "Sides",
        name: "Onion Rings",
        nameAr: null,
        position: 5,
        bestSeller: false,
        visibleBranchIds: [],
        sizes: [makeSizeDetail({ menuItemId: 771, size: null, price: 1.5, keetaPrice: 1.6, recipe: [] })],
    });

    function archivedFries(archived: boolean) {
        return makeGroup({
            groupId: 32,
            category: "Sides",
            name: "Old Fries",
            nameAr: null,
            position: 3,
            archived,
            visibleBranchIds: [],
            sizes: [makeSizeDetail({ menuItemId: 320, size: null, price: 1.2, keetaPrice: 1.3, recipe: [] })],
        });
    }

    it("closes from Cancel on a form nobody touched, and leaves the list as it was", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-item-open-11"));
        await screen.findByTestId("menu-item-name");

        fireEvent.click(screen.getByTestId("menu-item-cancel"));

        await editorClosed();
        expect(rowIds()).toEqual(["15", "16", "10", "11", "12", "30", "31", "20", "50", "40"]);
        expect(mockUpdateMenuItem).not.toHaveBeenCalled();
    });

    it("keeps showing the item it was opened on while the editor fades out, not a blank new item", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-item-open-11"));
        await waitFor(() => expect(inputOf("menu-item-name").value).toBe("Pepperoni"));

        fireEvent.click(screen.getByTestId("menu-item-cancel"));

        // Asked for before the exit transition ends: this is what the owner sees while the editor slides away.
        expect(screen.getByTestId("menu-item-editor")).toBeTruthy();
        expect(inputOf("menu-item-name").value).toBe("Pepperoni");
        expect(screen.getByRole("heading", { level: 6, hidden: true }).textContent).toBe("Pepperoni");
        await editorClosed();
    });

    it("still calls an item being read Edit item, not New item, while the editor fades out after an early Cancel", async () => {
        mockFetchMenuItem.mockReturnValue(new Promise(() => undefined));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-item-open-11"));
        await screen.findByTestId("menu-item-loading");

        fireEvent.click(screen.getByTestId("menu-item-cancel"));

        // Asked for before the exit transition ends: a blank new item's title here would be the editor flashing the wrong thing.
        expect(screen.getByRole("heading", { level: 6, hidden: true }).textContent).toBe("Edit item");
        await editorClosed();
    });

    it("starts every opening from a fresh form: another item shows its own fields and Add shows a blank one", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-item-open-11"));
        fireEvent.change(await screen.findByTestId("menu-item-name"), { target: { value: "Pepperoni X" } });
        fireEvent.click(screen.getByTestId("menu-item-cancel"));
        fireEvent.click(await screen.findByTestId("menu-item-discard-sheet-confirm"));
        await editorClosed();

        fireEvent.click(screen.getByTestId("menu-item-open-10"));

        await waitFor(() => expect(inputOf("menu-item-name").value).toBe("Margherita"));
        fireEvent.click(screen.getByTestId("menu-item-cancel"));
        await editorClosed();
        fireEvent.click(screen.getByTestId("menu-items-add"));
        await waitFor(() => expect(inputOf("menu-item-name").value).toBe(""));
        expect(screen.getByRole("heading", { level: 6 }).textContent).toBe("New item");
    });

    it("starts a blank item, not an edit of the one just created, when Add is pressed after a create", async () => {
        mockCreateMenuItem.mockResolvedValue(ONION_RINGS);
        await renderLoaded();
        choose("sides");
        fireEvent.click(screen.getByTestId("menu-items-add"));
        fireEvent.change(await screen.findByTestId("menu-item-name"), { target: { value: "Onion Rings" } });
        fireEvent.change(screen.getByTestId("menu-item-price-single"), { target: { value: "1.5" } });
        fireEvent.change(screen.getByTestId("menu-item-keeta-single"), { target: { value: "1.6" } });
        fireEvent.click(screen.getByTestId("menu-item-submit"));
        await screen.findByTestId("menu-item-row-77");
        await editorClosed();

        fireEvent.click(screen.getByTestId("menu-items-add"));

        await waitFor(() => expect(inputOf("menu-item-name").value).toBe(""));
        expect(screen.getByRole("heading", { level: 6 }).textContent).toBe("New item");
        expect(textOf("menu-item-submit")).toBe("Create");
        expect(screen.getByTestId("menu-item-price-single")).toBeTruthy();
        expect(mockFetchMenuItem).not.toHaveBeenCalled();
        expect(mockCreateMenuItem).toHaveBeenCalledTimes(1);
    });

    it("takes an archived item out of the list and closes the editor", async () => {
        mockArchiveMenuItem.mockImplementation(async groupId => makeGroup({ groupId, name: "Pepperoni", position: 2, archived: true, visibleBranchIds: [] }));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-item-open-11"));
        await screen.findByTestId("menu-item-name");
        fireEvent.click(screen.getByTestId("menu-item-archive"));

        fireEvent.click(await screen.findByTestId("menu-item-archive-sheet-confirm"));

        await editorClosed();
        expect(mockArchiveMenuItem).toHaveBeenCalledWith(11);
        expect(rowIds()).toEqual(["15", "16", "10", "12", "30", "31", "20", "50", "40"]);
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("keeps an archived item in the list, flagged, when archived items are shown", async () => {
        mockArchiveMenuItem.mockImplementation(async groupId => makeGroup({ groupId, name: "Pepperoni", position: 2, archived: true, visibleBranchIds: [] }));
        await renderLoaded();
        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-item-row-32");
        fireEvent.click(screen.getByTestId("menu-item-open-11"));
        await screen.findByTestId("menu-item-name");
        fireEvent.click(screen.getByTestId("menu-item-archive"));

        fireEvent.click(await screen.findByTestId("menu-item-archive-sheet-confirm"));

        await editorClosed();
        expect(textOf("menu-item-archived-11")).toBe("Archived");
    });

    it("restores an archived item in place: the Archived chip goes and the editor closes", async () => {
        mockFetchMenuItem.mockResolvedValue(archivedFries(true));
        mockRestoreMenuItem.mockResolvedValue(archivedFries(false));
        await renderLoaded();
        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-item-row-32");
        expect(textOf("menu-item-archived-32")).toBe("Archived");
        fireEvent.click(screen.getByTestId("menu-item-open-32"));
        fireEvent.click(await screen.findByTestId("menu-item-restore"));

        fireEvent.click(await screen.findByTestId("menu-item-restore-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("menu-item-archived-32")).toBeNull());
        expect(mockRestoreMenuItem).toHaveBeenCalledWith(32);
        await editorClosed();
        expect(screen.getByTestId("menu-item-row-32")).toBeTruthy();
    });

    it("leaves the list alone when an edit is refused", async () => {
        mockUpdateMenuItem.mockRejectedValue(new MenuAdminApiError(409, "ARCHIVED", "This item was archived elsewhere"));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-item-open-11"));
        fireEvent.change(await screen.findByTestId("menu-item-description"), { target: { value: "Spicy" } });

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        expect((await screen.findByTestId("menu-item-error")).textContent).toBe("This item was archived elsewhere");
        expect(rowIds()).toHaveLength(LIVE.length);
    });
});

describe("ItemsSection: reordering", () => {
    function holdReorder() {
        const held = deferred<MenuItemGroupSummaryTO[]>();
        mockReorderMenuItems.mockReturnValue(held.promise);
        return held;
    }

    async function answer(held: { promise: Promise<MenuItemGroupSummaryTO[]>; resolve: (rows: MenuItemGroupSummaryTO[]) => void }, rows: MenuItemGroupSummaryTO[]): Promise<void> {
        await act(async () => {
            held.resolve(rows);
            await held.promise;
        });
    }

    function openOrder(): string[] {
        return screen.getAllByTestId(/^menu-item-open-/).map(row => row.textContent ?? "");
    }

    it("shows a handle per row once a category is chosen, and none under All", async () => {
        await renderLoaded();
        expect(screen.queryAllByTestId(/^menu-item-\d+-handle$/)).toHaveLength(0);

        choose("pizzas");

        expect(screen.getAllByTestId(/^menu-item-\d+-handle$/)).toHaveLength(3);
    });

    it("shows no handle while a search narrows the list, and shows them again when it is cleared", async () => {
        await renderLoaded();
        choose("pizzas");

        search("pepp");
        expect(screen.queryAllByTestId(/^menu-item-\d+-handle$/)).toHaveLength(0);

        search("");
        expect(screen.getAllByTestId(/^menu-item-\d+-handle$/)).toHaveLength(3);
    });

    it("shows no handle while archived items are shown", async () => {
        await renderLoaded();
        choose("sides");
        expect(screen.getAllByTestId(/^menu-item-\d+-handle$/)).toHaveLength(2);

        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-item-row-32");

        expect(screen.queryAllByTestId(/^menu-item-\d+-handle$/)).toHaveLength(0);
    });

    it("names each handle after its item", async () => {
        await renderLoaded();
        choose("pizzas");

        expect(handleOf(10).getAttribute("aria-label")).toBe("Move Margherita: drag, or use the arrow keys");
    });

    it("sends the category and every id of it in the new order when a row is dropped", async () => {
        const held = holdReorder();
        await renderLoaded();
        choose("pizzas");

        dragItem(10, ROW_PITCH);

        await waitFor(() => expect(mockReorderMenuItems).toHaveBeenCalledTimes(1));
        expect(mockReorderMenuItems).toHaveBeenCalledWith({ category: "Pizzas", groupIds: [11, 10, 12] });
        await answer(held, [{ ...PEPPERONI, position: 1 }, { ...MARGHERITA, position: 2 }, HAWAIIAN]);
    });

    it("shows the new order at once, before the server has answered", async () => {
        const held = holdReorder();
        await renderLoaded();
        choose("pizzas");

        dragItem(10, ROW_PITCH);

        await waitFor(() => expect(mockReorderMenuItems).toHaveBeenCalled());
        expect(rowIds()).toEqual(["11", "10", "12"]);
        await answer(held, [{ ...PEPPERONI, position: 1 }, { ...MARGHERITA, position: 2 }, HAWAIIAN]);
        await waitFor(() => expect(handleOf(10).disabled).toBe(false));
        expect(rowIds()).toEqual(["11", "10", "12"]);
    });

    it("keeps the order the server answered with", async () => {
        mockReorderMenuItems.mockResolvedValue([{ ...HAWAIIAN, position: 1 }, { ...MARGHERITA, position: 2 }, { ...PEPPERONI, position: 3 }]);
        await renderLoaded();
        choose("pizzas");

        dragItem(10, 2 * ROW_PITCH);

        await waitFor(() => expect(rowIds()).toEqual(["12", "10", "11"]));
        await waitFor(() => expect(handleOf(10).disabled).toBe(false));
        expect(rowIds()).toEqual(["12", "10", "11"]);
    });

    it("puts the rows back and shows the refusal when the server refuses", async () => {
        const held = holdReorder();
        await renderLoaded();
        choose("pizzas");
        const before = openOrder();

        dragItem(10, ROW_PITCH);
        await waitFor(() => expect(mockReorderMenuItems).toHaveBeenCalled());
        held.reject(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        expect((await screen.findByTestId("menu-items-action-error")).textContent).toBe("Request failed (HTTP 500)");
        expect(rowIds()).toEqual(["10", "11", "12"]);
        expect(openOrder()).toEqual(before);
    });

    it("reads the list again when the server says it changed (STALE_LIST), and shows the refusal", async () => {
        mockReorderMenuItems.mockRejectedValue(new MenuAdminApiError(409, "STALE_LIST", "The list changed"));
        await renderLoaded();
        choose("pizzas");
        mockFetchMenuItems.mockResolvedValue([MARGHERITA, PEPPERONI, HAWAIIAN, makeGroupSummary({ ...HAWAIIAN, groupId: 13, name: "Four Cheese", position: 4 })]);

        dragItem(10, ROW_PITCH);

        expect((await screen.findByTestId("menu-items-action-error")).textContent).toBe("The list changed");
        await screen.findByTestId("menu-item-row-13");
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(2);
    });

    it("reorders in place without reading the list again", async () => {
        mockReorderMenuItems.mockResolvedValue([{ ...PEPPERONI, position: 1 }, { ...MARGHERITA, position: 2 }, HAWAIIAN]);
        await renderLoaded();
        choose("pizzas");

        dragItem(10, ROW_PITCH);

        await waitFor(() => expect(mockReorderMenuItems).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(handleOf(10).disabled).toBe(false));
        expect(rowIds()).toEqual(["11", "10", "12"]);
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });

    it("clears an earlier refusal when another category is chosen", async () => {
        mockReorderMenuItems.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        await renderLoaded();
        choose("pizzas");
        dragItem(10, ROW_PITCH);
        await screen.findByTestId("menu-items-action-error");

        choose("sides");

        expect(screen.queryByTestId("menu-items-action-error")).toBeNull();
    });
});

describe("ItemsSection: an ingredient written elsewhere", () => {
    it("reads the list again once, because the food cost of the rows may have changed", async () => {
        await renderLoaded();
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByTestId("write-ingredient"));

        await waitFor(() => expect(mockFetchMenuItems).toHaveBeenCalledTimes(2));
        expect(mockCreateIngredient).toHaveBeenCalledTimes(1);
        expect(mockFetchMenuItems).toHaveBeenLastCalledWith({ includeArchived: false });
    });

    it("keeps the rows on screen while it reads, and shows what the new read answered", async () => {
        await renderLoaded();
        const reread = deferred<MenuItemGroupSummaryTO[]>();
        mockFetchMenuItems.mockReturnValue(reread.promise);

        fireEvent.click(screen.getByTestId("write-ingredient"));
        await waitFor(() => expect(mockFetchMenuItems).toHaveBeenCalledTimes(2));

        expect(screen.getByTestId("menu-item-row-10")).toBeTruthy();
        reread.resolve([makeGroupSummary({ ...MARGHERITA, name: "Margherita Classic" })]);
        expect(await screen.findByText("Margherita Classic")).toBeTruthy();
    });

    it("keeps the rows on screen and shows the failure when that read fails, and recovers on Retry", async () => {
        await renderLoaded();
        mockFetchMenuItems.mockRejectedValueOnce(new MenuAdminApiError(502, null, "Request failed (HTTP 502)"));

        fireEvent.click(screen.getByTestId("write-ingredient"));

        const alert = await screen.findByTestId("menu-items-error");
        expect(alert.textContent).toContain("Could not load the items: Request failed (HTTP 502)");
        expect(screen.getByTestId("menu-item-row-10")).toBeTruthy();
        expect(screen.queryByTestId("menu-items-empty")).toBeNull();
        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
        await waitFor(() => expect(screen.queryByTestId("menu-items-error")).toBeNull());
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(3);
        expect(screen.getByTestId("menu-item-row-10")).toBeTruthy();
    });

    it("does not read the list again at mount for an ingredient store that never changed", async () => {
        await renderLoaded();

        expect(await screen.findByTestId("menu-items")).toBeTruthy();
        expect(mockFetchMenuItems).toHaveBeenCalledTimes(1);
    });
});
