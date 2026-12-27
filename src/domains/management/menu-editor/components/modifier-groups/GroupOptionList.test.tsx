import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { createModifierOption, previewModifierOptionUpdate, updateModifierOption } from "../../../../../shared/api/modifierGroups";
import { MenuNoticeContext } from "../../context/MenuNoticeContext";
import { MenuAdminApiError } from "../../types";
import { makeModifierGroupSummary, makeModifierOption, perSizePrices } from "../../modifierGroupFixtures.testutil";
import type { ModifierOptionTO } from "../../modifierGroupTypes";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";
import type { OptionInlineEdits } from "../../utils/optionInlineEdits";
import { GroupOptionList } from "./GroupOptionList";

jest.mock("../../../../../shared/api/modifierGroups");
installPointerEvents();

const mockCreate = jest.mocked(createModifierOption);
const mockPreview = jest.mocked(previewModifierOptionUpdate);
const mockUpdate = jest.mocked(updateModifierOption);

const RANCH = makeModifierOption({ id: 601, name: "Ranch", position: 10, isDefault: true });
const BBQ = makeModifierOption({ id: 602, name: "BBQ", nameAr: "باربكيو", position: 20, prices: perSizePrices({ S: 0.3, M: 0.4, L: 0.5 }) });
const GARLIC = makeModifierOption({ id: 603, name: "Garlic", position: 30 });
const OLD = makeModifierOption({ id: 609, name: "Old mayo", position: 40, archived: true });

const PITCH = 60;
const BOXES = {
    "modifier-group-option-601": { top: 0, height: 50 },
    "modifier-group-option-602": { top: PITCH, height: 50 },
    "modifier-group-option-603": { top: 2 * PITCH, height: 50 },
};

interface Props {
    options?: React.ComponentProps<typeof GroupOptionList>["options"];
    removeGroup?: boolean;
    locked?: boolean;
    disabled?: boolean;
    max?: number | null;
    onReorder?: (ids: number[]) => Promise<void>;
    onOptionSaved?: (option: ModifierOptionTO) => void;
    reordering?: boolean;
    edits?: OptionInlineEdits;
    attempted?: boolean;
    kind?: "CHOICE" | "SYSTEM";
}

const onPrice = jest.fn<void, [number, string]>();
const onAvailable = jest.fn<void, [number, boolean]>();

function renderList({ options = [RANCH, BBQ, GARLIC, OLD], removeGroup = false, locked = false, disabled = false, max = null, onReorder, onOptionSaved, reordering = false, edits = {}, attempted = false, kind = "CHOICE" }: Props = {}) {
    const reorder = onReorder ?? jest.fn<Promise<void>, [number[]]>().mockResolvedValue(undefined);
    const saved = onOptionSaved ?? jest.fn<void, [ModifierOptionTO]>();
    const group = {
        ...makeModifierGroupSummary({ id: 60, max, kind: removeGroup ? "REMOVE" : kind }),
        locked: { options: locked, rule: false, pricing: true, archive: false },
    };
    render(
        <MenuNoticeContext.Provider value={() => undefined}>
            <GroupOptionList
                options={options}
                group={group}
                disabled={disabled}
                edits={edits}
                attempted={attempted}
                onPrice={onPrice}
                onAvailable={onAvailable}
                reordering={reordering}
                onReorderDone={() => undefined}
                onReorder={reorder}
                onOptionSaved={saved}
            />
        </MenuNoticeContext.Provider>
    );
    return reorder;
}

function handle(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`modifier-group-option-handle-${id}`);
    if (!(element instanceof HTMLButtonElement)) throw new Error("not a button");
    return element;
}

function order(): string[] {
    return screen.getAllByTestId(/^modifier-group-option-\d+$/).map(row => row.getAttribute("data-testid")?.replace("modifier-group-option-", "") ?? "");
}

beforeEach(() => {
    stubPointerCapture();
    mockBoxes(BOXES);
});

describe("GroupOptionList", () => {
    it("lists live options in order, then archived ones, with no handles", () => {
        renderList();

        expect(order()).toEqual(["601", "602", "603", "609"]);
        expect(screen.queryByTestId("modifier-group-option-handle-601")).toBeNull();
    });

    it("shows only the live rows with their handles, and no price or switch, while reordering", () => {
        renderList({ reordering: true });

        expect(order()).toEqual(["601", "602", "603"]);
        expect(handle(601)).toBeTruthy();
        expect(screen.queryByTestId("modifier-group-option-price-601")).toBeNull();
        expect(screen.queryByTestId("modifier-group-option-switch-601")).toBeNull();
        expect(screen.queryByTestId("modifier-group-add-option")).toBeNull();
    });

    it("types one price in the row, and reads the range of a price per size", () => {
        renderList();

        expect(input("modifier-group-option-price-601").value).toBe("0.500");
        expect(screen.getByTestId("modifier-group-option-range-602").textContent).toBe("0.300 – 0.500 BD");
        expect(screen.queryByTestId("modifier-group-option-price-602")).toBeNull();

        fireEvent.change(input("modifier-group-option-price-601"), { target: { value: "0.75" } });
        expect(onPrice).toHaveBeenCalledWith(601, "0.75");
    });

    it("shows the edit that waits for Save, and why a price is refused", () => {
        renderList({ edits: { 601: { price: "0.123", available: false }, 603: { price: "" } } });

        expect(input("modifier-group-option-price-601").value).toBe("0.123");
        expect(input("modifier-group-option-switch-601").checked).toBe(false);
        expect(screen.getByTestId("modifier-group-option-price-error-601").textContent).toBe("Use at most 2 decimals.");
        // An emptied price waits for Save.
        expect(screen.queryByTestId("modifier-group-option-price-error-603")).toBeNull();
    });

    it("shows an emptied price as refused once Save was pressed", () => {
        renderList({ edits: { 603: { price: "" } }, attempted: true });

        expect(screen.getByTestId("modifier-group-option-price-error-603").textContent).toBe("Required.");
    });

    it("switches an option whose branches agree", () => {
        renderList();

        expect(input("modifier-group-option-switch-601").checked).toBe(true);
        fireEvent.click(input("modifier-group-option-switch-601"));

        expect(onAvailable).toHaveBeenCalledWith(601, false);
    });

    it("offers no switch where the branches differ: Some branches opens the option", () => {
        const branches = [
            { branchId: "branch-a", branchName: "Al Hidd", available: true },
            { branchId: "branch-b", branchName: "Riffa", available: false },
        ];
        renderList({ options: [{ ...RANCH, branches }] });

        expect(screen.queryByTestId("modifier-group-option-switch-601")).toBeNull();
        const mark = screen.getByTestId("modifier-group-option-branches-601");
        expect(mark.textContent).toBe("Some branches");
        fireEvent.click(mark);

        expect(input("menu-modifier-option-branch-branch-a").checked).toBe(true);
        expect(input("menu-modifier-option-branch-branch-b").checked).toBe(false);
    });

    it("offers neither a price field nor a switch on an archived option or a built-in one", () => {
        renderList();
        expect(screen.queryByTestId("modifier-group-option-price-609")).toBeNull();
        expect(screen.queryByTestId("modifier-group-option-switch-609")).toBeNull();
        cleanup();

        renderList({ kind: "SYSTEM", locked: true });
        expect(screen.queryByTestId("modifier-group-option-price-601")).toBeNull();
        expect(screen.queryByTestId("modifier-group-option-switch-601")).toBeNull();
    });

    it("opens the option sheet with the edits that wait for Save", () => {
        renderList({ edits: { 601: { price: "0.75", available: false } } });

        fireEvent.click(screen.getByTestId("modifier-group-option-open-601"));

        expect(input("menu-modifier-option-price-single").value).toBe("0.75");
        expect(input("menu-modifier-option-branches-all").checked).toBe(false);
    });

    it("shows the Default chip and the Archived chip", () => {
        renderList();

        expect(screen.getByTestId("modifier-group-option-default-601").textContent).toBe("Default");
        expect(screen.queryByTestId("modifier-group-option-default-602")).toBeNull();
        expect(screen.getByTestId("modifier-group-option-archived-609").textContent).toBe("Archived");
    });

    it("sends exactly the live ids after a drag", async () => {
        const reorder = renderList({ reordering: true });

        dragBy(handle(601), 25, 25 + PITCH);

        await waitFor(() => expect(reorder).toHaveBeenCalledWith([602, 601, 603]));
        expect(reorder).toHaveBeenCalledTimes(1);
    });

    it("shows the refusal and puts the order back when the reorder is refused", async () => {
        renderList({ reordering: true, onReorder: () => Promise.reject(new MenuAdminApiError(409, "STALE_LIST", "The list changed")) });

        dragBy(handle(601), 25, 25 + PITCH);

        expect((await screen.findByTestId("modifier-group-options-error")).textContent).toBe("The list changed");
        await waitFor(() => expect(order()).toEqual(["601", "602", "603"]));
    });

    it("replaces the list with an explanation on a REMOVE group", async () => {
        renderList({ options: [], removeGroup: true, locked: true });

        fireEvent.mouseOver(within(screen.getByTestId("modifier-group-options-remove-note")).getByRole("img", { name: "About Options" }));
        expect((await screen.findByRole("tooltip")).textContent).toContain("ingredients");
        expect(screen.queryByTestId("modifier-group-options-empty")).toBeNull();
        expect(screen.queryByTestId("modifier-group-add-option")).toBeNull();
    });

    it("hides Add option and the handles when the options are locked", () => {
        renderList({ locked: true });

        expect(screen.queryByTestId("modifier-group-add-option")).toBeNull();
        expect(screen.queryByTestId("modifier-group-option-handle-601")).toBeNull();
        expect(order()).toEqual(["601", "602", "603", "609"]);
    });

    it("shows an empty text without options, and Add option still offered", () => {
        renderList({ options: [] });

        expect(screen.getByTestId("modifier-group-options-empty").textContent).toBe("No options yet.");
        expect(screen.getByTestId("modifier-group-add-option").hasAttribute("disabled")).toBe(false);
    });

    it("hides Add option while the group sheet is read-only or saving", () => {
        renderList({ disabled: true });

        expect(screen.queryByTestId("modifier-group-add-option")).toBeNull();
        expect(screen.getByTestId("modifier-group-option-open-601").hasAttribute("disabled") || screen.getByTestId("modifier-group-option-open-601").getAttribute("aria-disabled") === "true").toBe(true);
    });
});

describe("GroupOptionList: the option sheet", () => {
    it("opens the sheet filled with the option when its row is clicked", () => {
        renderList();

        fireEvent.click(screen.getByTestId("modifier-group-option-open-602"));

        expect(screen.getByTestId("menu-modifier-option-sheet")).toBeTruthy();
        expect(within(screen.getByTestId("menu-modifier-option-sheet")).getByText("BBQ")).toBeTruthy();
        expect(input("menu-modifier-option-price-M").value).toBe("0.4");
    });

    it("opens an archived option's row too, read-only", () => {
        renderList();

        fireEvent.click(screen.getByTestId("modifier-group-option-open-609"));
        fireEvent.click(screen.getByTestId("menu-modifier-option-edit-name"));

        expect(input("menu-modifier-option-name").disabled).toBe(true);
        expect(screen.getByTestId("menu-modifier-option-restore")).toBeTruthy();
    });

    it("opens an empty sheet from Add option", () => {
        renderList();

        fireEvent.click(screen.getByTestId("modifier-group-add-option"));

        expect(within(screen.getByTestId("menu-modifier-option-sheet")).getByText("Add option")).toBeTruthy();
        expect(input("menu-modifier-option-name").value).toBe("");
    });

    it("hides Add option under locked.options, but a row still opens for its names", () => {
        renderList({ locked: true, kind: "SYSTEM" });

        expect(screen.queryByTestId("modifier-group-add-option")).toBeNull();
        fireEvent.click(screen.getByTestId("modifier-group-option-open-601"));

        expect(input("menu-modifier-option-name").disabled).toBe(false);
        expect(input("menu-modifier-option-price-single").disabled).toBe(true);
    });

    it("mounts no sheet on a REMOVE group", () => {
        renderList({ options: [], removeGroup: true, locked: true });

        expect(screen.queryByTestId("menu-modifier-option-sheet")).toBeNull();
    });

    it("hands a saved option to the parent and closes the sheet", async () => {
        const created = makeModifierOption({ id: 650, name: "Pesto", position: 90 });
        mockCreate.mockResolvedValue(created);
        const onOptionSaved = jest.fn<void, [ModifierOptionTO]>();
        renderList({ onOptionSaved });

        fireEvent.click(screen.getByTestId("modifier-group-add-option"));
        fireEvent.change(input("menu-modifier-option-name"), { target: { value: "Pesto" } });
        fireEvent.change(input("menu-modifier-option-price-single"), { target: { value: "0.5" } });
        fireEvent.click(screen.getByTestId("menu-modifier-option-save"));

        await waitFor(() => expect(onOptionSaved).toHaveBeenCalledWith(created));
        expect(mockCreate).toHaveBeenCalledWith(60, expect.objectContaining({ name: "Pesto" }));
        await waitFor(() => expect(screen.queryByTestId("menu-modifier-option-form")).toBeNull());
    });

    it("counts the other live defaults against the group's max", () => {
        renderList({ max: 1 });

        // Ranch is the group's default, so BBQ cannot become one as well.
        fireEvent.click(screen.getByTestId("modifier-group-option-open-602"));
        fireEvent.click(screen.getByTestId("menu-modifier-option-default"));
        fireEvent.click(screen.getByTestId("menu-modifier-option-save"));

        expect(screen.getByTestId("menu-modifier-option-default-error")).toBeTruthy();
    });

    it("lets the default option stay the default when it is the only one", async () => {
        mockPreview.mockResolvedValue({ warnings: [] });
        mockUpdate.mockResolvedValue(RANCH);
        renderList({ max: 1 });

        fireEvent.click(screen.getByTestId("modifier-group-option-open-601"));
        fireEvent.click(screen.getByTestId("menu-modifier-option-save"));

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith(601, expect.objectContaining({ isDefault: true })));
        expect(screen.queryByTestId("menu-modifier-option-default-error")).toBeNull();
    });
});

function input(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}
