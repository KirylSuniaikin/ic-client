// Assumed: `renderHomePage` lives inside HomePage.test.tsx and is not exported, so this file mounts
// HomePage the same way with the same mocks rather than editing a file W3.0 does not own.
// Assumed: "the opened popup's dialog" is the item popup's MUI Modal root (the phone path renders a
// Modal, not a role="dialog"), and the popups are opened with the snapshot's `categories` present.
// Assumed: React's generated ids (`:r1m:`) are renamed in order of appearance before comparing; they
// count every useId in the file, so the raw value moves with test order, never with the markup.
import { jest, describe, it, expect, beforeAll, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";

import i18n from "../shared/i18n";
import { fetchBaseAppInfo, fetchPublicBranches } from "../shared/api/public";
import { refreshCustomerToken } from "../shared/api/customerAuth";
import { CustomerAuthProvider, __resetCustomerAuthStoreForTests } from "../domains/customer-auth/context/CustomerAuthProvider";
import { CustomerAuthUiProvider } from "../domains/customer-auth/context/CustomerAuthUiProvider";
import { CHOSEN_BRANCH_KEY } from "../domains/branch/constants";
import { builtInMenuFixture, BUILT_IN_FIXTURE_NAMES } from "../domains/menu/builtInMenuFixture.testutil";
import type { IBranch } from "../domains/management/inventory/types";
import HomePage from "./HomePage";

// jest hoists every jest.mock below above these imports.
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

// No version check runs in a markup test.
jest.mock("../shared/hooks/useStaleBundleReload", () => ({
    __esModule: true,
    useStaleBundleReload: (): void => undefined,
}));

const mockFetchBaseAppInfo = jest.mocked(fetchBaseAppInfo);
const mockFetchPublicBranches = jest.mocked(fetchPublicBranches);
const mockRefreshCustomerToken = jest.mocked(refreshCustomerToken);

const CHOSEN_BRANCH: IBranch = {
    id: "chosen-branch-id", externalId: "ext-chosen", branchNo: 1, branchName: "Chosen Branch",
    locale: "en", latitude: null, longitude: null,
};

type Surface = "storefront EN" | "storefront AR" | "POS" | "kiosk";

const SURFACES: { surface: Surface; entry: string; language: "en" | "ar" }[] = [
    { surface: "storefront EN", entry: "/menu", language: "en" },
    { surface: "storefront AR", entry: "/menu", language: "ar" },
    { surface: "POS", entry: "/menu?isAdmin=true", language: "en" },
    { surface: "kiosk", entry: "/menu?mode=kiosk", language: "en" },
];

function renderHomePage(entry: string): void {
    // No recommended ids: a seeded cart would mark cards as selected and change the markup.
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

/**
 * Renames each distinct React-generated id to `:id-N:`, numbered by first appearance. The pairing a
 * label's `for` makes with its field's `id` survives; only the file-wide counter value goes.
 */
function withStableIds(html: string): string {
    const renamed = new Map<string, string>();
    return html.replace(/:r[0-9a-z]+:/g, id => {
        const existing = renamed.get(id);
        if (existing) return existing;
        const stable = `:id-${renamed.size + 1}:`;
        renamed.set(id, stable);
        return stable;
    });
}

/** The menu's first section title, in the language the page renders in. */
function firstSectionTitle(language: "en" | "ar", withRamadan: boolean): string {
    const t = i18n.getFixedT(language, "menu");
    return withRamadan ? t("sections.ramadanOffers") : t("sections.bestsellers");
}

/**
 * The MenuSections root: the first section title's element → the SectionRow root → its parent.
 * The title is the first match in document order (in Arabic the Best Sellers card badge reads the
 * same as the section title, but every badge comes after it).
 */
async function menuSectionsMarkup(entry: string, title: string): Promise<string> {
    renderHomePage(entry);
    const titleElement = (await screen.findAllByText(title))[0];
    const sectionsRoot = titleElement.parentElement?.parentElement;
    if (!sectionsRoot) throw new Error(`No MenuSections root above "${title}"`);
    return withStableIds(sectionsRoot.outerHTML);
}

async function popupMarkup(itemName: string): Promise<string> {
    mockFetchBaseAppInfo.mockResolvedValue(builtInMenuFixture({ withCategories: true, withRamadan: true }));
    renderHomePage("/menu");
    // A best seller has a card in its own section and in Best Sellers; both open the same popup.
    fireEvent.click((await screen.findAllByText(itemName))[0]);
    await waitFor(() => expect(document.querySelectorAll(".MuiModal-root")).toHaveLength(1));
    const popup = document.querySelector(".MuiModal-root");
    if (!popup) throw new Error(`No popup opened for "${itemName}"`);
    return withStableIds(popup.outerHTML);
}

beforeAll(() => {
    jest.spyOn(console, "debug").mockImplementation(() => undefined);
    // The pixel snippets HomePage and the generic popup bootstrap insert their <script> before the
    // document's first one, which a bare jsdom document lacks.
    document.body.appendChild(document.createElement("script"));
});

beforeEach(async () => {
    __resetCustomerAuthStoreForTests();
    mockRefreshCustomerToken.mockRejectedValue(new Error("no session"));
    mockFetchPublicBranches.mockResolvedValue([]);
    localStorage.clear();
    localStorage.setItem(CHOSEN_BRANCH_KEY, JSON.stringify(CHOSEN_BRANCH));
    // The kiosk opens its branch picker until the device has a branch.
    localStorage.setItem("kiosk_branch_data", JSON.stringify({ id: "test-branch-id" }));
    await i18n.changeLanguage("en");
});

afterEach(async () => {
    await i18n.changeLanguage("en");
});

describe("HomePage -- built-in menu markup (baseline before the snapshot's categories drive it)", () => {
    describe.each(SURFACES)("$surface", ({ entry, language }) => {
        it.each([true, false])("withRamadan %s: the sections are pinned, and the categories field changes nothing", async withRamadan => {
            await i18n.changeLanguage(language);
            const title = firstSectionTitle(language, withRamadan);

            mockFetchBaseAppInfo.mockResolvedValue(builtInMenuFixture({ withCategories: false, withRamadan }));
            const withoutCategories = await menuSectionsMarkup(entry, title);
            cleanup();

            mockFetchBaseAppInfo.mockResolvedValue(builtInMenuFixture({ withCategories: true, withRamadan }));
            const withCategories = await menuSectionsMarkup(entry, title);

            expect(withCategories).toBe(withoutCategories);
            expect(withCategories).toMatchSnapshot();
        });
    });

    describe("storefront EN popups", () => {
        it("pins the Brick item's popup", async () => {
            expect(await popupMarkup(BUILT_IN_FIXTURE_NAMES.brick)).toMatchSnapshot();
        });

        it("pins the Ramadan item's popup", async () => {
            expect(await popupMarkup(BUILT_IN_FIXTURE_NAMES.ramadan)).toMatchSnapshot();
        });
    });
});
