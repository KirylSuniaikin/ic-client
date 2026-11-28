import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import LtrBoundary from "../../../../shared/components/LtrBoundary";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import * as menuAdminApi from "../../../../shared/api/menuAdmin";
import { createMenuItem, fetchExtras, fetchIngredients, fetchMenuCategories, fetchMenuItems, fetchToppings } from "../../../../shared/api/menuAdmin";
import { fetchProducts } from "../../../../shared/api/management";
import type { IBranch } from "../../inventory/types";
import { BUILT_IN_CATEGORIES, makeCategory, makeGroup, makeGroupSummary, makeSizeDetail } from "../menuEditorFixtures.testutil";
import { MenuEditorScreen } from "./MenuEditorScreen";
import { fetchKeetaItemAvailableTime } from "../../../../shared/api/keeta";
import { makeItemAvailableTime } from "../../keeta/keetaCatalogFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");
jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/api/keeta");

const mockFetchMenuItems = jest.mocked(fetchMenuItems);
const mockFetchExtras = jest.mocked(fetchExtras);
const mockFetchToppings = jest.mocked(fetchToppings);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockCreateMenuItem = jest.mocked(createMenuItem);
const mockFetchProducts = jest.mocked(fetchProducts);
const mockFetchCategories = jest.mocked(fetchMenuCategories);

const BRANCH: IBranch = { id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en", latitude: null, longitude: null };

function renderScreen(open: boolean = true, onClose: () => void = () => undefined): void {
    render(
        <ManagementBranchScopeProvider branches={[BRANCH]} homeBranch={BRANCH}>
            <MenuEditorScreen open={open} onClose={onClose} />
        </ManagementBranchScopeProvider>
    );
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
    mockFetchCategories.mockResolvedValue([...BUILT_IN_CATEGORIES, makeCategory()]);
    jest.mocked(fetchKeetaItemAvailableTime).mockResolvedValue(makeItemAvailableTime());
});

describe("MenuEditorScreen", () => {
    it("is titled Menu and shows the four cards in order", () => {
        renderScreen();

        expect(screen.getByTestId("menu-editor-screen")).toBeTruthy();
        expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual([
            "Categories",
            "Items",
            "Extras & drizzles",
            "Ingredients",
        ]);
        expect(screen.getByText("Menu")).toBeTruthy();
    });

    it("requests nothing at mount", () => {
        renderScreen();

        expect(menuAdminCalls()).toBe(0);
    });

    it("starts Categories folded and reads the categories once when it is opened", async () => {
        renderScreen();
        expect(screen.getByTestId("menu-section-categories-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(mockFetchCategories).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("menu-section-categories-toggle"));

        await waitFor(() => expect(within(screen.getByTestId("menu-categories")).getByText("Wraps")).toBeTruthy());
        expect(mockFetchCategories).toHaveBeenCalledTimes(1);
        expect(menuAdminCalls()).toBe(1);
    });

    it("reads the items once when Items is opened", async () => {
        renderScreen();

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

    it("closes from the back button", () => {
        const onClose = jest.fn();
        renderScreen(true, onClose);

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
                        <MenuEditorScreen open onClose={() => undefined} />
                    </ManagementBranchScopeProvider>
                </LtrBoundary>
            );

            expect(screen.getByText("Menu")).toBeTruthy();
            expect(screen.getByText("Extras & drizzles")).toBeTruthy();
            expect(screen.queryByText("القائمة")).toBeNull();
        });
    });
});
