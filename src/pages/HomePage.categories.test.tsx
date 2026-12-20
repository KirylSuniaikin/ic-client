// Mounts HomePage the way HomePage.builtInMarkup.test.tsx does (its renderHomePage is not exported):
// same API mocks, same loader/stale-bundle stubs, a stored branch for the storefront and the kiosk.
import { jest, describe, it, expect, beforeAll, beforeEach } from "@jest/globals";
import React from "react";
import { cleanup, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";

import i18n from "../shared/i18n";
import { createOrder, fetchBaseAppInfo, fetchPublicBranches } from "../shared/api/public";
import { refreshCustomerToken } from "../shared/api/customerAuth";
import { CustomerAuthProvider, __resetCustomerAuthStoreForTests } from "../domains/customer-auth/context/CustomerAuthProvider";
import { CustomerAuthUiProvider } from "../domains/customer-auth/context/CustomerAuthUiProvider";
import { CHOSEN_BRANCH_KEY } from "../domains/branch/constants";
import type { BaseAppInfoResponse, Order } from "../domains/order/types";
import type { MenuItem, PublicMenuCategory } from "../domains/menu/types";
import type { IBranch } from "../domains/management/inventory/types";
import HomePage from "./HomePage";

// Factoryless jest.mock() -- resolves to src/shared/api/__mocks__/{public,management,customerAuth,socket}.ts
jest.mock("../shared/api/public");
jest.mock("../shared/api/management");
jest.mock("../shared/api/customerAuth");
jest.mock("../shared/api/socket");

// lottie-web needs a real canvas at import time; PizzaLoader renders while the menu loads.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// jsdom never fires image load events, so the real preloader would hold HomePage at its loader.
jest.mock("../shared/hooks/useImagePreloader", () => ({
    __esModule: true,
    useImagePreloader: (): boolean => true,
}));

jest.mock("../shared/hooks/useStaleBundleReload", () => ({
    __esModule: true,
    useStaleBundleReload: (): void => undefined,
}));

const mockFetchBaseAppInfo = jest.mocked(fetchBaseAppInfo);
const mockFetchPublicBranches = jest.mocked(fetchPublicBranches);
const mockRefreshCustomerToken = jest.mocked(refreshCustomerToken);
const mockCreateOrder = jest.mocked(createOrder);

const CHOSEN_BRANCH: IBranch = {
    id: "chosen-branch-id", externalId: "ext-chosen", branchNo: 1, branchName: "Chosen Branch",
    locale: "en", latitude: null, longitude: null,
};

function row(overrides: Partial<MenuItem> & Pick<MenuItem, "id" | "name" | "category" | "price">): MenuItem {
    return { available: true, description: "", is_best_seller: false, photo: "", size: "", ...overrides };
}

const WRAP_RECIPE = [
    { id: 91, name: "Onion", deletable: true },
    { id: 92, name: "Chicken", deletable: false },
];

const MENU: MenuItem[] = [
    row({ id: 40, name: "Pepperoni", category: "Pizzas", size: "S", price: 3 }),
    row({ id: 301, name: "Chicken Wrap", category: "Wraps", size: "S", price: 2, recipe_components: WRAP_RECIPE }),
    row({ id: 302, name: "Chicken Wrap", category: "Wraps", size: "M", price: 2.5, recipe_components: WRAP_RECIPE }),
    row({ id: 303, name: "Chicken Wrap", category: "Wraps", size: "L", price: 3, recipe_components: WRAP_RECIPE }),
    row({ id: 50, name: "Potato Wedges", category: "Sides", price: 1.5 }),
    row({ id: 401, name: "Poke Bowl", category: "Bowls", price: 4, recipe_components: WRAP_RECIPE }),
];

const CATEGORIES: PublicMenuCategory[] = [
    { id: 5, name: "Pizzas", name_ar: "البيتزا", built_in: true, sizes: "SML", removable_shown: true },
    { id: 9, name: "Wraps", name_ar: "لفائف", built_in: false, sizes: "SML", removable_shown: true },
    { id: 6, name: "Sides", name_ar: "الأطباق الجانبية", built_in: true, sizes: "ONE", removable_shown: false },
    { id: 10, name: "Bowls", name_ar: null, built_in: false, sizes: "ONE", removable_shown: false },
];

function snapshot(categories: unknown): BaseAppInfoResponse {
    const response: BaseAppInfoResponse = {
        menu: MENU.map(item => ({ ...item })),
        extraIngr: [],
        toppings: [],
        isSDoughAvailable: true,
        userInfo: null,
    };
    // `unknown` on purpose: the malformed case sends what the type would refuse.
    return categories === undefined ? response : Object.assign(response, { categories });
}

function renderHomePage(entry: string): void {
    render(
        <HelmetProvider>
            <CustomerAuthProvider>
                <CustomerAuthUiProvider>
                    <MemoryRouter initialEntries={[entry]}>
                        <HomePage userParam={null} recommendedIds={[]} giftId={null} />
                    </MemoryRouter>
                </CustomerAuthUiProvider>
            </CustomerAuthProvider>
        </HelmetProvider>
    );
}

/** The section titles top to bottom: every SectionRow under the MenuSections root opens with its title. */
async function sectionTitles(anyTitle: string): Promise<string[]> {
    const title = await screen.findByRole("heading", { name: anyTitle });
    const sectionsRoot = title.parentElement?.parentElement;
    if (!sectionsRoot) throw new Error(`No MenuSections root above "${anyTitle}"`);
    return Array.from(sectionsRoot.children).map(section => section.querySelector("h6")?.textContent ?? "");
}

async function openItem(name: string): Promise<HTMLElement> {
    fireEvent.click(await screen.findByText(name));
    await waitFor(() => expect(document.querySelectorAll(".MuiModal-root")).toHaveLength(1));
    const popup = document.querySelector<HTMLElement>(".MuiModal-root");
    if (!popup) throw new Error(`No popup opened for "${name}"`);
    return popup;
}

function addButton(popup: HTMLElement): HTMLElement {
    return within(popup).getByRole("button", { name: /^Add · / });
}

beforeAll(() => {
    jest.spyOn(console, "debug").mockImplementation(() => undefined);
    // The pixel snippets HomePage and the generic popup bootstrap insert their <script> before the
    // document's first one, which a bare jsdom document lacks.
    document.body.appendChild(document.createElement("script"));
});

beforeEach(() => {
    __resetCustomerAuthStoreForTests();
    mockRefreshCustomerToken.mockRejectedValue(new Error("no session"));
    mockFetchPublicBranches.mockResolvedValue([]);
    mockFetchBaseAppInfo.mockResolvedValue(snapshot(CATEGORIES));
    mockCreateOrder.mockResolvedValue({ id: "4321" } as Order);
    localStorage.clear();
    localStorage.setItem(CHOSEN_BRANCH_KEY, JSON.stringify(CHOSEN_BRANCH));
    // The kiosk opens its branch picker until the device has a branch.
    localStorage.setItem("kiosk_branch_data", JSON.stringify({ id: "test-branch-id" }));
});

describe("HomePage -- owner categories from the snapshot", () => {
    it("renders the Wraps section where the snapshot lists it", async () => {
        renderHomePage("/menu");

        expect(await sectionTitles("Wraps")).toEqual(["Pizzas", "Wraps", "Sides", "Bowls"]);
    });

    it.each([
        ["POS", "/menu?isAdmin=true"],
        ["kiosk", "/menu?mode=kiosk"],
    ])("renders the same sections on the %s", async (_surface, entry) => {
        renderHomePage(entry);

        expect(await sectionTitles("Wraps")).toEqual(["Pizzas", "Wraps", "Sides", "Bowls"]);
    });

    it("opens a Wraps item in the generic popup -- no pizza popup, no one-tap add", async () => {
        renderHomePage("/menu");

        const popup = await openItem("Chicken Wrap");

        expect(addButton(popup)).toBeTruthy();
        // The pizza popup's dough and crust choices never appear.
        expect(within(popup).queryByText("Garlic Crust")).toBeNull();
        expect(screen.queryByTestId("ShoppingCartIcon")).toBeNull();
    });

    it("starts the size selector on S and moves the Add price with it", async () => {
        renderHomePage("/menu");
        const popup = await openItem("Chicken Wrap");

        const sizes = ["S", "M", "L"].map(size => within(popup).getByRole("button", { name: size }));
        expect(sizes.map(button => button.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
        expect(addButton(popup).textContent).toBe("Add · 2.00");

        fireEvent.click(sizes[1]);

        expect(addButton(popup).textContent).toBe("Add · 2.50");
    });

    it("shows neither a size selector nor a removal line for Bowls", async () => {
        renderHomePage("/menu");
        const popup = await openItem("Poke Bowl");

        expect(within(popup).queryByRole("button", { name: "S" })).toBeNull();
        expect(within(popup).queryByText("Onion")).toBeNull();
    });

    it("places the M row with its removal: the cart line and the order carry the M id and a REMOVE", async () => {
        renderHomePage("/menu?mode=kiosk");
        const popup = await openItem("Chicken Wrap");

        fireEvent.click(within(popup).getByRole("button", { name: "M" }));
        fireEvent.click(within(popup).getByText("Onion"));
        fireEvent.click(addButton(popup));

        fireEvent.click(await screen.findByTestId("ShoppingCartIcon"));
        fireEvent.click(await screen.findByRole("button", { name: /^Checkout · / }));
        // The first Checkout press is swallowed by the cross-sell gate, which kiosk keeps.
        fireEvent.click(await screen.findByRole("button", { name: "Next" }));
        await screen.findByText("Enter your phone number");
        fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "Layla" } });
        fireEvent.change(screen.getByRole("textbox", { name: "Phone number" }), { target: { value: "12345678" } });
        fireEvent.click(screen.getByRole("button", { name: "Place order" }));

        await waitFor(() => expect(mockCreateOrder).toHaveBeenCalledTimes(1));
        const [line] = mockCreateOrder.mock.calls[0][0].items;
        expect(line).toMatchObject({
            id: 302, name: "Chicken Wrap", category: "Wraps", size: "M", amount: 2.5, description: "-(Onion)",
        });
        expect(line.customizations).toEqual([{ action: "REMOVE", componentId: 91, quantity: 1, name: "Onion" }]);
    });

    it("lets the removal line toggle back before the item is added", async () => {
        renderHomePage("/menu?mode=kiosk");
        const popup = await openItem("Chicken Wrap");

        fireEvent.click(within(popup).getByText("Onion"));
        fireEvent.click(within(popup).getByText("Onion"));
        fireEvent.click(addButton(popup));

        fireEvent.click(await screen.findByTestId("ShoppingCartIcon"));
        fireEvent.click(await screen.findByRole("button", { name: /^Checkout · / }));
        fireEvent.click(await screen.findByRole("button", { name: "Next" }));
        await screen.findByText("Enter your phone number");
        fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "Layla" } });
        fireEvent.change(screen.getByRole("textbox", { name: "Phone number" }), { target: { value: "12345678" } });
        fireEvent.click(screen.getByRole("button", { name: "Place order" }));

        await waitFor(() => expect(mockCreateOrder).toHaveBeenCalledTimes(1));
        const [line] = mockCreateOrder.mock.calls[0][0].items;
        expect(line).toMatchObject({ id: 301, size: "S", description: "" });
        expect(line.customizations).toEqual([]);
    });

    it("opens the generic popup itself: no pizza or combo content, no note, no Better Together, nothing added on the tap", async () => {
        renderHomePage("/menu");

        const popup = await openItem("Chicken Wrap");

        expect(within(popup).queryByText("Customize as you like it")).toBeNull();
        expect(within(popup).queryByText("Pick 2 Pizzas")).toBeNull();
        expect(within(popup).queryByRole("button", { name: "Change" })).toBeNull();
        expect(within(popup).queryByLabelText("Add a note")).toBeNull();
        expect(within(popup).queryByText("Better together")).toBeNull();
        expect(within(popup).getByText("Onion")).toBeTruthy();
        expect(screen.queryByTestId("ShoppingCartIcon")).toBeNull();
    });

    it("opens a Wraps item in the generic popup with its size selector on the POS too", async () => {
        renderHomePage("/menu?isAdmin=true");

        const popup = await openItem("Chicken Wrap");

        const sizes = ["S", "M", "L"].map(size => within(popup).getByRole("button", { name: size }));
        expect(sizes.map(button => button.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
        expect(addButton(popup).textContent).toBe("Add · 2.00");
        expect(within(popup).queryByText("Customize as you like it")).toBeNull();
    });

    it("titles the custom sections from the snapshot on the Arabic site, English when name_ar is null", async () => {
        await i18n.changeLanguage("ar");
        const t = i18n.getFixedT("ar", "menu");
        try {
            renderHomePage("/menu");

            expect(await sectionTitles("لفائف")).toEqual([t("sections.pizzas"), "لفائف", t("sections.sides"), "Bowls"]);
        } finally {
            // Unmount first, so switching back to English re-renders nothing outside act().
            cleanup();
            await i18n.changeLanguage("en");
        }
    });

    it("still renders a Wraps section from a snapshot without categories", async () => {
        mockFetchBaseAppInfo.mockResolvedValue(snapshot(undefined));
        renderHomePage("/menu");

        expect(await sectionTitles("Wraps")).toEqual(["Pizzas", "Sides", "Wraps", "Bowls"]);
    });

    it("does not crash on a malformed category entry, and drops only that entry", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
        mockFetchBaseAppInfo.mockResolvedValue(snapshot([{ id: "x", name: 7 }, ...CATEGORIES]));
        renderHomePage("/menu");

        expect(await sectionTitles("Wraps")).toEqual(["Pizzas", "Wraps", "Sides", "Bowls"]);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});
