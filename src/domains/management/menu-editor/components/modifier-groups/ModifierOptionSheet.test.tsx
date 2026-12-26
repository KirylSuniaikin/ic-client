import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import {
    archiveModifierOption,
    createModifierOption,
    fetchModifierTargets,
    previewModifierOptionArchive,
    previewModifierOptionUpdate,
    restoreModifierOption,
    translateToArabic,
    updateModifierOption,
} from "../../../../../shared/api/modifierGroups";
import { previewStaffOptionAvailability, saveStaffOptionAvailability } from "../../../../../shared/api/staffModifiers";
import { clearMatchMedia, stubViewportWidth } from "../../../../../shared/hooks/stubMatchMedia.testutil";
import { makeStaffOptionResult } from "../../../config/modifierAvailabilityFixtures.testutil";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { MenuNoticeContext } from "../../context/MenuNoticeContext";
import type { MenuNotice } from "../../context/MenuNoticeContext";
import { CONVERTED_GROUPS, makeDryRun, makeItemsUnorderableWarning, makeModifierOption, makeModifierTargets, onePrice, perSizePrices } from "../../modifierGroupFixtures.testutil";
import type { ModifierOptionTO } from "../../modifierGroupTypes";
import { MenuAdminApiError } from "../../types";
import type { OptionGroupContext } from "../../utils/modifierOptionDraft";
import { ModifierOptionSheet } from "./ModifierOptionSheet";

jest.mock("../../../../../shared/api/modifierGroups");
jest.mock("../../../../../shared/api/staffModifiers");

const mockTargets = jest.mocked(fetchModifierTargets);
const mockPreviewStaff = jest.mocked(previewStaffOptionAvailability);
const mockSaveStaff = jest.mocked(saveStaffOptionAvailability);

const mockCreate = jest.mocked(createModifierOption);
const mockUpdate = jest.mocked(updateModifierOption);
const mockPreview = jest.mocked(previewModifierOptionUpdate);
const mockArchive = jest.mocked(archiveModifierOption);
const mockPreviewArchive = jest.mocked(previewModifierOptionArchive);
const mockRestore = jest.mocked(restoreModifierOption);
const mockTranslate = jest.mocked(translateToArabic);

const EXTRAS = CONVERTED_GROUPS[2];
const DOUGH = CONVERTED_GROUPS[0];
const SAUCES_CONTEXT: OptionGroupContext = {
    pricing: "ONE_PRICE",
    max: null,
    otherDefaults: 0,
    locked: { options: false, rule: false, pricing: true, archive: false },
    kind: "CHOICE",
};
const EXTRAS_CONTEXT: OptionGroupContext = { pricing: EXTRAS.pricing, max: EXTRAS.max, otherDefaults: 0, locked: EXTRAS.locked, kind: EXTRAS.kind };
const DOUGH_CONTEXT: OptionGroupContext = { pricing: DOUGH.pricing, max: DOUGH.max, otherDefaults: 0, locked: DOUGH.locked, kind: DOUGH.kind };

const CHEESE_RECIPE = [{ componentId: 7, componentName: "Cheese", unit: "GRAMS" as const, amounts: [{ size: "S" as const, amount: 10 }, { size: "M" as const, amount: 12.5 }, { size: "L" as const, amount: 15 }] }];
const JALAPENO = makeModifierOption({
    id: 301,
    groupId: EXTRAS.id,
    name: "Jalapeno",
    nameAr: "هلابينو",
    prices: perSizePrices({ S: 0.3, M: 0.4, L: 0.5 }, { S: 0.35, M: 0.45, L: 0.55 }),
    recipe: CHEESE_RECIPE,
    legacyExtraGroupId: 91,
});
const RANCH = makeModifierOption({ id: 601, name: "Ranch", nameAr: "رانش", prices: onePrice(0.5, 0.6) });
const THIN = makeModifierOption({ id: 11, groupId: DOUGH.id, name: "Thin", nameAr: "رقيقة", prices: onePrice(0), systemFlag: "THIN" });

interface RenderOptions {
    option?: ModifierOptionTO | null;
    context?: OptionGroupContext;
    groupId?: number;
}

function renderSheet({ option = null, context = SAUCES_CONTEXT, groupId = 60 }: RenderOptions = {}) {
    const onClose = jest.fn<void, []>();
    const onSaved = jest.fn<void, [ModifierOptionTO]>();
    const notices: MenuNotice[] = [];
    render(
        <MenuNoticeContext.Provider value={notice => void notices.push(notice)}>
            <ModifierOptionSheet open groupId={groupId} option={option} context={context} onSaved={onSaved} onClose={onClose} />
        </MenuNoticeContext.Provider>
    );
    return { onClose, onSaved, notices };
}

function input(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function change(testId: string, value: string): void {
    fireEvent.change(input(testId), { target: { value } });
}

function click(testId: string): void {
    fireEvent.click(screen.getByTestId(testId));
}

function isOn(testId: string): boolean {
    return input(testId).checked;
}

/** An existing option's name fields sit behind the pencil beside the title. */
function openNames(): void {
    click("menu-modifier-option-edit-name");
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

beforeEach(() => {
    mockPreview.mockResolvedValue(makeDryRun());
});

afterEach(() => {
    clearMatchMedia();
});

describe("ModifierOptionSheet: adding", () => {
    it("opens empty, with one price for a ONE_PRICE group", () => {
        renderSheet();

        expect(screen.getByText("Add option")).toBeTruthy();
        expect(input("menu-modifier-option-name").value).toBe("");
        expect(input("menu-modifier-option-price-single").value).toBe("");
        expect(screen.queryByTestId("menu-modifier-option-offered-S")).toBeNull();
        expect(isOn("menu-modifier-option-new")).toBe(false);
        expect(isOn("menu-modifier-option-default")).toBe(false);
        expect(screen.queryByTestId("menu-modifier-option-archive")).toBeNull();
    });

    it("opens with every size offered for a PER_SIZE group", () => {
        renderSheet({ context: EXTRAS_CONTEXT, groupId: EXTRAS.id });

        for (const size of ["S", "M", "L"]) expect(isOn(`menu-modifier-option-offered-${size}`)).toBe(true);
    });

    it("creates in the group with no dry run, shows the created notice, hands the option over and closes", async () => {
        const created = makeModifierOption({ id: 650, name: "Pesto", position: 90 });
        mockCreate.mockResolvedValue(created);
        const { onClose, onSaved, notices } = renderSheet();
        change("menu-modifier-option-name", "Pesto");
        change("menu-modifier-option-price-single", "0.5");

        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockPreview).not.toHaveBeenCalled();
        expect(mockCreate).toHaveBeenCalledWith(60, expect.objectContaining({ name: "Pesto", recipe: [] }));
        expect(onSaved).toHaveBeenCalledWith(created);
        expect(notices).toEqual([{ kind: "created", name: "Pesto", warnings: [] }]);
    });

    it("sends keetaPrice null when a new option's Keeta price is left empty", async () => {
        mockCreate.mockResolvedValue(RANCH);
        const { onClose } = renderSheet();
        change("menu-modifier-option-name", "Pesto");
        change("menu-modifier-option-price-single", "0.5");

        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate.mock.calls[0][1].prices).toEqual([{ size: null, price: 0.5, keetaPrice: null, offered: true }]);
    });

    it("fills the Arabic name from Translate and leaves it editable", async () => {
        mockTranslate.mockResolvedValue(["بيستو"]);
        renderSheet();
        change("menu-modifier-option-name", "Pesto");

        fireEvent.click(screen.getByRole("button", { name: "Translate" }));

        await waitFor(() => expect(input("menu-modifier-option-name-ar").value).toBe("بيستو"));
        expect(input("menu-modifier-option-name-ar").disabled).toBe(false);
        expect(input("menu-modifier-option-name-ar").getAttribute("dir")).toBe("rtl");
    });

    it("puts a taken name under the name field and keeps the sheet open", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An option named 'Ranch' already exists"));
        const { onClose } = renderSheet();
        change("menu-modifier-option-name", "Ranch");
        change("menu-modifier-option-price-single", "1");

        click("menu-modifier-option-save");

        await waitFor(() => expect(screen.getByText("An option named 'Ranch' already exists")).toBeTruthy());
        expect(onClose).not.toHaveBeenCalled();
        expect(input("menu-modifier-option-name").value).toBe("Ranch");
    });

    it.each([
        ["ARCHIVED", 409],
        ["BUILT_IN", 409],
        ["INVALID", 422],
    ] as const)("shows a %s refusal in the form alert and keeps the draft", async (code, status) => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(status, code, `refused: ${code}`));
        const { onClose } = renderSheet();
        change("menu-modifier-option-name", "Pesto");
        change("menu-modifier-option-price-single", "1");

        click("menu-modifier-option-save");

        expect((await screen.findByTestId("menu-modifier-option-error")).textContent).toBe(`refused: ${code}`);
        expect(input("menu-modifier-option-name").value).toBe("Pesto");
        expect(onClose).not.toHaveBeenCalled();
    });
});

describe("ModifierOptionSheet: validation", () => {
    it("shows 'Required' only after the first Save, and sends nothing", () => {
        renderSheet();
        expect(screen.queryByText("Required.")).toBeNull();

        click("menu-modifier-option-save");

        expect(screen.getAllByText("Required.").length).toBe(2);
        expect(textOf("menu-modifier-option-fix")).toBe("Fix the highlighted fields first.");
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it("blocks a name over 255 characters as it is typed", () => {
        renderSheet();

        change("menu-modifier-option-name", "x".repeat(256));

        expect(screen.getByText("Use at most 255 characters.")).toBeTruthy();
    });

    it.each([
        ["abc", "Enter a number, such as 3.5."],
        ["-1", "Cannot be below 0."],
        ["1.234", "Use at most 2 decimals."],
    ])("blocks the price %p with its message", (value, message) => {
        renderSheet();
        change("menu-modifier-option-name", "Pesto");

        change("menu-modifier-option-price-single", value);
        click("menu-modifier-option-save");

        expect(screen.getByText(message)).toBeTruthy();
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it("blocks a PER_SIZE option with no size offered", () => {
        renderSheet({ context: EXTRAS_CONTEXT, groupId: EXTRAS.id });
        change("menu-modifier-option-name", "Bacon");
        for (const size of ["S", "M", "L"]) {
            change(`menu-modifier-option-price-${size}`, "1");
            click(`menu-modifier-option-offered-${size}`);
        }

        click("menu-modifier-option-save");

        expect(textOf("menu-modifier-option-size-needed")).toBe("Offer at least one size.");
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it("blocks a default that would pass the group's max", () => {
        renderSheet({ context: { ...SAUCES_CONTEXT, max: 1, otherDefaults: 1 } });
        change("menu-modifier-option-name", "Pesto");
        change("menu-modifier-option-price-single", "1");

        click("menu-modifier-option-default");
        click("menu-modifier-option-save");

        expect(textOf("menu-modifier-option-default-error")).toBe("That would be more defaults than the group allows.");
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it("refuses to empty a stored Keeta price", () => {
        renderSheet({ option: RANCH });

        change("menu-modifier-option-keeta-single", "");
        click("menu-modifier-option-save");

        expect(screen.getByText("Required.")).toBeTruthy();
        expect(mockPreview).not.toHaveBeenCalled();
    });
});

describe("ModifierOptionSheet: editing an Extras option", () => {
    it("fills the form from the option", () => {
        renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });
        openNames();

        expect(within(screen.getByTestId("menu-modifier-option-sheet")).getByText("Jalapeno")).toBeTruthy();
        expect(input("menu-modifier-option-name").value).toBe("Jalapeno");
        expect(input("menu-modifier-option-name-ar").value).toBe("هلابينو");
        expect(input("menu-modifier-option-price-M").value).toBe("0.4");
        expect(input("menu-modifier-option-keeta-L").value).toBe("0.55");
    });

    it("dry-runs, then writes, with no confirm sheet on the quiet path", async () => {
        const saved = { ...JALAPENO, name: "Jalapeno 2" };
        mockUpdate.mockResolvedValue(saved);
        const { onClose, onSaved, notices } = renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });
        openNames();
        change("menu-modifier-option-name", "Jalapeno 2");

        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockPreview).toHaveBeenCalledWith(301, expect.objectContaining({ name: "Jalapeno 2" }));
        expect(mockUpdate).toHaveBeenCalledWith(301, expect.objectContaining({ name: "Jalapeno 2" }));
        expect(mockPreview.mock.invocationCallOrder[0]).toBeLessThan(mockUpdate.mock.invocationCallOrder[0]);
        expect(screen.queryByTestId("menu-modifier-option-warn-sheet")).toBeNull();
        expect(onSaved).toHaveBeenCalledWith(saved);
        expect(notices).toEqual([{ kind: "saved", name: "Jalapeno 2", warnings: [] }]);
    });

    it("sends the stored recipe back unchanged", async () => {
        mockUpdate.mockResolvedValue(JALAPENO);
        const { onClose } = renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });

        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].recipe).toEqual([
            { componentId: 7, amounts: [{ size: "S", amount: 10 }, { size: "M", amount: 12.5 }, { size: "L", amount: 15 }] },
        ]);
    });

    it("sends an un-offered size as offered false", async () => {
        mockUpdate.mockResolvedValue(JALAPENO);
        const { onClose } = renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });

        click("menu-modifier-option-offered-M");
        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].prices.map(price => price.offered)).toEqual([true, false, true]);
    });

    it("shows the server's sentence at a warning, writes only after Save anyway", async () => {
        mockPreview.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni", "Margherita"])]));
        mockUpdate.mockResolvedValue(JALAPENO);
        const { onClose } = renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });

        click("menu-modifier-option-save");

        expect(await screen.findByText("These items can no longer be ordered: Pepperoni, Margherita")).toBeTruthy();
        expect(mockUpdate).not.toHaveBeenCalled();
        click("menu-modifier-option-warn-sheet-confirm");
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    it("keeps the draft and writes nothing on Go back", async () => {
        mockPreview.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]));
        const { onClose } = renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });
        openNames();
        change("menu-modifier-option-name", "Jalapeno 2");

        click("menu-modifier-option-save");
        await screen.findByText("These items can no longer be ordered: Pepperoni");
        click("menu-modifier-option-warn-sheet-cancel");

        await waitFor(() => expect(screen.queryByTestId("menu-modifier-option-warn-sheet")).toBeNull());
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(input("menu-modifier-option-name").value).toBe("Jalapeno 2");
    });

    it("shows the refusal of the dry run on the form and writes nothing", async () => {
        mockPreview.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "Bad figure"));
        renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });

        click("menu-modifier-option-save");

        expect((await screen.findByTestId("menu-modifier-option-error")).textContent).toBe("Bad figure");
        expect(mockUpdate).not.toHaveBeenCalled();
    });
});

describe("ModifierOptionSheet: a manager's CHOICE option", () => {
    it("edits name, badge and default and sends them with the price", async () => {
        mockUpdate.mockResolvedValue(RANCH);
        const { onClose } = renderSheet({ option: RANCH });
        change("menu-modifier-option-price-single", "0.75");
        click("menu-modifier-option-new");
        click("menu-modifier-option-default");

        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({
            isNew: true,
            isDefault: true,
            prices: [{ size: null, price: 0.75, keetaPrice: 0.6, offered: true }],
        });
    });

    it("removes the stored photo with clearPhoto after the owner confirms", async () => {
        mockUpdate.mockResolvedValue(RANCH);
        const { onClose } = renderSheet({ option: { ...RANCH, photo: "https://example.com/ranch.jpg", photoId: 5 } });

        click("menu-modifier-option-photo-remove");
        fireEvent.click(await screen.findByTestId("menu-modifier-option-photo-delete-confirm-confirm"));
        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: true });
    });
});

describe("ModifierOptionSheet: a SYSTEM option", () => {
    it("lets only the names change, offers no archive, and says why", async () => {
        mockUpdate.mockResolvedValue({ ...THIN, name: "Thin crust" });
        const { onClose } = renderSheet({ option: THIN, context: DOUGH_CONTEXT, groupId: DOUGH.id });

        fireEvent.mouseOver(within(screen.getByTestId("menu-modifier-option-readonly-note")).getByRole("img", { name: "About Built-in" }));
        expect((await screen.findByRole("tooltip")).textContent).toBe("This is a built-in group: only its name, on/off, channels and where it applies can change.");
        expect(input("menu-modifier-option-name").disabled).toBe(false);
        expect(input("menu-modifier-option-name-ar").disabled).toBe(false);
        expect(input("menu-modifier-option-price-single").disabled).toBe(true);
        expect(input("menu-modifier-option-keeta-single").disabled).toBe(true);
        expect(input("menu-modifier-option-new").disabled).toBe(true);
        expect(input("menu-modifier-option-default").disabled).toBe(true);
        expect(screen.queryByTestId("menu-modifier-option-archive")).toBeNull();

        change("menu-modifier-option-name", "Thin crust");
        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate).toHaveBeenCalledWith(
            11,
            expect.objectContaining({ name: "Thin crust", isNew: false, isDefault: false, prices: [{ size: null, price: 0, keetaPrice: null, offered: true }] })
        );
    });
});

describe("ModifierOptionSheet: archive and restore", () => {
    it("dry-runs the archive first and words the server's warning into the message", async () => {
        mockPreviewArchive.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]));
        mockArchive.mockResolvedValue({ ...RANCH, archived: true });
        const { onClose, onSaved, notices } = renderSheet({ option: RANCH });

        click("menu-modifier-option-archive");

        const sheet = await screen.findByTestId("menu-modifier-option-archive-sheet");
        expect(sheet.textContent).toContain("Archive “Ranch”?");
        expect(sheet.textContent).toContain("These items can no longer be ordered: Pepperoni");
        expect(mockArchive).not.toHaveBeenCalled();
        click("menu-modifier-option-archive-sheet-confirm");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockPreviewArchive.mock.invocationCallOrder[0]).toBeLessThan(mockArchive.mock.invocationCallOrder[0]);
        expect(onSaved).toHaveBeenCalledWith({ ...RANCH, archived: true });
        expect(notices).toEqual([{ kind: "archived", name: "Ranch", warnings: [] }]);
    });

    it("opens no confirm when the archive dry run fails", async () => {
        mockPreviewArchive.mockRejectedValue(new MenuAdminApiError(409, "BUILT_IN", "Built-in"));
        renderSheet({ option: RANCH });

        click("menu-modifier-option-archive");

        expect((await screen.findByTestId("menu-modifier-option-error")).textContent).toBe("Built-in");
        expect(screen.queryByTestId("menu-modifier-option-archive-sheet")).toBeNull();
    });

    it("is read-only when archived, except Restore", () => {
        renderSheet({ option: { ...RANCH, archived: true } });
        openNames();

        expect(input("menu-modifier-option-name").disabled).toBe(true);
        expect(input("menu-modifier-option-price-single").disabled).toBe(true);
        expect(screen.queryByTestId("menu-modifier-option-save")).toBeNull();
        expect(screen.queryByTestId("menu-modifier-option-archive")).toBeNull();
        expect(screen.getByTestId("menu-modifier-option-restore").hasAttribute("disabled")).toBe(false);
    });

    it("shows NAME_TAKEN on the restore confirm sheet and keeps it open", async () => {
        mockRestore.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An option named 'Ranch' already exists"));
        const { onClose } = renderSheet({ option: { ...RANCH, archived: true } });

        click("menu-modifier-option-restore");
        click("menu-modifier-option-restore-sheet-confirm");

        await waitFor(() => expect(textOf("menu-modifier-option-restore-sheet")).toContain("An option named 'Ranch' already exists"));
        expect(onClose).not.toHaveBeenCalled();
    });

    it("restores with no dry run and closes", async () => {
        mockRestore.mockResolvedValue(RANCH);
        const { onClose, notices } = renderSheet({ option: { ...RANCH, archived: true } });

        click("menu-modifier-option-restore");
        click("menu-modifier-option-restore-sheet-confirm");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockPreviewArchive).not.toHaveBeenCalled();
        expect(notices).toEqual([{ kind: "restored", name: "Ranch", warnings: [] }]);
    });
});

describe("ModifierOptionSheet: the recipe", () => {
    it.each([360, 1280])("adds, edits and removes a recipe line at %i px and sends the whole recipe", async width => {
        stubViewportWidth(width);
        mockTargets.mockResolvedValue(makeModifierTargets());
        mockUpdate.mockResolvedValue(JALAPENO);
        const { onClose } = renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });
        expect(input("menu-modifier-option-recipe-amount-7-M").value).toBe("12.5");

        fireEvent.mouseDown(input("menu-modifier-option-recipe-add"));
        const popper = (await screen.findByRole("listbox")).closest(".MuiAutocomplete-popper");
        if (!(popper instanceof HTMLElement)) throw new Error("The ingredient popper is not rendered");
        expect(Number(getComputedStyle(popper).zIndex)).toBe(SHEET_Z_INDEX + 10);
        fireEvent.click(await screen.findByRole("option", { name: "Pepperoni" }));
        for (const [size, amount] of [["S", "1"], ["M", "2"], ["L", "3"]]) change(`menu-modifier-option-recipe-amount-2-${size}`, amount);
        change("menu-modifier-option-recipe-amount-7-S", "11");
        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockTargets).toHaveBeenCalledTimes(1);
        expect(mockUpdate.mock.calls[0][1].recipe).toEqual([
            { componentId: 7, amounts: [{ size: "S", amount: 11 }, { size: "M", amount: 12.5 }, { size: "L", amount: 15 }] },
            { componentId: 2, amounts: [{ size: "S", amount: 1 }, { size: "M", amount: 2 }, { size: "L", amount: 3 }] },
        ]);
    });

    it("sends [] after the last line is removed", async () => {
        mockUpdate.mockResolvedValue(JALAPENO);
        const { onClose } = renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });

        click("menu-modifier-option-recipe-remove-7");
        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].recipe).toEqual([]);
    });

    it.each([
        ["0", "Enter an amount above 0, with up to 4 decimals."],
        ["1.23456", "Enter an amount above 0, with up to 4 decimals."],
        ["", "Enter an amount for every size."],
    ])("blocks the save on the amount %p with its message", (amount, message) => {
        renderSheet({ option: JALAPENO, context: EXTRAS_CONTEXT, groupId: EXTRAS.id });

        change("menu-modifier-option-recipe-amount-7-M", amount);
        click("menu-modifier-option-save");

        expect(screen.getByTestId("menu-modifier-option-recipe-error-7").textContent).toBe(message);
        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("leaves the recipe read-only on a SYSTEM option", () => {
        renderSheet({ option: { ...THIN, recipe: CHEESE_RECIPE.map(line => ({ ...line, amounts: [{ size: null, amount: 3 }] })) }, context: DOUGH_CONTEXT, groupId: DOUGH.id });

        expect(input("menu-modifier-option-recipe-add").disabled).toBe(true);
    });
});

describe("ModifierOptionSheet: the branch switches", () => {
    it("shows only the hint on a new option", async () => {
        renderSheet();

        fireEvent.mouseOver(within(screen.getByTestId("menu-modifier-option-branches-hint")).getByRole("img", { name: "About Available at" }));
        expect((await screen.findByRole("tooltip")).textContent).toBe("A new option starts on at every branch.");
        expect(screen.queryByTestId("menu-modifier-option-branches")).toBeNull();
    });

    it.each([
        ["a SYSTEM option", { option: THIN, context: DOUGH_CONTEXT, groupId: DOUGH.id }],
        ["an archived option", { option: { ...RANCH, archived: true } }],
    ])("has no branch section for %s", (_label, props) => {
        renderSheet(props);

        expect(screen.queryByTestId("menu-modifier-option-branches")).toBeNull();
    });

    it.each([360, 1280])("writes one branch after the option and the dry runs, at %i px", async width => {
        stubViewportWidth(width);
        mockUpdate.mockResolvedValue(RANCH);
        mockPreviewStaff.mockResolvedValue(makeStaffOptionResult());
        mockSaveStaff.mockResolvedValue(makeStaffOptionResult());
        const { onClose, onSaved } = renderSheet({
            option: { ...RANCH, branches: [{ branchId: "branch-a", branchName: "Al Hidd ".repeat(12), available: true }, { branchId: "branch-b", branchName: "Riffa", available: true }] },
        });
        openNames();
        expect(isOn("menu-modifier-option-branches-all")).toBe(true);

        click("menu-modifier-option-branch-branch-b");
        expect(isOn("menu-modifier-option-branches-all")).toBe(false);
        change("menu-modifier-option-name", "Ranch dip");
        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockSaveStaff).toHaveBeenCalledWith({ branchId: "branch-b", allBranches: false, options: [{ optionId: 601, available: false }] });
        expect(mockUpdate.mock.invocationCallOrder[0]).toBeLessThan(mockSaveStaff.mock.invocationCallOrder[0]);
        expect(mockPreviewStaff.mock.invocationCallOrder[0]).toBeLessThan(mockUpdate.mock.invocationCallOrder[0]);
        expect(onSaved.mock.calls[0][0].branches.map(branch => branch.available)).toEqual([true, false]);
    });

    it("the master switch sets every branch and is written as one all-branches step", async () => {
        mockPreviewStaff.mockResolvedValue(makeStaffOptionResult());
        mockSaveStaff.mockResolvedValue(makeStaffOptionResult());
        const { onClose } = renderSheet({ option: RANCH });

        click("menu-modifier-option-branches-all");
        expect(isOn("menu-modifier-option-branch-branch-a")).toBe(false);
        expect(isOn("menu-modifier-option-branch-branch-b")).toBe(false);
        click("menu-modifier-option-save");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockSaveStaff).toHaveBeenCalledTimes(1);
        expect(mockSaveStaff).toHaveBeenCalledWith({ branchId: "branch-a", allBranches: true, options: [{ optionId: 601, available: false }] });
    });

    it("shows a dry-run warning from a branch once, and writes only after Save anyway", async () => {
        const warning = makeItemsUnorderableWarning(["Pepperoni"]);
        mockPreview.mockResolvedValue(makeDryRun([warning]));
        mockPreviewStaff.mockResolvedValue(makeStaffOptionResult({ warnings: [warning] }));
        mockUpdate.mockResolvedValue(RANCH);
        mockSaveStaff.mockResolvedValue(makeStaffOptionResult());
        const { onClose } = renderSheet({ option: RANCH });
        openNames();
        change("menu-modifier-option-name", "Ranch dip");
        click("menu-modifier-option-branch-branch-a");

        click("menu-modifier-option-save");

        expect(await screen.findAllByText("These items can no longer be ordered: Pepperoni")).toHaveLength(1);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockSaveStaff).not.toHaveBeenCalled();
        click("menu-modifier-option-warn-sheet-confirm");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockSaveStaff).toHaveBeenCalledTimes(1);
    });

    it("raises the required-group notice as a warning message", async () => {
        mockPreviewStaff.mockResolvedValue(makeStaffOptionResult());
        mockSaveStaff.mockResolvedValue(
            makeStaffOptionResult({ requiredGroups: [{ groupId: 5, groupCode: "G5", groupName: "Sauce", products: [{ id: 1, code: "P1", displayName: "Margherita" }] }] })
        );
        const { notices } = renderSheet({ option: RANCH });

        click("menu-modifier-option-branch-branch-a");
        click("menu-modifier-option-save");

        await waitFor(() => expect(notices).toHaveLength(2));
        expect(notices[0]).toMatchObject({ kind: "message", severity: "warning" });
    });

    it("keeps the sheet open with the refusal and the switches intact when a branch write fails after the option saved", async () => {
        mockUpdate.mockResolvedValue({ ...RANCH, name: "Ranch dip" });
        mockPreviewStaff.mockResolvedValue(makeStaffOptionResult());
        mockSaveStaff.mockRejectedValue(new Error("Riffa is closed"));
        const { onClose, onSaved } = renderSheet({ option: RANCH });
        openNames();
        change("menu-modifier-option-name", "Ranch dip");
        click("menu-modifier-option-branch-branch-b");

        click("menu-modifier-option-save");

        expect((await screen.findByTestId("menu-modifier-option-branch-error")).textContent).toBe(
            "The option was saved, but the branch switches were not: Riffa is closed"
        );
        expect(onClose).not.toHaveBeenCalled();
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: "Ranch dip" }));
        expect(isOn("menu-modifier-option-branch-branch-b")).toBe(false);
        expect(input("menu-modifier-option-name").value).toBe("Ranch dip");
    });
});

describe("ModifierOptionSheet: the name and closing", () => {
    it("titles the sheet with the name and keeps its fields behind the pencil", () => {
        renderSheet({ option: RANCH });
        const sheet = screen.getByTestId("menu-modifier-option-sheet");
        expect(within(sheet).getByText("Ranch")).toBeTruthy();
        expect(screen.queryByTestId("menu-modifier-option-name")).toBeNull();

        openNames();
        change("menu-modifier-option-name", "Ranch dip");

        expect(within(sheet).getByText("Ranch dip")).toBeTruthy();
    });

    it("opens the name fields by itself when the server refuses the name", async () => {
        mockUpdate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An option named 'Ranch' already exists"));
        renderSheet({ option: RANCH });

        click("menu-modifier-option-save");

        expect(await screen.findByText("An option named 'Ranch' already exists")).toBeTruthy();
        expect(input("menu-modifier-option-name").value).toBe("Ranch");
    });

    it("closes at once with nothing changed, and asks before it drops a change", async () => {
        const { onClose } = renderSheet({ option: RANCH });
        change("menu-modifier-option-price-single", "0.9");

        fireEvent.click(screen.getByLabelText("Close"));
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.click(await screen.findByTestId("menu-modifier-option-discard-sheet-cancel"));
        expect(input("menu-modifier-option-price-single").value).toBe("0.9");

        change("menu-modifier-option-price-single", "0.5");
        await waitFor(() => expect(screen.queryByTestId("menu-modifier-option-discard-sheet")).toBeNull());
        fireEvent.click(screen.getByLabelText("Close"));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

describe("ModifierOptionSheet: layout", () => {
    it.each([360, 1280])("renders the whole form at %i px, above the sheet beneath it, and lets long names wrap", width => {
        stubViewportWidth(width);
        renderSheet({
            option: { ...JALAPENO, name: "A very long English option name that has to wrap on a phone ".repeat(3), nameAr: "اسم عربي طويل جدا ".repeat(6) },
            context: EXTRAS_CONTEXT,
            groupId: EXTRAS.id,
        });
        openNames();

        const sheet = screen.getByTestId("menu-modifier-option-sheet");
        expect(sheet).toBeTruthy();
        for (const testId of [
            "menu-modifier-option-name",
            "menu-modifier-option-photo",
            "menu-modifier-option-new",
            "menu-modifier-option-default",
            "menu-modifier-option-price-S",
            "menu-modifier-option-offered-L",
            "menu-modifier-option-archive",
            "menu-modifier-option-save",
        ]) {
            expect(screen.getByTestId(testId)).toBeTruthy();
        }
        expect(getComputedStyle(screen.getByTestId("menu-modifier-option-form")).minWidth).toBe("0");
        expect(input("menu-modifier-option-name-ar").getAttribute("dir")).toBe("rtl");
        // The option sheet opens over the group sheet, so it sits at the sheet layer (W4a has no popper of its own).
        expect(Number(getComputedStyle(sheet.closest(".MuiModal-root") ?? sheet).zIndex)).toBe(SHEET_Z_INDEX);
    });
});
