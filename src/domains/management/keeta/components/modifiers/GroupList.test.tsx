import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { GroupList } from "./GroupList";
import { useKeetaGroupList } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { MenuNoticeProvider } from "../../../menu-editor/context/MenuNoticeContext";
import {
    createKeetaGroup,
    deleteKeetaGroup,
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroupUsage,
    fetchKeetaGroups,
    fetchKeetaProducts,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaGroupDetailTO } from "../../types";
import { makeGroup } from "../../keetaCatalogFixtures.testutil";
import { makeGroupDetail, makeOption, makeUsage } from "../../keetaGroupFixtures.testutil";
import { hintTextOf } from "../../../menu-editor/components/menuHint.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);
const mockGroup = jest.mocked(fetchKeetaGroup);
const mockCreateGroup = jest.mocked(createKeetaGroup);
const mockUsage = jest.mocked(fetchKeetaGroupUsage);
const mockDeleteGroup = jest.mocked(deleteKeetaGroup);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockCategories = jest.mocked(fetchKeetaCategories);

const SAUCE = makeGroup({
    id: 41,
    code: "grp-41",
    role: "CUSTOM",
    name: "Sauce choice",
    nameAr: "اختيار الصوص",
    displayName: "Sauce choice",
    displayNameAr: "اختيار الصوص",
    minNumber: 1,
    maxNumber: 1,
    optionCount: 2,
    productCount: 1,
    nestingOptionCount: 0,
});
const REMOVE = makeGroup({ id: 7, code: "grp-7", role: "REMOVE", displayName: "Remove toppings", optionCount: 4, productCount: 6 });
const EXTRAS = makeGroup({ id: 3, code: "grp-3", role: "EXTRAS_M", displayName: "Extras medium", optionCount: 12, productCount: 20 });
const BETTER = makeGroup({ id: 9, code: "grp-9", role: "BETTER_TOGETHER", displayName: "Better together", optionCount: 3, productCount: 30 });
const SAUCE_DETAIL = makeGroupDetail({
    group: SAUCE,
    options: [
        makeOption({ id: 501, groupId: 41, code: "opt-501", sourceKind: null, sourceId: null, name: "Garlic mayo", displayName: "Garlic mayo", keetaPrice: 0.2 }),
        makeOption({ id: 502, groupId: 41, code: "opt-502", sourceKind: null, sourceId: null, name: "Ranch", displayName: "Ranch", keetaPrice: 0.3 }),
    ],
});

function Harness(): React.JSX.Element {
    const list = useKeetaGroupList();
    const products = useKeetaProductList();
    return (
        <MenuNoticeProvider>
            <GroupList list={list} products={products} />
        </MenuNoticeProvider>
    );
}

function type(testId: string, value: string): void {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function rowIds(): string[] {
    return screen.getAllByTestId(/^keeta-group-row-\d+$/).map(row => row.getAttribute("data-testid") ?? "");
}

beforeEach(() => {
    mockGroups.mockResolvedValue([REMOVE, EXTRAS, SAUCE, BETTER]);
    mockGroup.mockResolvedValue(SAUCE_DETAIL);
    // The group sheet reads the products that may offer the group.
    mockProducts.mockResolvedValue([]);
    mockCategories.mockResolvedValue([]);
});

describe("GroupList: the list", () => {
    it("shows the owner's groups under Your groups first, then the seeded ones under Built from your menu", async () => {
        render(<Harness />);

        await screen.findByTestId("keeta-group-row-41");
        expect(screen.getByTestId("keeta-groups-custom-heading").textContent).toBe("Your groups");
        expect(screen.getByTestId("keeta-groups-seeded-heading").textContent).toBe("Built from your menu");
        expect(rowIds()).toEqual(["keeta-group-row-41", "keeta-group-row-9", "keeta-group-row-3", "keeta-group-row-7"]);
    });

    it("shows a group's names, rules and counts as chips", async () => {
        render(<Harness />);

        await screen.findByTestId("keeta-group-row-41");
        expect(screen.getByTestId("keeta-group-name-41").textContent).toBe("Sauce choice");
        expect(screen.getByTestId("keeta-group-name-ar-41").getAttribute("dir")).toBe("rtl");
        expect(screen.getByTestId("keeta-group-role-41").textContent).toBe("Custom");
        expect(screen.getByTestId("keeta-group-required-41").textContent).toBe("Required");
        expect(screen.getByTestId("keeta-group-limits-41").textContent).toBe("Choose exactly 1");
        expect(screen.getByTestId("keeta-group-options-41").textContent).toBe("Options: 2");
        expect(screen.getByTestId("keeta-group-used-41").textContent).toBe("Used by: 1");
        expect(screen.queryByTestId("keeta-group-locked-41")).toBeNull();
    });

    it("marks a seeded group as built from the menu", async () => {
        render(<Harness />);

        await screen.findByTestId("keeta-group-row-7");
        expect(screen.getByTestId("keeta-group-locked-7").textContent).toBe("Built from your menu");
        expect(screen.getByTestId("keeta-group-role-7").textContent).toBe("Remove ingredients");
        expect(screen.getByTestId("keeta-group-required-7").textContent).toBe("Optional");
        expect(screen.getByTestId("keeta-group-limits-7").textContent).toBe("Choose any number");
    });

    it("shows a load failure with a retry that reads the groups again", async () => {
        mockGroups.mockRejectedValueOnce(new KeetaApiError("Access Denied", 403));
        render(<Harness />);

        const alert = await screen.findByTestId("keeta-groups-error");
        expect(alert.textContent).toContain("Could not load the choice groups: Access Denied");
        fireEvent.click(within(alert).getByTestId("keeta-groups-retry"));

        await screen.findByTestId("keeta-group-row-41");
        expect(mockGroups).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId("keeta-groups-error")).toBeNull();
    });

    it("says so when there is no group yet", async () => {
        mockGroups.mockResolvedValue([]);
        render(<Harness />);

        expect((await screen.findByTestId("keeta-groups-empty")).textContent).toBe("No choice group yet.");
        expect(screen.queryByTestId("keeta-groups-custom-heading")).toBeNull();
        expect(screen.queryByTestId("keeta-groups-seeded-heading")).toBeNull();
    });

    it("wraps a long Arabic and English name inside its row instead of overflowing it", async () => {
        const longEn = "Choose your favourite sauce for the crust ".repeat(4).trim();
        const longAr = "اختر الصوص المفضل لديك لحافة البيتزا المخبوزة في الفرن الحجري ".repeat(4).trim();
        mockGroups.mockResolvedValue([{ ...SAUCE, displayName: longEn, displayNameAr: longAr }]);
        render(<Harness />);

        const name = await screen.findByTestId("keeta-group-name-41");
        const nameAr = screen.getByTestId("keeta-group-name-ar-41");
        expect(name.textContent).toBe(longEn);
        expect(nameAr.textContent).toBe(longAr);
        expect(nameAr.getAttribute("dir")).toBe("rtl");
        expect(window.getComputedStyle(name).wordBreak).toBe("break-word");
        expect(window.getComputedStyle(nameAr).wordBreak).toBe("break-word");
        // A flex child keeps its content's width unless told otherwise, which is what lets a long name overflow.
        expect(window.getComputedStyle(screen.getByTestId("keeta-group-open-41")).minWidth).toBe("0");
        // eslint-disable-next-line testing-library/no-node-access -- the name's flex wrapper carries the min-width and has no test id of its own
        const nameBox = name.parentElement;
        if (nameBox === null) throw new Error("the name has no parent");
        expect(window.getComputedStyle(nameBox).minWidth).toBe("0");
    });

    it("shows the loader while the first read runs, and keeps Add off until the list is in", async () => {
        let answer: (rows: typeof SAUCE[]) => void = () => undefined;
        mockGroups.mockImplementation(() => new Promise(resolve => {
            answer = resolve;
        }));
        render(<Harness />);

        expect(screen.getByTestId("keeta-groups-loading")).toBeTruthy();
        expect((screen.getByTestId("keeta-group-add") as HTMLButtonElement).disabled).toBe(true);
        await act(async () => answer([SAUCE]));

        expect(screen.queryByTestId("keeta-groups-loading")).toBeNull();
        expect((screen.getByTestId("keeta-group-add") as HTMLButtonElement).disabled).toBe(false);
    });
});

describe("GroupList: creating a group", () => {
    const CREATED: KeetaGroupDetailTO = makeGroupDetail({ group: { ...SAUCE, optionCount: 0, productCount: 0 }, options: [] });

    async function fillNewGroup(): Promise<void> {
        render(<Harness />);
        await screen.findByTestId("keeta-group-row-41");
        fireEvent.click(screen.getByTestId("keeta-group-add"));
        type("keeta-group-name", "Sauce choice");
        type("keeta-group-name-ar", "اختيار الصوص");
        type("keeta-group-min", "1");
        type("keeta-group-max", "1");
    }

    it("sends the typed group, stays open on it for its options, and reads the list again", async () => {
        mockCreateGroup.mockResolvedValue(CREATED);
        await fillNewGroup();
        expect(screen.getByTestId("keeta-group-sheet").textContent).toContain("Add choice group");
        expect(await hintTextOf("keeta-options-save-first")).toBe("Save the group first, then add its options.");
        expect(screen.getByTestId("keeta-group-save").textContent).toBe("Create");

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect((await screen.findByTestId("keeta-group-created")).textContent).toBe("The group is saved. Add its options below.");
        expect(screen.getByTestId("keeta-group-sheet").textContent).toContain("Edit choice group");
        expect(mockCreateGroup).toHaveBeenCalledWith({ name: "Sauce choice", nameAr: "اختيار الصوص", minNumber: 1, maxNumber: 1, repeatable: 0 });
        expect(screen.getByTestId("keeta-group-empty-required").textContent).toBe(
            "This group is required but has no options yet. Send to Keeta will stop until it has one."
        );
        expect(screen.getByTestId("keeta-option-add")).toBeTruthy();
        expect(screen.getByTestId("keeta-group-delete")).toBeTruthy();
        await waitFor(() => expect(mockGroups).toHaveBeenCalledTimes(2));
    });

    it("sends one request for a double click on Create", async () => {
        let answer: (detail: KeetaGroupDetailTO) => void = () => undefined;
        mockCreateGroup.mockImplementation(() => new Promise(resolve => {
            answer = resolve;
        }));
        await fillNewGroup();

        fireEvent.click(screen.getByTestId("keeta-group-save"));
        fireEvent.click(screen.getByTestId("keeta-group-save"));
        await act(async () => answer(CREATED));

        expect(mockCreateGroup).toHaveBeenCalledTimes(1);
    });

    it("creates an optional group from a minimum of 0 and an empty maximum, with no empty-required warning", async () => {
        const optional = makeGroup({ ...SAUCE, id: 42, code: "grp-42", name: "Dips", nameAr: "صلصات", displayName: "Dips", displayNameAr: "صلصات", minNumber: 0, maxNumber: null, optionCount: 0, productCount: 0 });
        mockCreateGroup.mockResolvedValue(makeGroupDetail({ group: optional, options: [] }));
        render(<Harness />);
        await screen.findByTestId("keeta-group-row-41");
        fireEvent.click(screen.getByTestId("keeta-group-add"));
        expect(await hintTextOf("keeta-group-min-hint")).toBe(
            "A minimum of 1 or more makes the group required: the customer must choose. 0 makes it optional."
        );
        type("keeta-group-name", "Dips");
        type("keeta-group-name-ar", "صلصات");
        type("keeta-group-min", "0");
        type("keeta-group-max", "");

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await screen.findByTestId("keeta-group-created");
        expect(mockCreateGroup).toHaveBeenCalledWith({ name: "Dips", nameAr: "صلصات", minNumber: 0, maxNumber: null, repeatable: 0 });
        expect(screen.queryByTestId("keeta-group-empty-required")).toBeNull();
    });

    it("shows a 422 on Create word for word, stays on the new group and reads nothing again", async () => {
        const message = "The minimum (2) cannot be more than the maximum (1)";
        mockCreateGroup.mockRejectedValue(new KeetaApiError(message, 422));
        await fillNewGroup();
        type("keeta-group-min", "2");

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect((await screen.findByTestId("keeta-group-error")).textContent).toBe(message);
        expect(screen.queryByTestId("keeta-group-created")).toBeNull();
        expect(screen.getByTestId("keeta-options-save-first")).toBeTruthy();
        expect(screen.getByTestId("keeta-group-save").textContent).toBe("Create");
        expect(screen.getByTestId("keeta-group-save").hasAttribute("disabled")).toBe(false);
        expect(mockGroups).toHaveBeenCalledTimes(1);
    });

    it("refuses a blank name on the first Create and sends nothing", async () => {
        render(<Harness />);
        await screen.findByTestId("keeta-group-row-41");
        fireEvent.click(screen.getByTestId("keeta-group-add"));

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect(within(screen.getByTestId("keeta-group-sheet")).getByText("Required")).toBeTruthy();
        expect(mockCreateGroup).not.toHaveBeenCalled();
    });
});

describe("GroupList: deleting a group", () => {
    async function askDelete(): Promise<void> {
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-open-41"));
        await screen.findByTestId("keeta-group-form");
        fireEvent.click(screen.getByTestId("keeta-group-delete"));
        await screen.findByTestId("keeta-group-delete-sheet-confirm");
    }

    it("reads what uses it, asks, deletes, closes both sheets and reads the list again", async () => {
        mockUsage.mockResolvedValue(makeUsage({ groupId: 41, products: [{ id: 12, code: "spu-12", displayName: "Margherita Medium" }], options: [] }));
        mockDeleteGroup.mockResolvedValue(undefined);
        await askDelete();

        expect(mockUsage).toHaveBeenCalledWith(41);
        expect(screen.getByTestId("keeta-group-delete-sheet").textContent).toContain(
            "Products using it: 1. Options opening it: 0. Deleting “Sauce choice” removes it from all of them, and it leaves the Keeta menu at the next send."
        );
        expect(screen.getByTestId("keeta-group-delete-sheet").textContent).not.toContain("built from your menu");
        fireEvent.click(screen.getByTestId("keeta-group-delete-sheet-confirm"));

        await waitFor(() => expect(mockDeleteGroup).toHaveBeenCalledWith(41));
        await waitFor(() => expect(screen.queryByTestId("keeta-group-sheet")).toBeNull());
        expect(screen.queryByTestId("keeta-group-delete-sheet")).toBeNull();
        await waitFor(() => expect(mockGroups).toHaveBeenCalledTimes(2));
    });

    it("deletes a built-in group, warning that it will not come back by itself", async () => {
        mockUsage.mockResolvedValue(makeUsage({ groupId: 7, products: [{ id: 12, code: "spu-12", displayName: "Margherita Medium" }], options: [] }));
        mockGroup.mockResolvedValue(makeGroupDetail({ group: REMOVE, options: [] }));
        mockDeleteGroup.mockResolvedValue(undefined);
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-open-7"));
        fireEvent.click(await screen.findByTestId("keeta-group-delete"));
        await screen.findByTestId("keeta-group-delete-sheet-confirm");

        expect(screen.getByTestId("keeta-group-delete-sheet").textContent).toContain(
            "it leaves the Keeta menu at the next send. It was built from your menu and will not come back by itself."
        );
        fireEvent.click(screen.getByTestId("keeta-group-delete-sheet-confirm"));

        await waitFor(() => expect(mockDeleteGroup).toHaveBeenCalledWith(7));
    });

    it("keeps the confirm open with the server's words when the delete is refused", async () => {
        const message = "This change conflicts with another edit; reload and try again";
        mockUsage.mockResolvedValue(makeUsage({ groupId: 41, products: [], options: [] }));
        mockDeleteGroup.mockRejectedValue(new KeetaApiError(message, 409));
        await askDelete();
        expect(screen.getByTestId("keeta-group-delete-sheet").textContent).toContain("Nothing uses “Sauce choice”. It leaves the Keeta menu at the next send.");

        fireEvent.click(screen.getByTestId("keeta-group-delete-sheet-confirm"));

        expect((await screen.findByTestId("keeta-group-delete-sheet-error")).textContent).toBe(message);
        expect(screen.getByTestId("keeta-group-delete-sheet-confirm")).toBeTruthy();
        expect(screen.getByTestId("keeta-group-sheet")).toBeTruthy();
    });

    it("shows why it could not check what uses the group, and asks nothing", async () => {
        mockUsage.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-open-41"));
        await screen.findByTestId("keeta-group-form");

        fireEvent.click(screen.getByTestId("keeta-group-delete"));

        expect((await screen.findByTestId("keeta-group-error")).textContent).toBe("Could not check what uses this group: Access Denied");
        expect(screen.queryByTestId("keeta-group-delete-sheet")).toBeNull();
        expect(mockDeleteGroup).not.toHaveBeenCalled();
    });
});
