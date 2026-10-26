import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaGroupManager } from "./KeetaGroupManager";
import { useKeetaCatalog } from "../../hooks/useKeetaCatalog";
import {
    createKeetaGroup,
    createKeetaOption,
    deleteKeetaGroup,
    deleteKeetaOption,
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaGroupUsage,
    fetchKeetaProducts,
    fetchKeetaSources,
    reorderKeetaOptions,
    updateKeetaGroup,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaOptionTO } from "../../types";
import { makeGroup, makeSources } from "../../keetaCatalogFixtures.testutil";
import { makeGroupDetail, makeOption, makeUsage } from "../../keetaGroupFixtures.testutil";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";

jest.mock("../../../../../shared/api/keeta");

installPointerEvents();

const mockCategories = jest.mocked(fetchKeetaCategories);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockGroups = jest.mocked(fetchKeetaGroups);
const mockSources = jest.mocked(fetchKeetaSources);
const mockGroup = jest.mocked(fetchKeetaGroup);
const mockCreateGroup = jest.mocked(createKeetaGroup);
const mockCreateOption = jest.mocked(createKeetaOption);
const mockUpdateGroup = jest.mocked(updateKeetaGroup);
const mockUsage = jest.mocked(fetchKeetaGroupUsage);
const mockDeleteGroup = jest.mocked(deleteKeetaGroup);
const mockDeleteOption = jest.mocked(deleteKeetaOption);
const mockReorderOptions = jest.mocked(reorderKeetaOptions);

const EXTRAS = makeGroup({
    id: 21,
    code: "grp-21",
    role: "EXTRAS_M",
    name: "Extras",
    displayName: "Extras",
    minNumber: 0,
    maxNumber: null,
    optionCount: 3,
    productCount: 2,
    nestingOptionCount: 1,
});
const DOUGH = makeGroup({
    id: 22,
    code: "grp-22",
    role: "DOUGH",
    name: null,
    displayName: "Choose your dough",
    displayNameAr: "اختر عجينتك",
    minNumber: 1,
    maxNumber: 1,
    optionCount: 2,
    productCount: 5,
    nestingOptionCount: 0,
});

function Harness(): React.JSX.Element {
    const catalog = useKeetaCatalog();
    return <KeetaGroupManager catalog={catalog} />;
}

async function openGroup(id = 21): Promise<void> {
    render(<Harness />);
    fireEvent.click(await screen.findByTestId(`keeta-group-open-${id}`));
    await screen.findByTestId("keeta-group-form");
}

function input(testId: string): HTMLInputElement {
    return screen.getByTestId(testId) as HTMLInputElement;
}

function type(testId: string, value: string): void {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function optionNames(): string[] {
    return screen.getAllByTestId(/^keeta-option-row-\d+$/).map(row => row.textContent ?? "");
}

// The three options as they stand on screen: 50 px tall, with the list's 8 px gap between them.
const OPTION_PITCH = 58;
const OPTION_BOXES = {
    "keeta-option-row-90": { top: 0, height: 50 },
    "keeta-option-row-91": { top: OPTION_PITCH, height: 50 },
    "keeta-option-row-92": { top: 2 * OPTION_PITCH, height: 50 },
};
// Where a press lands; only how far the pointer travels from there decides the drop.
const PRESS_Y = 25;

function optionHandle(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`keeta-option-${id}-handle`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`The handle of option ${id} is not a button`);
    return element;
}

/** One whole drag of an option's handle: `distance` px down, or up when negative. */
function dragOptionHandle(id: number, distance: number): void {
    dragBy(optionHandle(id), PRESS_Y, PRESS_Y + distance);
}

/** How many inline style declarations each option row carries: none unless a drag left something behind. */
function optionRowStyleCounts(): number[] {
    return screen.getAllByTestId(/^keeta-option-row-\d+$/).map(row => row.style.length);
}

/** The handles stay locked while a reorder is open, so they open again once it has been answered. */
async function reorderAnswered(): Promise<void> {
    await waitFor(() => expect(optionHandle(90).disabled).toBe(false));
}

interface HeldReorder {
    answer: (options: KeetaOptionTO[]) => void;
    refuse: (failure: unknown) => void;
}

/** Makes a reorder wait until the test answers or refuses it. */
function holdReorder(): HeldReorder {
    const held: HeldReorder = { answer: () => undefined, refuse: () => undefined };
    mockReorderOptions.mockImplementation(() => new Promise<KeetaOptionTO[]>((resolve, reject) => {
        held.answer = resolve;
        held.refuse = reject;
    }));
    return held;
}

beforeEach(() => {
    mockCategories.mockResolvedValue([]);
    mockProducts.mockResolvedValue([]);
    mockGroups.mockResolvedValue([EXTRAS, DOUGH]);
    mockSources.mockResolvedValue(makeSources());
    mockGroup.mockResolvedValue(makeGroupDetail({ group: EXTRAS }));
    stubPointerCapture();
    mockBoxes(OPTION_BOXES);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("KeetaGroupManager: the list", () => {
    it("shows each group with its role, size rule, option count and how many things use it", async () => {
        render(<Harness />);

        const extras = await screen.findByTestId("keeta-group-open-21");
        const dough = screen.getByTestId("keeta-group-open-22");

        expect(extras.textContent).toContain("Extras");
        expect(extras.textContent).toContain("Extras, medium");
        expect(extras.textContent).toContain("Choose any number");
        expect(extras.textContent).toContain("Options: 3");
        expect(extras.textContent).toContain("Used by: 3");
        expect(dough.textContent).toContain("Choose your dough");
        expect(dough.textContent).toContain("اختر عجينتك");
        expect(dough.textContent).toContain("Choose exactly 1");
        expect(dough.textContent).toContain("Used by: 5");
    });

    it("shows a load failure with a retry that reads the groups again", async () => {
        mockGroups.mockRejectedValueOnce(new KeetaApiError("Access Denied", 403));
        render(<Harness />);

        const alert = await screen.findByTestId("keeta-groups-error");
        expect(alert.textContent).toContain("Access Denied");
        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

        await screen.findByTestId("keeta-group-row-21");
        expect(mockGroups).toHaveBeenCalledTimes(2);
    });

    it("opens a group on its own detail, with its options in order", async () => {
        await openGroup();

        expect(mockGroup).toHaveBeenCalledWith(21);
        expect(input("keeta-group-name").value).toBe("Extras");
        expect(optionNames()).toEqual([
            expect.stringContaining("Mushrooms"),
            expect.stringContaining("Olives"),
            expect.stringContaining("Chili flakes"),
        ]);
    });

    it("shows why a group cannot be opened when its detail cannot be read", async () => {
        mockGroup.mockRejectedValue(new KeetaApiError("Choice group 21 not found", 404));
        render(<Harness />);

        fireEvent.click(await screen.findByTestId("keeta-group-open-21"));

        expect((await screen.findByTestId("keeta-group-load-error")).textContent).toContain("Choice group 21 not found");
        // A 404 means the list is out of date too, so it is read again.
        await waitFor(() => expect(mockGroups).toHaveBeenCalledTimes(2));
    });
});

describe("KeetaGroupManager: adding a group", () => {
    const SAUCES = makeGroup({
        id: 30,
        code: "grp-30",
        role: "CUSTOM",
        name: "Sauces",
        displayName: "Sauces",
        minNumber: 1,
        maxNumber: 2,
        repeatable: 1,
        optionCount: 0,
        productCount: 0,
    });

    it("creates a custom group from the typed name and rules, lists it, and stays open for its options", async () => {
        mockCreateGroup.mockResolvedValue(makeGroupDetail({ group: SAUCES, options: [] }));
        mockGroups.mockResolvedValueOnce([EXTRAS, DOUGH]).mockResolvedValue([EXTRAS, DOUGH, SAUCES]);
        render(<Harness />);
        await screen.findByTestId("keeta-group-row-21");

        fireEvent.click(screen.getByTestId("keeta-group-add"));
        type("keeta-group-name", "  Sauces ");
        type("keeta-group-min", "1");
        type("keeta-group-max", "2");
        fireEvent.click(screen.getByRole("switch", { name: "A customer can pick the same option more than once" }));
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await screen.findByTestId("keeta-group-row-30");
        expect(mockCreateGroup).toHaveBeenCalledWith({ name: "Sauces", nameAr: null, minNumber: 1, maxNumber: 2, repeatable: 1 });
        expect(screen.getByTestId("keeta-group-created")).toBeTruthy();
        expect(screen.getByTestId("keeta-option-add")).toBeTruthy();
        expect(screen.getByTestId("keeta-options-empty")).toBeTruthy();
    });

    it("tells the owner to save a new group before adding options", async () => {
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-add"));

        expect(await screen.findByTestId("keeta-options-save-first")).toBeTruthy();
        expect(screen.queryByTestId("keeta-option-add")).toBeNull();
        expect(screen.queryByTestId("keeta-group-delete")).toBeNull();
    });

    it("cannot save a new group without a name", async () => {
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-add"));

        const save = await screen.findByTestId("keeta-group-save");
        expect((save as HTMLButtonElement).disabled).toBe(true);
        type("keeta-group-name", "Sauces");
        expect((save as HTMLButtonElement).disabled).toBe(false);
    });

    it("shows the server's refusal of the size rules and keeps the sheet open", async () => {
        mockCreateGroup.mockRejectedValue(new KeetaApiError("The minimum (3) is more than the maximum (2)", 422));
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-add"));

        type("keeta-group-name", "Sauces");
        type("keeta-group-min", "3");
        type("keeta-group-max", "2");
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect((await screen.findByTestId("keeta-group-error")).textContent).toContain("The minimum (3) is more than the maximum (2)");
        expect(screen.getByTestId("keeta-group-sheet")).toBeTruthy();
        expect(screen.queryByTestId("keeta-group-created")).toBeNull();
    });

    it.each([
        ["keeta-group-min", "-1", "Enter a whole number, 0 or more."],
        ["keeta-group-min", "two", "Enter a whole number, 0 or more."],
        ["keeta-group-max", "0", "Enter a whole number, 1 or more, or leave it empty."],
        ["keeta-group-max", "1.5", "Enter a whole number, 1 or more, or leave it empty."],
    ])("refuses %s = %j before asking the server", async (field, value, message) => {
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-add"));

        type("keeta-group-name", "Sauces");
        type(field, value);

        expect(screen.getByTestId("keeta-group-form").textContent).toContain(message);
        expect((screen.getByTestId("keeta-group-save") as HTMLButtonElement).disabled).toBe(true);
        expect(mockCreateGroup).not.toHaveBeenCalled();
    });
});

describe("KeetaGroupManager: editing a group", () => {
    it("shows the standard wording of a seeded group as the placeholder and saves it with an empty name", async () => {
        mockGroup.mockResolvedValue(makeGroupDetail({ group: DOUGH, options: [] }));
        mockUpdateGroup.mockResolvedValue(makeGroupDetail({ group: DOUGH, options: [] }));
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-open-22"));
        await screen.findByTestId("keeta-group-form");

        expect(input("keeta-group-name").value).toBe("");
        expect(input("keeta-group-name").placeholder).toBe("Choose your dough");
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(mockUpdateGroup).toHaveBeenCalledWith(22, { name: null, nameAr: null, minNumber: 1, maxNumber: 1, repeatable: 0 }));
    });

    it("saves the changed rules with an empty maximum as no maximum, then closes the sheet", async () => {
        mockUpdateGroup.mockResolvedValue(makeGroupDetail({ group: { ...EXTRAS, minNumber: 1 } }));
        await openGroup();

        type("keeta-group-min", "1");
        type("keeta-group-max", "");
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(screen.queryByTestId("keeta-group-sheet")).toBeNull());
        expect(mockUpdateGroup).toHaveBeenCalledWith(21, { name: "Extras", nameAr: null, minNumber: 1, maxNumber: null, repeatable: 0 });
    });

    it("shows a 422 about the minimum and maximum and keeps the sheet open on the owner's input", async () => {
        mockUpdateGroup.mockRejectedValue(new KeetaApiError("The minimum (5) is more than the 3 options in the group", 422));
        await openGroup();

        type("keeta-group-min", "5");
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect((await screen.findByTestId("keeta-group-error")).textContent).toContain("The minimum (5) is more than the 3 options in the group");
        expect(input("keeta-group-min").value).toBe("5");
        expect(screen.getByTestId("keeta-group-sheet")).toBeTruthy();
    });

    it("shows the 404 of a group deleted under the open sheet and reads the group list again", async () => {
        mockUpdateGroup.mockRejectedValue(new KeetaApiError("Choice group 21 not found", 404));
        await openGroup();
        expect(mockGroups).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect((await screen.findByTestId("keeta-group-error")).textContent).toContain("Choice group 21 not found");
        await waitFor(() => expect(mockGroups).toHaveBeenCalledTimes(2));
    });
});

describe("KeetaGroupManager: deleting a group", () => {
    it("shows what uses the group first, and removes the row and closes the sheet once confirmed", async () => {
        mockUsage.mockResolvedValue(makeUsage());
        mockDeleteGroup.mockResolvedValue(undefined);
        mockGroups.mockResolvedValueOnce([EXTRAS, DOUGH]).mockResolvedValue([DOUGH]);
        await openGroup();

        fireEvent.click(screen.getByTestId("keeta-group-delete"));

        const confirm = await screen.findByTestId("keeta-group-delete-sheet");
        expect(confirm.textContent).toContain("Used by 2 product(s) and 1 option(s)");
        expect(mockUsage).toHaveBeenCalledWith(21);
        expect(mockDeleteGroup).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("keeta-group-delete-sheet-confirm"));

        await waitFor(() => expect(mockDeleteGroup).toHaveBeenCalledWith(21));
        await waitFor(() => expect(screen.queryByTestId("keeta-group-row-21")).toBeNull());
        expect(screen.getByTestId("keeta-group-row-22")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("keeta-group-sheet")).toBeNull());
    });

    it("says so when nothing uses the group", async () => {
        mockUsage.mockResolvedValue(makeUsage({ products: [], options: [] }));
        await openGroup();

        fireEvent.click(screen.getByTestId("keeta-group-delete"));

        expect((await screen.findByTestId("keeta-group-delete-sheet")).textContent).toContain("Nothing uses “Extras”");
    });

    it("deletes nothing when the owner backs out of the question", async () => {
        mockUsage.mockResolvedValue(makeUsage());
        await openGroup();
        fireEvent.click(screen.getByTestId("keeta-group-delete"));
        await screen.findByTestId("keeta-group-delete-sheet");

        fireEvent.click(screen.getByTestId("keeta-group-delete-sheet-cancel"));

        await waitFor(() => expect(screen.queryByTestId("keeta-group-delete-sheet")).toBeNull());
        expect(mockDeleteGroup).not.toHaveBeenCalled();
        expect(screen.getByTestId("keeta-group-row-21")).toBeTruthy();
    });

    it("shows a refused delete on the question and keeps the group", async () => {
        mockUsage.mockResolvedValue(makeUsage());
        mockDeleteGroup.mockRejectedValue(new KeetaApiError("Choice group 21 not found", 404));
        await openGroup();
        fireEvent.click(screen.getByTestId("keeta-group-delete"));
        await screen.findByTestId("keeta-group-delete-sheet");

        fireEvent.click(screen.getByTestId("keeta-group-delete-sheet-confirm"));

        expect((await screen.findByTestId("keeta-group-delete-sheet-error")).textContent).toContain("Choice group 21 not found");
        expect(screen.getByTestId("keeta-group-sheet")).toBeTruthy();
    });

    it("asks nothing and shows why when what uses the group cannot be read", async () => {
        mockUsage.mockRejectedValue(new KeetaApiError("Usage unavailable", 500));
        await openGroup();

        fireEvent.click(screen.getByTestId("keeta-group-delete"));

        expect((await screen.findByTestId("keeta-group-error")).textContent).toContain("Usage unavailable");
        expect(screen.queryByTestId("keeta-group-delete-sheet")).toBeNull();
        expect(mockDeleteGroup).not.toHaveBeenCalled();
    });
});

describe("KeetaGroupManager: the options of a group", () => {
    it("shows the price, source and relation of each option", async () => {
        mockGroup.mockResolvedValue(
            makeGroupDetail({
                group: EXTRAS,
                options: [
                    makeOption({ id: 90, displayName: "Mushrooms", keetaPrice: 0.5, sourceKind: "EXTRA" }),
                    makeOption({ id: 92, displayName: "Chili flakes", keetaPrice: null, sourceKind: null, sourceId: null }),
                    makeOption({ id: 93, displayName: "Choose your pizza", sourceKind: "MENU_ITEM", relatedProductId: 11, relatedKind: "SKU", relatedProductName: "Pepperoni Medium" }),
                    makeOption({
                        id: 94,
                        displayName: "Dips",
                        sourceKind: "TOPPING",
                        nestedGroups: [
                            { groupId: 22, code: "grp-22", displayName: "Dough", sequence: 10 },
                            { groupId: 23, code: "grp-23", displayName: "Cheese", sequence: 20 },
                        ],
                    }),
                ],
            })
        );
        await openGroup();

        expect(screen.getByTestId("keeta-option-price-90").textContent).toBe("BD 0.50");
        expect(screen.getByTestId("keeta-option-row-90").textContent).toContain("Extra");
        expect(screen.getByTestId("keeta-option-no-price-92").textContent).toBe("No Keeta price");
        expect(screen.getByTestId("keeta-option-row-92").textContent).toContain("Free option");
        expect(screen.getByTestId("keeta-option-related-93").textContent).toBe("Bound to Pepperoni Medium (SKU)");
        expect(screen.getByTestId("keeta-option-nested-94").textContent).toBe("Opens 2 groups");
    });

    it("moves an option down with the whole id list when its handle is dragged past the next one, and shows the order the server answers with", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        const [first, second, third] = detail.options;
        mockReorderOptions.mockResolvedValue([second, first, third]);
        await openGroup();

        dragOptionHandle(90, OPTION_PITCH);

        await waitFor(() => expect(optionNames()[0]).toContain("Olives"));
        expect(mockReorderOptions).toHaveBeenCalledTimes(1);
        expect(mockReorderOptions).toHaveBeenCalledWith(21, [91, 90, 92]);
        await reorderAnswered();
    });

    it("shows a refused reorder and reads the real order when the list was out of date", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        const [first, second, third] = detail.options;
        mockReorderOptions.mockRejectedValue(new KeetaApiError("The list is out of date; reload and try again", 409));
        mockGroup.mockResolvedValueOnce(detail).mockResolvedValue({ ...detail, options: [third, first, second] });
        await openGroup();

        fireEvent.keyDown(optionHandle(90), { key: "ArrowDown" });

        expect((await screen.findByTestId("keeta-options-error")).textContent).toContain("The list is out of date");
        await waitFor(() => expect(optionNames()[0]).toContain("Chili flakes"));
        expect(optionHandle(90).disabled).toBe(false);
    });

    it("deletes an option once confirmed and reads the group again", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        mockDeleteOption.mockResolvedValue(undefined);
        mockGroup.mockResolvedValueOnce(detail).mockResolvedValue({ ...detail, group: { ...EXTRAS, optionCount: 2 }, options: detail.options.slice(1) });
        await openGroup();

        fireEvent.click(screen.getByTestId("keeta-option-delete-90"));
        fireEvent.click(await screen.findByTestId("keeta-option-delete-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("keeta-option-row-90")).toBeNull());
        expect(mockDeleteOption).toHaveBeenCalledWith(90);
        expect(screen.getByTestId("keeta-option-row-91")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("keeta-option-delete-sheet")).toBeNull());
    });

    it("shows the 409 of an option that would leave the group too small and keeps the option", async () => {
        mockDeleteOption.mockRejectedValue(
            new KeetaApiError("Group 'Extras' needs at least 3 options; lower the minimum first", 409)
        );
        await openGroup();

        fireEvent.click(screen.getByTestId("keeta-option-delete-90"));
        fireEvent.click(await screen.findByTestId("keeta-option-delete-sheet-confirm"));

        expect((await screen.findByTestId("keeta-option-delete-sheet-error")).textContent).toContain(
            "Group 'Extras' needs at least 3 options; lower the minimum first"
        );
        expect(screen.getByTestId("keeta-option-row-90")).toBeTruthy();
        expect(mockGroup).toHaveBeenCalledTimes(1);
    });

    it("opens the option sheet on the option that was clicked, and on a blank one for Add", async () => {
        await openGroup();

        fireEvent.click(screen.getByTestId("keeta-option-edit-91"));
        expect((await screen.findByTestId("keeta-option-sheet")).textContent).toContain("Edit option");
        fireEvent.click(screen.getByTestId("keeta-option-cancel"));
        await waitFor(() => expect(screen.queryByTestId("keeta-option-sheet")).toBeNull());
        fireEvent.click(screen.getByTestId("keeta-option-add"));

        expect((await screen.findByTestId("keeta-option-sheet")).textContent).toContain("Add option");
    });
});

describe("KeetaGroupManager: the size rule of each group", () => {
    it.each([
        ["a minimum and no maximum", { minNumber: 2, maxNumber: null }, "Choose at least 2"],
        ["no minimum and a maximum", { minNumber: 0, maxNumber: 3 }, "Choose up to 3"],
        ["a minimum below a maximum", { minNumber: 1, maxNumber: 3 }, "Choose 1 to 3"],
    ])("says %s in words", async (_name, rule, wording) => {
        mockGroups.mockResolvedValue([makeGroup({ id: 41, code: "grp-41", displayName: "Sides", ...rule })]);
        render(<Harness />);

        const row = await screen.findByTestId("keeta-group-open-41");

        expect(row.textContent).toContain(wording);
    });
});

describe("KeetaGroupManager: the fields of a group", () => {
    it("explains that an empty maximum means as many as there are options", async () => {
        await openGroup();

        expect(input("keeta-group-max").value).toBe("");
        expect(input("keeta-group-max").placeholder).toBe("Number of options");
        expect(screen.getByTestId("keeta-group-form").textContent).toContain("Empty means as many as there are options.");
    });

    it("shows the standard Arabic wording of a seeded group as the placeholder of the Arabic name", async () => {
        mockGroup.mockResolvedValue(makeGroupDetail({ group: DOUGH, options: [] }));
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-open-22"));
        await screen.findByTestId("keeta-group-form");

        expect(input("keeta-group-name-ar").value).toBe("");
        expect(input("keeta-group-name-ar").placeholder).toBe("اختر عجينتك");
        expect(input("keeta-group-name-ar").getAttribute("dir")).toBe("rtl");
    });

    it("opens a repeatable group with the switch on and saves it as repeatable", async () => {
        const repeatable = { ...EXTRAS, repeatable: 1 };
        mockGroup.mockResolvedValue(makeGroupDetail({ group: repeatable }));
        mockUpdateGroup.mockResolvedValue(makeGroupDetail({ group: repeatable }));
        await openGroup();

        const toggle = screen.getByRole("switch", { name: "A customer can pick the same option more than once" }) as HTMLInputElement;
        expect(toggle.checked).toBe(true);
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(mockUpdateGroup).toHaveBeenCalledWith(21, expect.objectContaining({ repeatable: 1 })));
    });
});

describe("KeetaGroupManager: the groups list follows the options", () => {
    function optionTotalOfGroup21(): string {
        return screen.getByTestId("keeta-group-open-21").textContent ?? "";
    }

    it("shows the new option count in the list once an option is deleted", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        mockDeleteOption.mockResolvedValue(undefined);
        mockGroup.mockResolvedValueOnce(detail).mockResolvedValue({ ...detail, options: detail.options.slice(1) });
        mockGroups.mockResolvedValueOnce([EXTRAS, DOUGH]).mockResolvedValue([{ ...EXTRAS, optionCount: 2 }, DOUGH]);
        await openGroup();
        expect(optionTotalOfGroup21()).toContain("Options: 3");

        fireEvent.click(screen.getByTestId("keeta-option-delete-90"));
        fireEvent.click(await screen.findByTestId("keeta-option-delete-sheet-confirm"));

        await waitFor(() => expect(optionTotalOfGroup21()).toContain("Options: 2"));
    });

    it("shows the new option count in the list once an option is added", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        const added = makeOption({ id: 95, code: "opt-95", sourceKind: null, sourceId: null, name: "Ranch", displayName: "Ranch", keetaPrice: null, sequence: 40 });
        mockCreateOption.mockResolvedValue(added);
        mockGroup.mockResolvedValueOnce(detail).mockResolvedValue({ ...detail, options: [...detail.options, added] });
        mockGroups.mockResolvedValueOnce([EXTRAS, DOUGH]).mockResolvedValue([{ ...EXTRAS, optionCount: 4 }, DOUGH]);
        await openGroup();

        fireEvent.click(screen.getByTestId("keeta-option-add"));
        fireEvent.change(await screen.findByTestId("keeta-option-name"), { target: { value: "Ranch" } });
        fireEvent.click(screen.getByTestId("keeta-option-save"));

        await waitFor(() => expect(optionTotalOfGroup21()).toContain("Options: 4"));
        expect(mockCreateOption).toHaveBeenCalledWith(21, { name: "Ranch", nameAr: null, keetaPrice: null, source: null });
        await waitFor(() => expect(screen.getByTestId("keeta-option-row-95")).toBeTruthy());
    });

    it("shows the new group in the list once a group is created", async () => {
        const created = makeGroup({ id: 30, code: "grp-30", role: "CUSTOM", name: "Sauces", displayName: "Sauces", optionCount: 0, productCount: 0 });
        mockCreateGroup.mockResolvedValue(makeGroupDetail({ group: created, options: [] }));
        mockGroups.mockResolvedValueOnce([EXTRAS, DOUGH]).mockResolvedValue([EXTRAS, DOUGH, created]);
        render(<Harness />);
        fireEvent.click(await screen.findByTestId("keeta-group-add"));

        fireEvent.change(await screen.findByTestId("keeta-group-name"), { target: { value: "Sauces" } });
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect((await screen.findByTestId("keeta-group-open-30")).textContent).toContain("Options: 0");
    });
});

describe("KeetaGroupManager: moving an option", () => {
    it("sends nothing for an arrow key that points off either end of the list", async () => {
        await openGroup();

        fireEvent.keyDown(optionHandle(90), { key: "ArrowUp" });
        fireEvent.keyDown(optionHandle(92), { key: "ArrowDown" });

        expect(mockReorderOptions).not.toHaveBeenCalled();
    });

    it("moves the last option up with the whole id list", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        const [first, second, third] = detail.options;
        mockReorderOptions.mockResolvedValue([first, third, second]);
        await openGroup();

        fireEvent.keyDown(optionHandle(92), { key: "ArrowUp" });

        await waitFor(() => expect(optionNames()[1]).toContain("Chili flakes"));
        expect(mockReorderOptions).toHaveBeenCalledTimes(1);
        expect(mockReorderOptions).toHaveBeenCalledWith(21, [90, 92, 91]);
        await reorderAnswered();
    });

    it("sends the ids of the options it did not touch too when one is dragged several places up", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        const [first, second, third] = detail.options;
        mockReorderOptions.mockResolvedValue([third, first, second]);
        await openGroup();

        dragOptionHandle(92, -2 * OPTION_PITCH);

        expect(mockReorderOptions).toHaveBeenCalledTimes(1);
        expect(mockReorderOptions).toHaveBeenCalledWith(21, [92, 90, 91]);
        await waitFor(() => expect(optionNames()[0]).toContain("Chili flakes"));
        await reorderAnswered();
    });

    it("sends nothing when an option is dragged less than half way past the next one", async () => {
        await openGroup();

        dragOptionHandle(90, 20);

        expect(mockReorderOptions).not.toHaveBeenCalled();
        expect(optionNames()[0]).toContain("Mushrooms");
        expect(optionHandle(90).disabled).toBe(false);
    });

    it("locks the handle of a lone option, which has nowhere to go", async () => {
        mockGroup.mockResolvedValue(makeGroupDetail({ group: EXTRAS, options: [makeOption()] }));

        await openGroup();

        expect(optionHandle(90).disabled).toBe(true);
    });

    it("keeps the order that was asked for on screen, with every handle locked, until the server answers", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        const [first, second, third] = detail.options;
        const held = holdReorder();
        await openGroup();

        fireEvent.keyDown(optionHandle(90), { key: "ArrowDown" });

        expect(optionNames()[0]).toContain("Olives");
        for (const id of [90, 91, 92]) expect(optionHandle(id).disabled).toBe(true);
        // A second move while the first is open reaches nobody.
        fireEvent.keyDown(optionHandle(92), { key: "ArrowUp" });
        dragOptionHandle(92, -OPTION_PITCH);
        expect(mockReorderOptions).toHaveBeenCalledTimes(1);
        held.answer([second, first, third]);

        await reorderAnswered();
        expect(optionNames()[0]).toContain("Olives");
        expect(mockReorderOptions).toHaveBeenCalledTimes(1);
    });

    it("puts the old order back and shows the refusal when the server refuses the move", async () => {
        const held = holdReorder();
        await openGroup();

        dragOptionHandle(90, OPTION_PITCH);
        expect(optionNames()[0]).toContain("Olives");
        held.refuse(new KeetaApiError("The ids are not the options of the group", 422));

        expect((await screen.findByTestId("keeta-options-error")).textContent).toContain("The ids are not the options of the group");
        expect(optionNames()[0]).toContain("Mushrooms");
        expect(optionHandle(90).disabled).toBe(false);
    });

    it("clears an earlier refusal as the next move starts", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        const [first, second, third] = detail.options;
        mockReorderOptions
            .mockRejectedValueOnce(new KeetaApiError("The ids are not the options of the group", 422))
            .mockResolvedValue([second, first, third]);
        await openGroup();
        fireEvent.keyDown(optionHandle(90), { key: "ArrowDown" });
        await screen.findByTestId("keeta-options-error");

        fireEvent.keyDown(optionHandle(90), { key: "ArrowDown" });

        expect(screen.queryByTestId("keeta-options-error")).toBeNull();
        await reorderAnswered();
        expect(mockReorderOptions).toHaveBeenCalledTimes(2);
    });

    it("gives focus back to the handle of the option an arrow key moved, so the key can be pressed again", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        const [first, second, third] = detail.options;
        mockReorderOptions.mockResolvedValue([second, first, third]);
        await openGroup();
        act(() => optionHandle(90).focus());

        fireEvent.keyDown(optionHandle(90), { key: "ArrowDown" });
        // A browser drops focus from a button that is disabled meanwhile, or that React moved.
        act(() => optionHandle(90).blur());
        await reorderAnswered();

        expect(optionHandle(90).matches(":focus")).toBe(true);
    });

    it("shows the generic failure wording when the move fails with no message of its own", async () => {
        const held = holdReorder();
        await openGroup();

        dragOptionHandle(90, OPTION_PITCH);
        held.refuse(new Error(""));

        expect((await screen.findByTestId("keeta-options-error")).textContent).toContain("Request failed");
        expect(optionNames()[0]).toContain("Mushrooms");
    });

    it("leaves no drag styling on the rows while a move is open, nor after it was refused", async () => {
        const held = holdReorder();
        await openGroup();

        dragOptionHandle(90, OPTION_PITCH);
        expect(optionNames()[0]).toContain("Olives");
        expect(optionRowStyleCounts()).toEqual([0, 0, 0]);
        held.refuse(new KeetaApiError("The ids are not the options of the group", 422));
        await screen.findByTestId("keeta-options-error");

        expect(optionNames()[0]).toContain("Mushrooms");
        expect(optionRowStyleCounts()).toEqual([0, 0, 0]);
    });

    it("names the handle of an option that has no display name after its code", async () => {
        mockGroup.mockResolvedValue(
            makeGroupDetail({
                group: EXTRAS,
                options: [
                    makeOption({ id: 90, code: "opt-90", name: null, displayName: null }),
                    makeOption({ id: 91, code: "opt-91", displayName: "Olives" }),
                ],
            })
        );

        await openGroup();

        expect(optionHandle(90).getAttribute("aria-label")).toBe("Move opt-90: drag, or use the arrow keys");
    });

    it("has no up or down arrows any more", async () => {
        await openGroup();

        for (const id of [90, 91, 92]) {
            expect(screen.queryByTestId(`keeta-option-${id}-up`)).toBeNull();
            expect(screen.queryByTestId(`keeta-option-${id}-down`)).toBeNull();
        }
        expect(screen.queryByRole("button", { name: "Move Mushrooms up" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Move Mushrooms down" })).toBeNull();
    });

    it("names each handle after its option", async () => {
        await openGroup();

        expect(screen.getByRole("button", { name: "Move Mushrooms: drag, or use the arrow keys" })).toBe(optionHandle(90));
        expect(screen.getByRole("button", { name: "Move Chili flakes: drag, or use the arrow keys" })).toBe(optionHandle(92));
    });

    it("keeps the handle where the arrows were: before Edit and Delete", async () => {
        await openGroup();

        const buttons = within(screen.getByTestId("keeta-option-row-90")).getAllByRole("button");

        expect(buttons.map(button => button.getAttribute("data-testid"))).toEqual([
            "keeta-option-90-handle",
            "keeta-option-edit-90",
            "keeta-option-delete-90",
        ]);
    });

    it("opens the option sheet from Edit, and not from a drag of the handle", async () => {
        const detail = makeGroupDetail({ group: EXTRAS });
        const [first, second, third] = detail.options;
        mockReorderOptions.mockResolvedValue([second, first, third]);
        await openGroup();

        dragOptionHandle(90, OPTION_PITCH);
        // The click a browser sends once the pointer is released over the handle.
        fireEvent.click(optionHandle(90));
        await reorderAnswered();

        expect(screen.queryByTestId("keeta-option-sheet")).toBeNull();
        fireEvent.click(screen.getByTestId("keeta-option-edit-91"));
        expect((await screen.findByTestId("keeta-option-sheet")).textContent).toContain("Edit option");
    });
});
