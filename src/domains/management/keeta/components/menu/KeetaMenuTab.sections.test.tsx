import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaMenuTab } from "./KeetaMenuTab";
import { KeetaStatusTab } from "../status/KeetaStatusTab";
import { useKeetaStatus } from "../../hooks/useKeetaStatus";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import {
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaProducts,
    fetchKeetaStatus,
    fetchKeetaSyncs,
    updateKeetaGroup,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaCategoryTO, KeetaProductSummaryTO } from "../../types";
import { makeCategory, makeGroup, makeProductSummary } from "../../keetaCatalogFixtures.testutil";
import { makeGroupDetail } from "../../keetaGroupFixtures.testutil";
import { BRANCHES, makeStatus } from "../../keetaFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

// The folding card itself is pinned in KeetaCard.test.tsx; this pins which cards of the Menu tab fold, what
// they count, that the Products fold holds across its three variants, and that the Status tab's cards do not fold.

const mockCategories = jest.mocked(fetchKeetaCategories);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockGroups = jest.mocked(fetchKeetaGroups);
const mockGroup = jest.mocked(fetchKeetaGroup);
const mockUpdateGroup = jest.mocked(updateKeetaGroup);
const mockHistory = jest.mocked(fetchKeetaSyncs);
const mockStatus = jest.mocked(fetchKeetaStatus);

const PIZZA = makeCategory({ id: 1, displayName: "Pizza", productCount: 2 });
const DRINKS = makeCategory({ id: 2, code: "cat-2", name: "Drinks", displayName: "Drinks", displayNameAr: null, productCount: 1, sequence: 20 });
const PEPPERONI = makeProductSummary({ id: 11, categoryId: 1, displayName: "Pepperoni Medium" });
const MARGHERITA = makeProductSummary({ id: 12, code: "spu-12", categoryId: 1, displayName: "Margherita Medium", sequence: 20 });
const COLA = makeProductSummary({ id: 21, code: "spu-21", categoryId: 2, displayName: "Cola", sequence: 10 });
const EXTRAS = makeGroup({ id: 21, code: "grp-21", name: "Extras", displayName: "Extras" });

/** Each folding card of the Menu tab, with the key its fold is remembered under. */
const CARDS = [
    { testId: "keeta-category-list", key: "categories" },
    { testId: "keeta-product-list", key: "products" },
    { testId: "keeta-group-manager", key: "groups" },
    { testId: "keeta-sync-panel", key: "sync" },
    { testId: "keeta-sync-history", key: "syncHistory" },
];
const CARD_TEST_IDS = CARDS.map(card => card.testId);

function renderTab(): RenderResult {
    return render(
        <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
            <KeetaMenuTab status={makeStatus()} />
        </ManagementBranchScopeProvider>
    );
}

async function renderLoadedTab(): Promise<RenderResult> {
    const view = renderTab();
    await screen.findByTestId("keeta-product-row-11");
    await screen.findByTestId("keeta-group-row-21");
    return view;
}

function toggleOf(cardTestId: string): HTMLElement {
    return screen.getByTestId(`${cardTestId}-toggle`);
}

function expandedOf(cardTestId: string): string | null {
    return toggleOf(cardTestId).getAttribute("aria-expanded");
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

beforeEach(() => {
    window.localStorage.clear();
    mockCategories.mockResolvedValue([PIZZA, DRINKS]);
    mockProducts.mockResolvedValue([PEPPERONI, MARGHERITA]);
    mockGroups.mockResolvedValue([EXTRAS]);
    mockHistory.mockResolvedValue([]);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("KeetaMenuTab: folding the cards", () => {
    it("starts with all five cards open", async () => {
        await renderLoadedTab();

        for (const cardTestId of CARD_TEST_IDS) {
            expect(expandedOf(cardTestId)).toBe("true");
        }
    });

    it("names each toggle after its title and, where it has one, its count", async () => {
        // Totals that differ from every product total and option total on screen, so a count read from the wrong field shows.
        mockCategories.mockResolvedValue([
            makeCategory({ id: 1, displayName: "Pizza", productCount: 7 }),
            DRINKS,
            makeCategory({ id: 3, code: "cat-3", name: "Desserts", displayName: "Desserts", displayNameAr: null, productCount: 9, sequence: 30 }),
        ]);
        mockGroups.mockResolvedValue([EXTRAS, makeGroup({ id: 22, code: "grp-22", name: "Dough", displayName: "Dough", optionCount: 5, productCount: 4 })]);
        await renderLoadedTab();

        // The sync button below the card's title reads "Sync to Keeta" as well, so each name is looked up in its own heading.
        for (const name of ["Categories (3)", "Products in Pizza (2)", "Choice groups (2)", "Sync to Keeta", "Sync history"]) {
            const heading = screen.getByRole("heading", { level: 2, name });
            expect(within(heading).getByRole("button", { name })).toBeTruthy();
        }
    });

    it("folds Products alone: its rows and its Add button go, the other cards stay open", async () => {
        await renderLoadedTab();

        fireEvent.click(toggleOf("keeta-product-list"));

        expect(expandedOf("keeta-product-list")).toBe("false");
        expect(screen.getByTestId("keeta-product-list-body").hidden).toBe(true);
        expect(screen.getByTestId("keeta-product-row-11").closest("[hidden]")).toBe(screen.getByTestId("keeta-product-list-body"));
        expect(screen.queryByTestId("keeta-product-add")).toBeNull();
        // Only the title row shows: the title, its count and the chevron.
        expect(screen.getByRole("button", { name: "Products in Pizza (2)" })).toBe(toggleOf("keeta-product-list"));
        for (const cardTestId of CARD_TEST_IDS.filter(id => id !== "keeta-product-list")) {
            expect(expandedOf(cardTestId)).toBe("true");
        }
        expect(screen.getByTestId("keeta-category-add")).toBeTruthy();
        expect(screen.getByTestId("keeta-group-add")).toBeTruthy();
    });

    it("keeps a fold across an unmount and a remount", async () => {
        const view = await renderLoadedTab();
        fireEvent.click(toggleOf("keeta-product-list"));
        fireEvent.click(toggleOf("keeta-sync-history"));
        view.unmount();

        await renderLoadedTab();

        expect(expandedOf("keeta-product-list")).toBe("false");
        expect(expandedOf("keeta-sync-history")).toBe("false");
        expect(expandedOf("keeta-category-list")).toBe("true");
        expect(screen.queryByTestId("keeta-product-add")).toBeNull();
        expect(window.localStorage.getItem("keetaAdmin.section.products")).toBe("collapsed");
        expect(window.localStorage.getItem("keetaAdmin.section.syncHistory")).toBe("collapsed");
    });

    it("hides the Add buttons and the history reload of a folded card, and brings them back", async () => {
        await renderLoadedTab();
        expect(within(screen.getByTestId("keeta-sync-history")).getByRole("button", { name: "Reload history" })).toBeTruthy();

        for (const cardTestId of ["keeta-category-list", "keeta-group-manager", "keeta-sync-history"]) {
            fireEvent.click(toggleOf(cardTestId));
        }

        expect(screen.queryByTestId("keeta-category-add")).toBeNull();
        expect(screen.queryByTestId("keeta-group-add")).toBeNull();
        expect(within(screen.getByTestId("keeta-sync-history")).queryByRole("button", { name: "Reload history" })).toBeNull();

        fireEvent.click(toggleOf("keeta-category-list"));

        expect(screen.getByTestId("keeta-category-add")).toBeTruthy();
    });

    it("folds the sync panel without touching the sync history beside it", async () => {
        await renderLoadedTab();

        fireEvent.click(toggleOf("keeta-sync-panel"));

        expect(expandedOf("keeta-sync-panel")).toBe("false");
        expect(screen.getByTestId("keeta-sync-panel-body").hidden).toBe(true);
        expect(expandedOf("keeta-sync-history")).toBe("true");
        expect(screen.getByTestId("keeta-sync-history-body").hidden).toBe(false);
    });

    it("remembers each card under its own key, so folding one never folds another", async () => {
        await renderLoadedTab();
        const stored = (): (string | null)[] => CARDS.map(card => window.localStorage.getItem(`keetaAdmin.section.${card.key}`));
        expect(stored()).toEqual([null, null, null, null, null]);

        CARDS.forEach((card, index) => {
            fireEvent.click(toggleOf(card.testId));

            expect(stored()).toEqual(CARDS.map((_, position) => (position <= index ? "collapsed" : null)));
        });
    });

    it("hides the Import our menu button of an empty menu while Categories is folded, and brings it back", async () => {
        mockCategories.mockResolvedValue([]);
        renderTab();
        expect(await screen.findByRole("button", { name: "Import our menu" })).toBeTruthy();

        fireEvent.click(toggleOf("keeta-category-list"));

        expect(screen.queryByRole("button", { name: "Import our menu" })).toBeNull();
        expect(screen.getByTestId("keeta-import-menu").closest("[hidden]")).toBe(screen.getByTestId("keeta-category-list-body"));

        fireEvent.click(toggleOf("keeta-category-list"));

        expect(screen.getByRole("button", { name: "Import our menu" })).toBeTruthy();
    });

    it("takes the sync controls out of reach while the sync panel is folded", async () => {
        await renderLoadedTab();
        // The card title and the send button both read "Sync to Keeta".
        expect(screen.getAllByRole("button", { name: "Sync to Keeta" })).toHaveLength(2);

        fireEvent.click(toggleOf("keeta-sync-panel"));

        expect(screen.getAllByRole("button", { name: "Sync to Keeta" })).toEqual([toggleOf("keeta-sync-panel")]);
        expect(screen.getByTestId("keeta-sync-start").closest("[hidden]")).toBe(screen.getByTestId("keeta-sync-panel-body"));
    });
});

describe("KeetaMenuTab: the Products fold across its variants", () => {
    it("stays folded from the categories-loading variant into the list variant", async () => {
        window.localStorage.setItem("keetaAdmin.section.products", "collapsed");
        const categories = deferred<KeetaCategoryTO[]>();
        mockCategories.mockReturnValue(categories.promise);
        renderTab();

        expect(screen.getByTestId("keeta-products-categories-loading")).toBeTruthy();
        expect(expandedOf("keeta-product-list")).toBe("false");
        expect(screen.getByTestId("keeta-product-list-body").hidden).toBe(true);

        await act(async () => {
            categories.resolve([PIZZA, DRINKS]);
        });
        await screen.findByTestId("keeta-product-row-11");

        expect(screen.queryByTestId("keeta-products-categories-loading")).toBeNull();
        expect(expandedOf("keeta-product-list")).toBe("false");
        expect(screen.getByTestId("keeta-product-list-body").hidden).toBe(true);
        expect(screen.queryByTestId("keeta-product-add")).toBeNull();
    });

    it("keeps a fold made while the categories load once the list replaces the loading card", async () => {
        const categories = deferred<KeetaCategoryTO[]>();
        mockCategories.mockReturnValue(categories.promise);
        renderTab();
        expect(expandedOf("keeta-product-list")).toBe("true");

        fireEvent.click(toggleOf("keeta-product-list"));
        expect(screen.getByTestId("keeta-product-list-body").hidden).toBe(true);
        await act(async () => {
            categories.resolve([PIZZA, DRINKS]);
        });
        await screen.findByTestId("keeta-product-row-11");

        expect(expandedOf("keeta-product-list")).toBe("false");
        expect(screen.getByTestId("keeta-product-list-body").hidden).toBe(true);
        expect(screen.queryByTestId("keeta-product-add")).toBeNull();
    });

    it("stays folded in the no-category variant", async () => {
        window.localStorage.setItem("keetaAdmin.section.products", "collapsed");
        mockCategories.mockResolvedValue([]);
        renderTab();

        await screen.findByTestId("keeta-products-no-category");

        expect(expandedOf("keeta-product-list")).toBe("false");
        expect(screen.getByTestId("keeta-product-list-body").hidden).toBe(true);
    });

    it("stays folded across a category switch: the title changes and the fold does not", async () => {
        mockProducts.mockImplementation(async categoryId => (categoryId === 2 ? [COLA] : [PEPPERONI, MARGHERITA]));
        await renderLoadedTab();
        fireEvent.click(toggleOf("keeta-product-list"));

        fireEvent.click(screen.getByTestId("keeta-category-select-2"));
        await screen.findByTestId("keeta-product-row-21");

        expect(screen.getByTestId("keeta-product-list").textContent).toContain("Products in Drinks");
        expect(expandedOf("keeta-product-list")).toBe("false");
        expect(screen.getByTestId("keeta-product-list-body").hidden).toBe(true);
    });

    it("has no count in the variants that list nothing", async () => {
        const categories = deferred<KeetaCategoryTO[]>();
        mockCategories.mockReturnValue(categories.promise);
        renderTab();

        expect(screen.queryByTestId("keeta-product-list-count")).toBeNull();

        await act(async () => {
            categories.resolve([]);
        });
        await screen.findByTestId("keeta-products-no-category");

        expect(screen.queryByTestId("keeta-product-list-count")).toBeNull();
    });
});

describe("KeetaMenuTab: the counts", () => {
    it("shows no categories count while they are being read, and (0) once an empty answer arrives", async () => {
        const categories = deferred<KeetaCategoryTO[]>();
        mockCategories.mockReturnValue(categories.promise);
        renderTab();

        expect(screen.queryByTestId("keeta-category-list-count")).toBeNull();

        await act(async () => {
            categories.resolve([]);
        });

        expect((await screen.findByTestId("keeta-category-list-count")).textContent).toBe("(0)");
    });

    it("shows no categories count when the first read failed with nothing listed", async () => {
        mockCategories.mockRejectedValue(new Error("boom"));
        renderTab();

        await screen.findByTestId("keeta-categories-error");

        expect(screen.queryByTestId("keeta-category-list-count")).toBeNull();
    });

    it("shows no products count while the category's products are being read", async () => {
        const products = deferred<KeetaProductSummaryTO[]>();
        mockProducts.mockReturnValue(products.promise);
        renderTab();
        await screen.findByTestId("keeta-category-row-1");
        await waitFor(() => expect(mockProducts).toHaveBeenCalledWith(1));

        await waitFor(() => expect(screen.queryByTestId("keeta-product-list-count")).toBeNull());

        await act(async () => {
            products.resolve([PEPPERONI, MARGHERITA]);
        });

        expect((await screen.findByTestId("keeta-product-list-count")).textContent).toBe("(2)");
    });

    it("shows no products count when they could not be read", async () => {
        mockProducts.mockRejectedValue(new Error("boom"));
        renderTab();

        await screen.findByTestId("keeta-products-error");

        expect(screen.queryByTestId("keeta-product-list-count")).toBeNull();
    });

    it("hides the choice groups count when their read failed with nothing listed", async () => {
        mockGroups.mockRejectedValue(new Error("boom"));
        renderTab();

        await screen.findByTestId("keeta-groups-error");

        expect(screen.queryByTestId("keeta-group-manager-count")).toBeNull();
    });

    it("counts the choice groups once they are listed", async () => {
        await renderLoadedTab();

        expect(screen.getByTestId("keeta-group-manager-count").textContent).toBe("(1)");
    });

    it("gives the sync cards no count", async () => {
        await renderLoadedTab();

        expect(screen.queryByTestId("keeta-sync-panel-count")).toBeNull();
        expect(screen.queryByTestId("keeta-sync-history-count")).toBeNull();
    });

    it("shows the categories count once a retry of a failed first read succeeds", async () => {
        mockCategories.mockRejectedValueOnce(new Error("boom")).mockResolvedValue([PIZZA, DRINKS]);
        renderTab();
        const alert = await screen.findByTestId("keeta-categories-error");
        expect(screen.queryByTestId("keeta-category-list-count")).toBeNull();

        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

        expect((await screen.findByTestId("keeta-category-list-count")).textContent).toBe("(2)");
    });

    it("shows the products count once a retry of a failed first read succeeds", async () => {
        mockProducts.mockRejectedValueOnce(new Error("boom")).mockResolvedValue([PEPPERONI, MARGHERITA]);
        renderTab();
        const alert = await screen.findByTestId("keeta-products-error");
        expect(screen.queryByTestId("keeta-product-list-count")).toBeNull();

        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

        expect((await screen.findByTestId("keeta-product-list-count")).textContent).toBe("(2)");
    });

    it("shows the choice groups count once a retry of a failed first read succeeds", async () => {
        mockGroups.mockRejectedValueOnce(new KeetaApiError("Access Denied", 403)).mockResolvedValue([EXTRAS]);
        renderTab();
        const alert = await screen.findByTestId("keeta-groups-error");
        expect(screen.queryByTestId("keeta-group-manager-count")).toBeNull();

        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

        expect((await screen.findByTestId("keeta-group-manager-count")).textContent).toBe("(1)");
    });

    it("keeps the choice groups count when a later read of them fails while their rows are still listed", async () => {
        mockGroups.mockResolvedValueOnce([EXTRAS]).mockRejectedValue(new KeetaApiError("Access Denied", 403));
        mockGroup.mockResolvedValue(makeGroupDetail({ group: EXTRAS }));
        mockUpdateGroup.mockResolvedValue(makeGroupDetail({ group: EXTRAS }));
        await renderLoadedTab();
        expect(screen.getByTestId("keeta-group-manager-count").textContent).toBe("(1)");

        fireEvent.click(screen.getByTestId("keeta-group-open-21"));
        await screen.findByTestId("keeta-group-form");
        // A saved group makes the manager read the groups again, and that read is refused.
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect((await screen.findByTestId("keeta-groups-error")).textContent).toContain("Access Denied");
        expect(screen.getByTestId("keeta-group-row-21")).toBeTruthy();
        expect(screen.getByTestId("keeta-group-manager-count").textContent).toBe("(1)");
    });
});

describe("KeetaStatusTab: the cards stay as they were", () => {
    const STATUS_CARD_TEST_IDS = [
        "keeta-integration-card",
        "keeta-shops-card",
        "keeta-connection-card",
        "keeta-webhooks-card",
        "keeta-store-101",
    ];

    // The tab renders whatever the shared status hook hands it, so the harness is the screen's own wiring.
    function StatusHarness(): React.JSX.Element | null {
        const keeta = useKeetaStatus();
        return keeta.status ? <KeetaStatusTab status={keeta.status} keeta={keeta} /> : null;
    }

    it("gives none of its cards a fold toggle, a body wrapper or a count", async () => {
        mockStatus.mockResolvedValue(makeStatus());
        render(
            <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
                <StatusHarness />
            </ManagementBranchScopeProvider>
        );
        await screen.findByTestId("keeta-integration-card");

        for (const cardTestId of STATUS_CARD_TEST_IDS) {
            const card = screen.getByTestId(cardTestId);
            for (const heading of within(card).getAllByRole("heading", { level: 2 })) {
                expect(within(heading).queryByRole("button")).toBeNull();
            }
            expect(screen.queryByTestId(`${cardTestId}-toggle`)).toBeNull();
            expect(screen.queryByTestId(`${cardTestId}-body`)).toBeNull();
            expect(screen.queryByTestId(`${cardTestId}-count`)).toBeNull();
        }
    });

    it("never reads or writes the fold memory", async () => {
        mockStatus.mockResolvedValue(makeStatus());
        const read = jest.spyOn(Storage.prototype, "getItem");
        const write = jest.spyOn(Storage.prototype, "setItem");
        render(
            <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
                <StatusHarness />
            </ManagementBranchScopeProvider>
        );
        await screen.findByTestId("keeta-integration-card");

        const sectionKeys = (calls: unknown[][]): unknown[] => calls.map(call => call[0]).filter(key => typeof key === "string" && key.startsWith("keetaAdmin.section."));
        expect(sectionKeys(read.mock.calls)).toEqual([]);
        expect(sectionKeys(write.mock.calls)).toEqual([]);
    });
});
