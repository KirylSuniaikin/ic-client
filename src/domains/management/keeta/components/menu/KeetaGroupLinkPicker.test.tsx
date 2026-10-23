import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaGroupLinkPicker } from "./KeetaGroupLinkPicker";
import { makeGroup } from "../../keetaCatalogFixtures.testutil";

const EXTRAS = makeGroup({ id: 21, code: "grp-21", displayName: "Extra toppings" });
const DOUGH = makeGroup({ id: 22, code: "grp-22", role: "DOUGH", displayName: "Dough choice" });
const CHERRY = makeGroup({ id: 23, code: "grp-23", role: "CHERRY", displayName: "Cherry choice" });
const GROUPS = [EXTRAS, DOUGH, CHERRY];

interface RenderOptions {
    linkedIds?: number[];
    disabled?: boolean;
    testId?: string;
}

function renderPicker({ linkedIds = [21, 22], disabled, testId }: RenderOptions = {}) {
    const onChange = jest.fn<void, [number[]]>();
    render(<KeetaGroupLinkPicker groups={GROUPS} linkedIds={linkedIds} onChange={onChange} disabled={disabled} testId={testId} />);
    return { onChange };
}

function addSelect(testId = "keeta-group-links-add"): HTMLElement {
    return within(screen.getByTestId(testId)).getByRole("combobox");
}

describe("KeetaGroupLinkPicker: the linked list", () => {
    it("lists the linked groups in the order given, each with its role", () => {
        renderPicker({ linkedIds: [22, 21] });

        const rows = screen.getAllByTestId(/^keeta-group-links-row-\d+$/);
        expect(rows.map(row => row.textContent)).toEqual([
            expect.stringContaining("Dough choice"),
            expect.stringContaining("Extra toppings"),
        ]);
        expect(rows[0].textContent).toContain("Dough");
        expect(rows[1].textContent).toContain("Custom");
    });

    it("says nothing is linked when the list is empty", () => {
        renderPicker({ linkedIds: [] });

        expect(screen.getByTestId("keeta-group-links-empty").textContent).toBe("No choice group is linked.");
        expect(screen.queryAllByTestId(/^keeta-group-links-row-\d+$/)).toHaveLength(0);
    });

    it("names a linked group the list does not know by its id rather than hiding it", () => {
        renderPicker({ linkedIds: [99] });

        expect(screen.getByTestId("keeta-group-links-row-99").textContent).toContain("Group 99");
    });

    it("keeps the test ids apart when two pickers sit on one screen", () => {
        renderPicker({ linkedIds: [21], testId: "keeta-option-groups" });

        expect(screen.getByTestId("keeta-option-groups-row-21")).toBeTruthy();
        expect(screen.queryByTestId("keeta-group-links-row-21")).toBeNull();
    });
});

describe("KeetaGroupLinkPicker: order and removal", () => {
    it("cannot move the first group up or the last group down", () => {
        renderPicker({ linkedIds: [21, 22] });

        expect((screen.getByTestId("keeta-group-links-row-21-up") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByTestId("keeta-group-links-row-21-down") as HTMLButtonElement).disabled).toBe(false);
        expect((screen.getByTestId("keeta-group-links-row-22-up") as HTMLButtonElement).disabled).toBe(false);
        expect((screen.getByTestId("keeta-group-links-row-22-down") as HTMLButtonElement).disabled).toBe(true);
    });

    it("reports the whole list with the group swapped with its neighbour when it moves down", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22] });

        fireEvent.click(screen.getByTestId("keeta-group-links-row-21-down"));

        expect(onChange).toHaveBeenCalledWith([22, 21]);
    });

    it("reports the whole list with the group swapped with its neighbour when it moves up", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22, 23] });

        fireEvent.click(screen.getByTestId("keeta-group-links-row-23-up"));

        expect(onChange).toHaveBeenCalledWith([21, 23, 22]);
    });

    it("reports the list without a group that is removed, keeping the order of the rest", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22, 23] });

        fireEvent.click(screen.getByTestId("keeta-group-links-remove-22"));

        expect(onChange).toHaveBeenCalledWith([21, 23]);
    });

    it("names the group on its remove button for a screen reader", () => {
        renderPicker({ linkedIds: [21] });

        expect(screen.getByRole("button", { name: "Remove Extra toppings" })).toBeTruthy();
    });
});

describe("KeetaGroupLinkPicker: adding", () => {
    it("offers only the groups that are not linked yet, each with its role", async () => {
        renderPicker({ linkedIds: [21] });

        fireEvent.mouseDown(addSelect());

        expect(await screen.findByRole("option", { name: "Dough choice (Dough)" })).toBeTruthy();
        expect(screen.getAllByRole("option")).toHaveLength(2);
        expect(screen.queryByRole("option", { name: /Extra toppings/ })).toBeNull();
    });

    it("reports the chosen group added at the end", async () => {
        const { onChange } = renderPicker({ linkedIds: [22] });

        fireEvent.mouseDown(addSelect());
        fireEvent.click(await screen.findByRole("option", { name: "Extra toppings (Custom)" }));

        expect(onChange).toHaveBeenCalledWith([22, 21]);
    });

    it("cannot add when every group is already linked", () => {
        renderPicker({ linkedIds: [21, 22, 23] });

        expect(addSelect().getAttribute("aria-disabled")).toBe("true");
    });
});

describe("KeetaGroupLinkPicker: disabled", () => {
    it("locks the arrows, the remove buttons and the add select while a save is running", () => {
        renderPicker({ linkedIds: [21, 22], disabled: true });

        expect((screen.getByTestId("keeta-group-links-row-21-down") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByTestId("keeta-group-links-row-22-up") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByTestId("keeta-group-links-remove-21") as HTMLButtonElement).disabled).toBe(true);
        expect(addSelect().getAttribute("aria-disabled")).toBe("true");
    });
});
