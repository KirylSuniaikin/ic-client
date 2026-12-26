import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import {
    archiveModifierGroup,
    createModifierGroup,
    fetchModifierGroup,
    fetchModifierTargets,
    previewModifierGroupArchive,
    previewModifierGroupUpdate,
    reorderModifierOptions,
    restoreModifierGroup,
    translateToArabic,
    updateModifierGroup,
} from "../../../../../shared/api/modifierGroups";
import { clearMatchMedia, stubViewportWidth } from "../../../../../shared/hooks/stubMatchMedia.testutil";
import { MenuNoticeContext } from "../../context/MenuNoticeContext";
import type { MenuNotice } from "../../context/MenuNoticeContext";
import {
    CONVERTED_GROUPS,
    makeAttachment,
    makeDryRun,
    makeItemsUnorderableWarning,
    makeModifierGroup,
    makeModifierOption,
    makeModifierTargets,
} from "../../modifierGroupFixtures.testutil";
import type { ModifierGroupSummaryTO, ModifierGroupTO } from "../../modifierGroupTypes";
import { MenuAdminApiError } from "../../types";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";
import { ModifierGroupSheet } from "./ModifierGroupSheet";

jest.mock("../../../../../shared/api/modifierGroups");
installPointerEvents();

const mockReorder = jest.mocked(reorderModifierOptions);
const mockFetch = jest.mocked(fetchModifierGroup);
const mockTargets = jest.mocked(fetchModifierTargets);
const mockCreate = jest.mocked(createModifierGroup);
const mockUpdate = jest.mocked(updateModifierGroup);
const mockPreview = jest.mocked(previewModifierGroupUpdate);
const mockArchive = jest.mocked(archiveModifierGroup);
const mockPreviewArchive = jest.mocked(previewModifierGroupArchive);
const mockRestore = jest.mocked(restoreModifierGroup);
const mockTranslate = jest.mocked(translateToArabic);

const SAUCES = makeModifierGroup({
    id: 60,
    name: "Sauces",
    nameAr: "صلصات",
    options: [makeModifierOption({ id: 601, name: "Ranch" }), makeModifierOption({ id: 602, name: "BBQ", position: 20 })],
    attachments: [makeAttachment({ categoryId: 2, name: "Drinks" })],
});

function detailOf(summary: ModifierGroupSummaryTO): ModifierGroupTO {
    return makeModifierGroup({ ...summary, options: [], warnings: [] });
}

function renderSheet(groupId: number | null) {
    const onClose = jest.fn<void, []>();
    const patch = jest.fn<void, [ModifierGroupSummaryTO]>();
    const notices: MenuNotice[] = [];
    render(
        <MenuNoticeContext.Provider value={notice => void notices.push(notice)}>
            <ModifierGroupSheet open groupId={groupId} list={{ patch }} onClose={onClose} />
        </MenuNoticeContext.Provider>
    );
    return { onClose, patch, notices };
}

function input(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function typeInto(testId: string, value: string): void {
    fireEvent.change(input(testId), { target: { value } });
}

function isOn(testId: string): boolean {
    return input(testId).checked;
}

async function loaded(): Promise<void> {
    await screen.findByTestId("menu-modifier-group-name");
    await screen.findByTestId("modifier-group-add-item");
}

beforeEach(() => {
    mockFetch.mockResolvedValue(SAUCES);
    mockTargets.mockResolvedValue(makeModifierTargets());
});

afterEach(() => {
    clearMatchMedia();
});

describe("ModifierGroupSheet: a new group", () => {
    it("opens empty with the defaults", async () => {
        renderSheet(null);
        await loaded();

        expect(screen.getByText("Add group")).toBeTruthy();
        expect(input("menu-modifier-group-name").value).toBe("");
        expect(screen.queryByTestId("menu-modifier-group-min")).toBeNull();
        expect(isOn("menu-modifier-group-unlimited")).toBe(true);
        expect(isOn("menu-modifier-group-repeatable")).toBe(false);
        expect(isOn("menu-modifier-group-sold-ours")).toBe(true);
        expect(isOn("menu-modifier-group-sold-keeta")).toBe(true);
        expect(isOn("menu-modifier-group-enabled")).toBe(true);
        expect(screen.getByTestId("menu-modifier-group-pricing-one").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("menu-modifier-group-rule-preview").textContent).toBe("Optional");
        expect(screen.queryByTestId("modifier-group-options")).toBeNull();
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("creates with kind CHOICE, adds the row, notifies and closes", async () => {
        mockCreate.mockResolvedValue(makeModifierGroup({ id: 70, name: "Toppings" }));
        const { onClose, patch, notices } = renderSheet(null);
        await loaded();

        typeInto("menu-modifier-group-name", "Toppings");
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith(
            expect.objectContaining({ name: "Toppings", kind: "CHOICE", min: 0, max: null, maxPerOption: 1, pricing: "ONE_PRICE", attachments: [] })
        );
        expect(patch).toHaveBeenCalledWith(expect.objectContaining({ id: 70 }));
        expect(notices).toEqual([{ kind: "created", name: "Toppings", warnings: [] }]);
    });

    it("sends a required, limited, repeatable rule and a per-size price as typed", async () => {
        mockCreate.mockResolvedValue(makeModifierGroup({ id: 70 }));
        renderSheet(null);
        await loaded();

        typeInto("menu-modifier-group-name", "Toppings");
        fireEvent.click(screen.getByTestId("menu-modifier-group-required"));
        typeInto("menu-modifier-group-min", "1");
        fireEvent.click(screen.getByTestId("menu-modifier-group-unlimited"));
        typeInto("menu-modifier-group-max", "3");
        fireEvent.click(screen.getByTestId("menu-modifier-group-repeatable"));
        typeInto("menu-modifier-group-per-option", "2");
        fireEvent.click(screen.getByTestId("menu-modifier-group-pricing-size"));
        expect(screen.getByTestId("menu-modifier-group-rule-preview").textContent).toBe("Required, choose 1 to 3. Each option up to 2 times");
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ min: 1, max: 3, maxPerOption: 2, pricing: "PER_SIZE" }));
    });

    it("sends nothing and shows the errors when the draft is invalid", async () => {
        renderSheet(null);
        await loaded();

        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));

        expect(mockCreate).not.toHaveBeenCalled();
        expect(screen.getByTestId("menu-modifier-group-fix").textContent).toBe("Fix the highlighted fields first.");
        expect(screen.getByText("Required.")).toBeTruthy();

        fireEvent.click(screen.getByTestId("menu-modifier-group-unlimited"));
        typeInto("menu-modifier-group-max", "0");
        expect(screen.getByText("Enter a whole number, 1 or more.")).toBeTruthy();
    });

    it("shows a taken name under the name field and keeps the draft", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "A group called Toppings exists"));
        const { onClose } = renderSheet(null);
        await loaded();

        typeInto("menu-modifier-group-name", "Toppings");
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));

        expect(await screen.findByText("A group called Toppings exists")).toBeTruthy();
        expect(input("menu-modifier-group-name").value).toBe("Toppings");
        expect(onClose).not.toHaveBeenCalled();
    });

    it.each(["INVALID", "BUILT_IN", "ARCHIVED"] as const)("shows a %s refusal in the form alert and keeps the draft", async code => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(code === "INVALID" ? 422 : 409, code, `Refused: ${code}`));
        renderSheet(null);
        await loaded();

        typeInto("menu-modifier-group-name", "Toppings");
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));

        expect((await screen.findByTestId("menu-modifier-group-error")).textContent).toBe(`Refused: ${code}`);
        expect(input("menu-modifier-group-name").value).toBe("Toppings");
    });
});

describe("ModifierGroupSheet: translating", () => {
    it("fills the Arabic field, which stays editable and is saved as typed", async () => {
        mockTranslate.mockResolvedValue(["إضافات"]);
        mockCreate.mockResolvedValue(makeModifierGroup({ id: 70 }));
        renderSheet(null);
        await loaded();
        expect(screen.getByTestId("modifier-group-translate").hasAttribute("disabled")).toBe(true);

        typeInto("menu-modifier-group-name", "Toppings");
        fireEvent.click(screen.getByTestId("modifier-group-translate"));
        await waitFor(() => expect(input("menu-modifier-group-name-ar").value).toBe("إضافات"));
        expect(input("menu-modifier-group-name-ar").getAttribute("dir")).toBe("rtl");
        typeInto("menu-modifier-group-name-ar", "إضافات حلوة");
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ nameAr: "إضافات حلوة" }));
    });

    it("shows the server's message when the translation fails, and Save still works", async () => {
        mockTranslate.mockRejectedValue(new MenuAdminApiError(502, "TRANSLATE_FAILED", "The translation service did not answer. Type the Arabic name by hand."));
        mockCreate.mockResolvedValue(makeModifierGroup({ id: 70 }));
        renderSheet(null);
        await loaded();

        typeInto("menu-modifier-group-name", "Toppings");
        fireEvent.click(screen.getByTestId("modifier-group-translate"));

        expect((await screen.findByTestId("modifier-group-translate-error")).textContent).toContain("Type the Arabic name by hand.");
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));
        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    });
});

describe("ModifierGroupSheet: applies to", () => {
    it("adds a category with sizes on every size (sent as null) and sends the sizes that remain", async () => {
        mockCreate.mockResolvedValue(makeModifierGroup({ id: 70 }));
        renderSheet(null);
        await loaded();
        typeInto("menu-modifier-group-name", "Toppings");

        fireEvent.mouseDown(screen.getByRole("combobox", { name: "Add category" }));
        fireEvent.click(within(screen.getByRole("listbox")).getByText("Pizzas"));
        expect(screen.getByTestId("modifier-group-attachment-0-size-S").getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));
        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenLastCalledWith(
            expect.objectContaining({ attachments: [{ target: "CATEGORY", categoryId: 1, itemGroupId: null, sizes: null }] })
        );
    });

    it("blocks a category with no size left, and sends the remaining sizes otherwise", async () => {
        mockCreate.mockResolvedValue(makeModifierGroup({ id: 70 }));
        renderSheet(null);
        await loaded();
        typeInto("menu-modifier-group-name", "Toppings");
        fireEvent.mouseDown(screen.getByRole("combobox", { name: "Add category" }));
        fireEvent.click(within(screen.getByRole("listbox")).getByText("Pizzas"));

        for (const size of ["S", "M", "L"]) fireEvent.click(screen.getByTestId(`modifier-group-attachment-0-size-${size}`));
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));
        expect(mockCreate).not.toHaveBeenCalled();
        expect(screen.getByTestId("modifier-group-size-error")).toBeTruthy();

        fireEvent.click(screen.getByTestId("modifier-group-attachment-0-size-L"));
        fireEvent.click(screen.getByTestId("modifier-group-attachment-0-size-M"));
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));
        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith(
            expect.objectContaining({ attachments: [{ target: "CATEGORY", categoryId: 1, itemGroupId: null, sizes: ["M", "L"] }] })
        );
    });

    it("does not offer Combo Deals, and removes an attachment", async () => {
        mockTargets.mockResolvedValue(
            makeModifierTargets({ categories: [{ id: 3, name: "Combo Deals", nameAr: null, sizes: "ONE", itemCount: 1 }, { id: 2, name: "Drinks", nameAr: null, sizes: "ONE", itemCount: 1 }, { id: 4, name: "Wraps", nameAr: null, sizes: "ONE", itemCount: 1 }] })
        );
        renderSheet(60);
        await loaded();

        fireEvent.mouseDown(screen.getByRole("combobox", { name: "Add category" }));
        const options = within(screen.getByRole("listbox")).getAllByRole("option").map(option => option.textContent);
        expect(options).toEqual(["Wraps"]);
        fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
        fireEvent.click(screen.getByLabelText("Remove Drinks"));

        expect(screen.getByTestId("modifier-group-applies-none")).toBeTruthy();
    });
});

describe("ModifierGroupSheet: editing a manager's group", () => {
    it("reads the group and fills the form, with pricing as plain text and the options listed", async () => {
        renderSheet(60);
        await loaded();

        expect(mockFetch).toHaveBeenCalledWith(60);
        expect(input("menu-modifier-group-name").value).toBe("Sauces");
        expect(input("menu-modifier-group-name-ar").value).toBe("صلصات");
        expect(screen.queryByTestId("menu-modifier-group-pricing-one")).toBeNull();
        expect(screen.getByTestId("menu-modifier-group-pricing-text").textContent).toBe("One price");
        expect(screen.getByTestId("modifier-group-option-601")).toBeTruthy();
        expect(screen.queryByTestId("menu-modifier-group-locked")).toBeNull();
        expect(screen.getByTestId("menu-modifier-group-archive")).toBeTruthy();
    });

    it("previews first and writes without a confirm when there is no warning", async () => {
        mockPreview.mockResolvedValue(makeDryRun());
        mockUpdate.mockResolvedValue(SAUCES);
        const { onClose, notices } = renderSheet(60);
        await loaded();

        typeInto("menu-modifier-group-name", "Sauces 2");
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockPreview).toHaveBeenCalledWith(60, expect.objectContaining({ name: "Sauces 2", kind: "CHOICE" }));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("menu-modifier-group-warn-sheet")).toBeNull();
        expect(notices[0]).toMatchObject({ kind: "saved" });
    });

    it("shows the server's sentence at a warning, writes only after Save anyway, and Go back keeps the draft", async () => {
        mockPreview.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni", "Margherita"])]));
        mockUpdate.mockResolvedValue(SAUCES);
        const { onClose } = renderSheet(60);
        await loaded();
        typeInto("menu-modifier-group-name", "Sauces 2");

        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));
        const sheet = await screen.findByTestId("menu-modifier-group-warn-sheet");
        expect(sheet.textContent).toContain("These items can no longer be ordered: Pepperoni, Margherita");
        expect(mockUpdate).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("menu-modifier-group-warn-sheet-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-modifier-group-warn-sheet")).toBeNull());
        expect(input("menu-modifier-group-name").value).toBe("Sauces 2");
        expect(mockUpdate).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));
        fireEvent.click(await screen.findByTestId("menu-modifier-group-warn-sheet-confirm"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    it("shows the read error with Retry and disables Save", async () => {
        mockFetch.mockRejectedValueOnce(new MenuAdminApiError(404, null, "Group not found"));
        renderSheet(60);

        expect((await screen.findByTestId("menu-modifier-group-load-error")).textContent).toContain("Could not load the group: Group not found");
        expect(screen.getByTestId("menu-modifier-group-save").hasAttribute("disabled")).toBe(true);
        fireEvent.click(screen.getByTestId("menu-modifier-group-load-retry"));

        await loaded();
        expect(input("menu-modifier-group-name").value).toBe("Sauces");
    });

    it("dry-runs the archive and puts the warning in the confirm message, then archives and closes", async () => {
        mockPreviewArchive.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]));
        mockArchive.mockResolvedValue({ ...SAUCES, archived: true });
        const { onClose, notices } = renderSheet(60);
        await loaded();

        fireEvent.click(screen.getByTestId("menu-modifier-group-archive"));
        const sheet = await screen.findByTestId("menu-modifier-group-archive-sheet");
        expect(sheet.textContent).toContain("Archive “Sauces”?");
        expect(sheet.textContent).toContain("These items can no longer be ordered: Pepperoni");
        fireEvent.click(screen.getByTestId("menu-modifier-group-archive-sheet-confirm"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockArchive).toHaveBeenCalledWith(60);
        expect(notices[0]).toMatchObject({ kind: "archived", name: "Sauces" });
    });

    it("opens an archived group read-only with only Restore, and a taken name stays on the confirm sheet", async () => {
        mockFetch.mockResolvedValue({ ...SAUCES, archived: true });
        mockRestore.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "A live group is called Sauces"));
        renderSheet(60);
        await loaded();

        expect(screen.queryByTestId("menu-modifier-group-save")).toBeNull();
        expect(screen.queryByTestId("menu-modifier-group-archive")).toBeNull();
        expect(input("menu-modifier-group-name").disabled).toBe(true);
        fireEvent.click(screen.getByTestId("menu-modifier-group-restore"));
        fireEvent.click(await screen.findByTestId("menu-modifier-group-restore-sheet-confirm"));

        expect((await screen.findByTestId("menu-modifier-group-restore-sheet-error")).textContent).toBe("A live group is called Sauces");
    });
});

describe("ModifierGroupSheet: locks", () => {
    const [DOUGH, , EXTRAS, , REMOVE] = CONVERTED_GROUPS;

    it("on a SYSTEM group disables the rule and the options, hides Archive, says why, and leaves name, on/off, sold on and applies to editable", async () => {
        mockFetch.mockResolvedValue({ ...detailOf(DOUGH), options: [makeModifierOption({ id: 11, groupId: 1, name: "Traditional" })] });
        renderSheet(1);
        await loaded();

        fireEvent.mouseOver(within(screen.getByTestId("menu-modifier-group-locked")).getByRole("img", { name: "About Built-in" }));
        expect((await screen.findByRole("tooltip")).textContent).toContain("built-in group");
        expect(screen.getByTestId("menu-modifier-group-required").hasAttribute("disabled")).toBe(true);
        expect(input("menu-modifier-group-unlimited").disabled).toBe(true);
        expect(screen.queryByTestId("modifier-group-add-option")).toBeNull();
        expect(screen.queryByTestId("modifier-group-option-handle-11")).toBeNull();
        expect(screen.queryByTestId("menu-modifier-group-archive")).toBeNull();
        expect(input("menu-modifier-group-name").disabled).toBe(false);
        expect(input("menu-modifier-group-enabled").disabled).toBe(false);
        expect(input("menu-modifier-group-sold-keeta").disabled).toBe(false);
        expect(screen.getByRole("combobox", { name: "Add category" }).getAttribute("aria-disabled")).not.toBe("true");
    });

    it("on a legacy group hides Archive, keeps the rule editable and says why", async () => {
        mockFetch.mockResolvedValue(detailOf(EXTRAS));
        renderSheet(3);
        await loaded();

        fireEvent.mouseOver(within(screen.getByTestId("menu-modifier-group-locked")).getByRole("img", { name: "About Built-in" }));
        const reason = (await screen.findByRole("tooltip")).textContent;
        expect(reason).toContain("cannot be archived");
        expect(reason).not.toContain("prices");
        expect(screen.queryByTestId("menu-modifier-group-archive")).toBeNull();
        expect(screen.getByTestId("menu-modifier-group-required").hasAttribute("disabled")).toBe(false);
        expect(screen.getByTestId("menu-modifier-group-pricing-text").textContent).toBe("Price per size");
    });

    it("on the REMOVE group replaces the option list with the note", async () => {
        mockFetch.mockResolvedValue(detailOf(REMOVE));
        renderSheet(5);
        await loaded();

        fireEvent.mouseOver(within(screen.getByTestId("menu-modifier-group-locked")).getByRole("img", { name: "About Built-in" }));
        expect((await screen.findByRole("tooltip")).textContent).toContain("ingredients");
        expect(screen.getByTestId("modifier-group-options-remove-note")).toBeTruthy();
        expect(screen.queryByTestId("modifier-group-options-empty")).toBeNull();
    });

    it("never makes the pricing editable on an existing group, whatever the lock says", async () => {
        mockFetch.mockResolvedValue({ ...SAUCES, locked: { ...SAUCES.locked, pricing: false } });
        renderSheet(60);
        await loaded();

        expect(screen.queryByTestId("menu-modifier-group-pricing-size")).toBeNull();
    });
});

describe("ModifierGroupSheet: a stale option reorder", () => {
    it("reads the options again, shows the refusal and keeps the typed edits", async () => {
        stubPointerCapture();
        mockBoxes({ "modifier-group-option-601": { top: 0, height: 50 }, "modifier-group-option-602": { top: 60, height: 50 } });
        mockReorder.mockRejectedValue(new MenuAdminApiError(409, "STALE_LIST", "The list changed"));
        renderSheet(60);
        await loaded();
        typeInto("menu-modifier-group-name", "Typed name");

        dragBy(screen.getByTestId("modifier-group-option-handle-601"), 25, 85);

        expect((await screen.findByTestId("modifier-group-options-error")).textContent).toBe("The list changed");
        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
        expect(mockFetch).toHaveBeenLastCalledWith(60);
        expect(input("menu-modifier-group-name").value).toBe("Typed name");
        expect(screen.getByTestId("modifier-group-options-error").textContent).toBe("The list changed");
    });
});

describe("ModifierGroupSheet: layout", () => {
    it.each([360, 1280])("renders the whole form at %i px and lets long names wrap", async width => {
        stubViewportWidth(width);
        mockFetch.mockResolvedValue({ ...SAUCES, name: "A very long English group name that has to wrap on a phone ".repeat(3), nameAr: "اسم عربي طويل جدا ".repeat(6) });
        renderSheet(60);
        await loaded();

        expect(screen.getByTestId("menu-modifier-group-sheet")).toBeTruthy();
        for (const testId of ["menu-modifier-group-name", "menu-modifier-group-rule", "modifier-group-applies-to", "modifier-group-options", "menu-modifier-group-save"]) {
            expect(screen.getByTestId(testId)).toBeTruthy();
        }
        // Names wrap rather than push the sheet wider than the screen.
        expect(getComputedStyle(screen.getByTestId("menu-modifier-group-form")).minWidth).toBe("0");
    });

    it.each([360, 1280])("sizes the rule number fields like the Name field at %i px", async width => {
        stubViewportWidth(width);
        mockFetch.mockResolvedValue({ ...SAUCES, min: 1, max: 3, maxPerOption: 2 });
        renderSheet(60);
        await loaded();

        const isSmall = (testId: string): boolean => input(testId).closest(".MuiInputBase-root")?.classList.contains("MuiInputBase-sizeSmall") ?? true;
        expect(isSmall("menu-modifier-group-name")).toBe(false);
        for (const testId of ["menu-modifier-group-min", "menu-modifier-group-max", "menu-modifier-group-per-option"]) {
            expect(isSmall(testId)).toBe(false);
        }
    });
});
