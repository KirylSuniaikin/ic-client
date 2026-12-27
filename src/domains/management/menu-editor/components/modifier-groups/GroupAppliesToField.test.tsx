import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import type { UseModifierTargetsResult } from "../../hooks/useModifierTargets";
import { makeModifierTargets } from "../../modifierGroupFixtures.testutil";
import type { ModifierTargetsTO } from "../../modifierGroupTypes";
import type { MenuSize } from "../../types";
import { attachmentFromCategory, attachmentFromItem } from "../../utils/modifierGroupDraft";
import type { AttachmentDraft } from "../../utils/modifierGroupDraft";
import { GroupAppliesToField } from "./GroupAppliesToField";

const COMBO_TARGETS = makeModifierTargets({
    categories: [
        { id: 1, name: "Pizzas", nameAr: null, sizes: "SML", itemCount: 2 },
        { id: 2, name: "Drinks", nameAr: null, sizes: "ONE", itemCount: 1 },
        { id: 3, name: "Combo Deals", nameAr: null, sizes: "ONE", itemCount: 1 },
    ],
    items: [
        { itemGroupId: 10, name: "Pepperoni", nameAr: null, category: "Pizzas", sizes: ["S", "M", "L"], groupCount: 0, overridden: false },
        { itemGroupId: 20, name: "Cola", nameAr: null, category: "Drinks", sizes: [null], groupCount: 0, overridden: false },
        { itemGroupId: 30, name: "Family combo", nameAr: null, category: "Combo Deals", sizes: [null], groupCount: 0, overridden: false },
    ],
});

function targetsOf(overrides: Partial<UseModifierTargetsResult> = {}, loaded: ModifierTargetsTO | null = COMBO_TARGETS): UseModifierTargetsResult {
    return {
        targets: loaded,
        status: loaded === null ? "loading" : "ready",
        error: null,
        ensureLoaded: jest.fn<void, []>(),
        reload: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
        ...overrides,
    };
}

function renderField(attachments: AttachmentDraft[] = [], targets: UseModifierTargetsResult = targetsOf(), sizeNeeded = false) {
    const onAddCategory = jest.fn<void, [number]>();
    const onAddItem = jest.fn<void, [number]>();
    const onRemove = jest.fn<void, [number]>();
    const onToggleSize = jest.fn<void, [number, MenuSize]>();
    render(
        <GroupAppliesToField
            attachments={attachments}
            targets={targets}
            sizeNeeded={sizeNeeded}
            disabled={false}
            onAddCategory={onAddCategory}
            onAddItem={onAddItem}
            onRemove={onRemove}
            onToggleSize={onToggleSize}
        />
    );
    return { onAddCategory, onAddItem, onRemove, onToggleSize };
}

const PIZZAS = attachmentFromCategory(COMBO_TARGETS.categories[0]);
const DRINKS = attachmentFromCategory(COMBO_TARGETS.categories[1]);

function zIndexOf(element: Element | null): number {
    if (element === null) throw new Error("the picker did not open");
    return Number(getComputedStyle(element).zIndex);
}

function openCategoryMenu(): HTMLElement {
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Add category" }));
    return screen.getByRole("listbox");
}

describe("GroupAppliesToField: attachments", () => {
    it("says so when the group is attached to nothing", () => {
        renderField();

        expect(screen.getByTestId("modifier-group-applies-none").textContent).toBe("Not attached to anything");
    });

    it("lists each attachment with a remove button that names it", () => {
        const { onRemove } = renderField([PIZZAS, DRINKS]);

        expect(screen.getByTestId("modifier-group-attachment-1").textContent).toContain("Drinks");
        fireEvent.click(screen.getByLabelText("Remove Drinks"));

        expect(onRemove).toHaveBeenCalledWith(1);
    });

    it("shows S, M and L toggles on a category with sizes only", () => {
        const { onToggleSize } = renderField([PIZZAS, DRINKS]);

        expect(screen.getByTestId("modifier-group-attachment-0-size-S").getAttribute("aria-pressed")).toBe("true");
        expect(screen.queryByTestId("modifier-group-attachment-1-size-S")).toBeNull();
        fireEvent.click(screen.getByTestId("modifier-group-attachment-0-size-M"));

        expect(onToggleSize).toHaveBeenCalledWith(0, "M");
    });

    it("shows a size toggled off as not pressed, and the size error when asked", () => {
        renderField([{ ...PIZZAS, sizes: ["S"] }], targetsOf(), true);

        expect(screen.getByTestId("modifier-group-attachment-0-size-M").getAttribute("aria-pressed")).toBe("false");
        expect(screen.getByTestId("modifier-group-size-error").textContent).toBe("Keep at least one size.");
    });

    it("keeps showing attachments when the targets could not be read, and offers Retry", () => {
        const targets = targetsOf({ status: "error", error: "Request failed (HTTP 500)" }, null);
        renderField([PIZZAS], targets);

        expect(screen.getByTestId("modifier-group-attachment-0").textContent).toContain("Pizzas");
        expect(screen.getByTestId("modifier-group-targets-error").textContent).toContain("Request failed (HTTP 500)");
        fireEvent.click(screen.getByTestId("modifier-group-targets-retry"));

        expect(targets.reload).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("modifier-group-add-category")).toBeNull();
    });

    it("shows a spinner, not the pickers, while the targets are read", () => {
        renderField([], targetsOf({}, null));

        expect(screen.getByTestId("modifier-group-targets-loading")).toBeTruthy();
        expect(screen.queryByTestId("modifier-group-add-item")).toBeNull();
    });
});

describe("GroupAppliesToField: adding", () => {
    it("offers the categories but not Combo Deals, and adds the one chosen", () => {
        const { onAddCategory } = renderField();
        const menu = openCategoryMenu();

        expect(within(menu).getAllByRole("option").map(option => option.textContent)).toEqual(["Pizzas", "Drinks"]);
        fireEvent.click(within(menu).getByText("Drinks"));

        expect(onAddCategory).toHaveBeenCalledWith(2);
    });

    it("does not offer a category that is already attached", () => {
        renderField([DRINKS]);
        const menu = openCategoryMenu();

        expect(within(menu).getAllByRole("option").map(option => option.textContent)).toEqual(["Pizzas"]);
    });

    it("offers the items grouped by category, without the Combo Deals items and the attached ones, and adds the one chosen", () => {
        const { onAddItem } = renderField([attachmentFromItem(COMBO_TARGETS.items[0])]);

        fireEvent.mouseDown(screen.getByTestId("modifier-group-add-item"));
        const list = screen.getByRole("listbox");

        expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["Cola"]);
        expect(within(list).queryByText("Family combo")).toBeNull();
        fireEvent.click(within(list).getByText("Cola"));

        expect(onAddItem).toHaveBeenCalledWith(20);
    });

    it("opens both pickers above the sheet", () => {
        renderField();

        openCategoryMenu();
        const categoryPopover = screen.getByRole("listbox").closest(".MuiPopover-root");
        fireEvent.mouseDown(screen.getByTestId("modifier-group-add-item"));
        const itemPopper = screen.getAllByRole("listbox").map(list => list.closest(".MuiAutocomplete-popper")).find(popper => popper !== null);

        expect(zIndexOf(categoryPopover)).toBe(SHEET_Z_INDEX + 10);
        expect(zIndexOf(itemPopper ?? null)).toBe(SHEET_Z_INDEX + 10);
    });
});
