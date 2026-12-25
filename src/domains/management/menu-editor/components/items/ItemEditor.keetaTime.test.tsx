import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";
import { useModifierGroupsFeature } from "../../../_shared/hooks/useModifierGroupsFeature";

import { ItemEditor } from "./ItemEditor";
import type { ItemWriteKind } from "../../hooks/useItemForm";
import { IngredientStoreProvider } from "../../context/IngredientStoreContext";
import { MenuNoticeProvider } from "../../context/MenuNoticeContext";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import { fetchIngredients, fetchMenuItem, previewMenuCost, updateMenuItem } from "../../../../../shared/api/menuAdmin";
import { fetchKeetaGroups, fetchKeetaItemAvailableTime, fetchKeetaProduct, setKeetaItemAvailableTime } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../../keeta/types";
import type { KeetaAvailableTimeTO } from "../../../keeta/types";
import { makeItemAvailableTime, makeProduct } from "../../../keeta/keetaCatalogFixtures.testutil";
import { MenuAdminApiError } from "../../types";
import type { MenuItemGroupTO } from "../../types";
import type { IBranch } from "../../../inventory/types";
import { BUILT_IN_CATEGORIES, makeCostLine, makeCostSummary, makeGroup } from "../../menuEditorFixtures.testutil";
import { getWorkingHours } from "../../../../../shared/api/management";
import { EMPTY_WEEK } from "../../utils/keetaSellingTime";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/keeta");
jest.mock("../../../../../shared/api/management");
jest.mock("../../../_shared/hooks/useModifierGroupsFeature");

beforeEach(() => {
    jest.mocked(useModifierGroupsFeature).mockReturnValue({ loading: false, enabled: false });
});

const mockFetchItem = jest.mocked(fetchMenuItem);
const mockUpdate = jest.mocked(updateMenuItem);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockPreview = jest.mocked(previewMenuCost);
const mockFetchTime = jest.mocked(fetchKeetaItemAvailableTime);
const mockSetTime = jest.mocked(setKeetaItemAvailableTime);

const P = "menu-item-keeta-time";
const WEEKLY: KeetaAvailableTimeTO = { code: 1, values: ["09:00-17:00", "", "", "", "", "", ""] };
const PEPPERONI = makeGroup({ groupId: 10, name: "Pepperoni" });
const ARCHIVED = makeGroup({ groupId: 13, archived: true, visibleBranchIds: [] });

function branch(id: string, name: string): IBranch {
    return { id, externalId: id, branchNo: 1, branchName: name, locale: "en", latitude: null, longitude: null };
}
const SCOPE_BRANCHES = [branch("branch-a", "Al Hidd")];

function renderEditor(groupId: number | null) {
    const onSaved = jest.fn<void, [MenuItemGroupTO, ItemWriteKind]>();
    const onClose = jest.fn<void, []>();
    render(
        <ManagementBranchScopeProvider branches={SCOPE_BRANCHES} homeBranch={SCOPE_BRANCHES[0]}>
            <IngredientStoreProvider>
                <MenuNoticeProvider>
                    <ItemEditor
                        open
                        groupId={groupId}
                        initialCategory="Pizzas"
                        categories={BUILT_IN_CATEGORIES}
                        onSaved={onSaved}
                        onClose={onClose}
                    />
                </MenuNoticeProvider>
            </IngredientStoreProvider>
        </ManagementBranchScopeProvider>
    );
    return { onSaved, onClose };
}

async function renderLoaded(groupId: number) {
    const view = renderEditor(groupId);
    await screen.findByTestId("menu-item-name");
    // The card starts folded to one line; its heading row opens it.
    await screen.findByTestId(`${P}-folded`);
    click(`${P}-toggle`);
    await screen.findByTestId(`${P}-summary`);
    return view;
}

function click(testId: string): void {
    fireEvent.click(screen.getByTestId(testId));
}

function editButton(): HTMLButtonElement {
    const element = screen.getByTestId(`${P}-edit`);
    if (!(element instanceof HTMLButtonElement)) throw new Error("Edit is not a button");
    return element;
}

beforeEach(() => {
    window.localStorage.clear();
    mockFetchItem.mockImplementation(async groupId => (groupId === ARCHIVED.groupId ? ARCHIVED : PEPPERONI));
    mockUpdate.mockImplementation(async (groupId, request) => makeGroup({ groupId, name: request.name }));
    mockFetchIngredients.mockReturnValue(new Promise(() => undefined));
    mockPreview.mockResolvedValue({ sizes: [{ key: "S", lines: [makeCostLine()], summary: makeCostSummary() }] });
    mockFetchTime.mockResolvedValue(makeItemAvailableTime({ availableTime: WEEKLY }));
    // The editor reads the item's Keeta products (one per size) and the choice groups for its Channels and Modifiers cards.
    jest.mocked(fetchKeetaProduct).mockImplementation(async id => makeProduct({ id, menuItemId: null, groups: [] }));
    jest.mocked(fetchKeetaGroups).mockResolvedValue([]);
    mockSetTime.mockImplementation(async (groupId, availableTime) => makeItemAvailableTime({ groupId, availableTime }));
    // No working hours set for the branch: the sheet keeps every day closed.
    jest.mocked(getWorkingHours).mockResolvedValue(null);
});

describe("ItemEditor: the Keeta selling time card", () => {
    it("sits in the Keeta block of the Channels & prices card, between On Keeta and the size names", async () => {
        await renderLoaded(10);

        const keeta = within(screen.getByTestId("menu-item-channels")).getByTestId("menu-item-channel-keeta");
        const time = within(keeta).getByTestId(P);
        expect(within(time).getByRole("heading", { level: 3 }).textContent).toBe("Keeta selling time");
        const onKeeta = within(keeta).getByTestId("menu-item-on-keeta");
        const sizeNames = within(keeta).getByTestId("menu-item-keeta-size-names");
        expect(onKeeta.compareDocumentPosition(time) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(time.compareDocumentPosition(sizeNames) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        // Opened by the test; it folds and opens without remembering it anywhere.
        expect(screen.getByTestId(`${P}-toggle`).getAttribute("aria-expanded")).toBe("true");
        expect(window.localStorage.length).toBe(0);
    });

    it("reads the selling time once, with the group's id", async () => {
        await renderLoaded(10);

        expect(mockFetchTime).toHaveBeenCalledTimes(1);
        expect(mockFetchTime).toHaveBeenCalledWith(10);
        expect(screen.getByTestId(`${P}-day-mon`).textContent).toBe("Monday09:00-17:00");
    });

    it("asks nothing for a new item, and shows why it has no selling time yet", () => {
        renderEditor(null);

        expect(screen.getByTestId(`${P}-no-product`)).toBeTruthy();
        expect(editButton().disabled).toBe(true);
        expect(mockFetchTime).not.toHaveBeenCalled();
    });

    it("starts custom hours from the working hours of the branch chosen in the top bar", async () => {
        mockFetchTime.mockResolvedValue(makeItemAvailableTime());
        jest.mocked(getWorkingHours).mockResolvedValue({
            branchId: "branch-a",
            schedule: { ...EMPTY_WEEK, Tuesday: { isOpen: true, shifts: [["11:00", "24:00"]] } },
            updatedAt: "2026-12-01T00:00:00Z",
        });
        await renderLoaded(10);

        click(`${P}-edit`);
        await screen.findByTestId(`${P}-sheet`);
        click(`${P}-mode-weekly`);

        expect(jest.mocked(getWorkingHours)).toHaveBeenCalledWith("branch-a");
        expect(await screen.findByDisplayValue("11:00")).toBe(screen.getByTestId(`${P}-tue-0-start`));
        expect(screen.getByDisplayValue("24:00")).toBe(screen.getByTestId(`${P}-tue-0-end`));
        expect(screen.queryByTestId(`${P}-mon-0-start`)).toBeNull();
    });

    it("offers no Edit on an archived item", async () => {
        await renderLoaded(13);

        expect(mockFetchTime).toHaveBeenCalledWith(13);
        expect(editButton().disabled).toBe(true);
    });
});

describe("ItemEditor: the selling time and the menu save stay apart", () => {
    it.each([
        [422, "Monday has periods that overlap"],
        [409, "This item has no Keeta product yet, so it has no Keeta selling time to set"],
    ])("leaves the menu draft and the menu save alone when a selling-time save is refused with %i", async (status, message) => {
        mockSetTime.mockRejectedValueOnce(new KeetaApiError(message, status));
        const { onSaved, onClose } = await renderLoaded(10);

        click(`${P}-edit`);
        await screen.findByTestId(`${P}-sheet`);
        click(`${P}-mode-all`);
        click(`${P}-save`);

        expect((await screen.findByTestId(`${P}-error`)).textContent).toBe(message);
        expect(screen.queryByTestId("menu-item-error")).toBeNull();

        click(`${P}-cancel`);
        await waitFor(() => expect(screen.queryByTestId(`${P}-sheet`)).toBeNull());
        // Not dirty: the editor's Cancel closes at once, with no discard prompt.
        click("menu-item-cancel");
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("menu-item-discard-sheet")).toBeNull();

        fireEvent.change(screen.getByTestId("menu-item-name"), { target: { value: "Pepperoni Deluxe" } });
        click("menu-item-submit");

        await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ name: "Pepperoni Deluxe" });
    });

    it("leaves the card's value and its Edit as they were when the menu save is refused", async () => {
        mockUpdate.mockRejectedValueOnce(new MenuAdminApiError(409, "ARCHIVED", "This item was archived elsewhere"));
        await renderLoaded(10);
        fireEvent.change(screen.getByTestId("menu-item-name"), { target: { value: "Pepperoni Deluxe" } });

        click("menu-item-submit");

        expect((await screen.findByTestId("menu-item-error")).textContent).toBe("This item was archived elsewhere");
        expect(screen.getByTestId(`${P}-day-mon`).textContent).toBe("Monday09:00-17:00");
        expect(editButton().disabled).toBe(false);
        expect(mockFetchTime).toHaveBeenCalledTimes(1);
        expect(mockSetTime).not.toHaveBeenCalled();
    });
});
