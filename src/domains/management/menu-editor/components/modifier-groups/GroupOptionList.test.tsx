import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { createModifierOption, previewModifierOptionUpdate, updateModifierOption } from "../../../../../shared/api/modifierGroups";
import { MenuNoticeContext } from "../../context/MenuNoticeContext";
import { MenuAdminApiError } from "../../types";
import { makeModifierGroupSummary, makeModifierOption, onePrice, perSizePrices } from "../../modifierGroupFixtures.testutil";
import type { ModifierOptionTO } from "../../modifierGroupTypes";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";
import { GroupOptionList, priceSummary } from "./GroupOptionList";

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
}

function renderList({ options = [RANCH, BBQ, GARLIC, OLD], removeGroup = false, locked = false, disabled = false, max = null, onReorder, onOptionSaved }: Props = {}) {
    const reorder = onReorder ?? jest.fn<Promise<void>, [number[]]>().mockResolvedValue(undefined);
    const saved = onOptionSaved ?? jest.fn<void, [ModifierOptionTO]>();
    const group = {
        ...makeModifierGroupSummary({ id: 60, max, kind: removeGroup ? "REMOVE" : "CHOICE" }),
        locked: { options: locked, rule: false, pricing: true, archive: false },
    };
    render(
        <MenuNoticeContext.Provider value={() => undefined}>
            <GroupOptionList options={options} group={group} disabled={disabled} onReorder={reorder} onOptionSaved={saved} />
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

describe("priceSummary", () => {
    it("words one price and a price per size", () => {
        expect(priceSummary(onePrice(0.5))).toBe("0.500");
        expect(priceSummary(perSizePrices({ S: 0.3, M: 0.4, L: 0.5 }))).toBe("S 0.300 · M 0.400 · L 0.500");
    });
});

describe("GroupOptionList", () => {
    it("lists live options in order, then archived ones, with handles on live rows only", () => {
        renderList();

        expect(order()).toEqual(["601", "602", "603", "609"]);
        expect(handle(601)).toBeTruthy();
        expect(screen.queryByTestId("modifier-group-option-handle-609")).toBeNull();
    });

    it("shows the price, the Arabic name, the Default chip and the Archived chip", () => {
        renderList();

        expect(screen.getByTestId("modifier-group-option-price-602").textContent).toBe("S 0.300 · M 0.400 · L 0.500");
        expect(screen.getByText("باربكيو").getAttribute("dir")).toBe("rtl");
        expect(screen.getByTestId("modifier-group-option-default-601").textContent).toBe("Default");
        expect(screen.queryByTestId("modifier-group-option-default-602")).toBeNull();
        expect(screen.getByTestId("modifier-group-option-archived-609").textContent).toBe("Archived");
    });

    it("sends exactly the live ids after a drag", async () => {
        const reorder = renderList();

        dragBy(handle(601), 25, 25 + PITCH);

        await waitFor(() => expect(reorder).toHaveBeenCalledWith([602, 601, 603]));
        expect(reorder).toHaveBeenCalledTimes(1);
    });

    it("shows the refusal and puts the order back when the reorder is refused", async () => {
        renderList({ onReorder: () => Promise.reject(new MenuAdminApiError(409, "STALE_LIST", "The list changed")) });

        dragBy(handle(601), 25, 25 + PITCH);

        expect((await screen.findByTestId("modifier-group-options-error")).textContent).toBe("The list changed");
        await waitFor(() => expect(order()).toEqual(["601", "602", "603", "609"]));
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
        expect(screen.getByText("Edit option")).toBeTruthy();
        expect(input("menu-modifier-option-name").value).toBe("BBQ");
    });

    it("opens an archived option's row too, read-only", () => {
        renderList();

        fireEvent.click(screen.getByTestId("modifier-group-option-open-609"));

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
        renderList({ locked: true });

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
