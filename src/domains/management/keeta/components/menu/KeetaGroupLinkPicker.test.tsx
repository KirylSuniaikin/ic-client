import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React, { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaGroupLinkPicker } from "./KeetaGroupLinkPicker";
import { makeGroup } from "../../keetaCatalogFixtures.testutil";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";

installPointerEvents();

const EXTRAS = makeGroup({ id: 21, code: "grp-21", displayName: "Extra toppings" });
const DOUGH = makeGroup({ id: 22, code: "grp-22", role: "DOUGH", displayName: "Dough choice" });
const CHERRY = makeGroup({ id: 23, code: "grp-23", role: "CHERRY", displayName: "Cherry choice" });
const GROUPS = [EXTRAS, DOUGH, CHERRY];

// The linked rows as they stand on screen: 50 px tall, with the picker's 6 px gap between them.
const ROW_PITCH = 56;
const ROW_BOXES = {
    "keeta-group-links-row-21": { top: 0, height: 50 },
    "keeta-group-links-row-22": { top: ROW_PITCH, height: 50 },
    "keeta-group-links-row-23": { top: 2 * ROW_PITCH, height: 50 },
};
// Where a press lands; only how far the pointer travels from there decides the drop.
const PRESS_Y = 25;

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

/** A parent that keeps the order it is given, as the product and option sheets do with their drafts. */
function StatefulPicker({ initial, onChange }: { initial: number[]; onChange: (ids: number[]) => void }): React.JSX.Element {
    const [linkedIds, setLinkedIds] = useState(initial);
    return (
        <KeetaGroupLinkPicker
            groups={GROUPS}
            linkedIds={linkedIds}
            onChange={ids => {
                onChange(ids);
                setLinkedIds(ids);
            }}
        />
    );
}

function addSelect(testId = "keeta-group-links-add"): HTMLElement {
    return within(screen.getByTestId(testId)).getByRole("combobox");
}

function handleOf(id: number, testId = "keeta-group-links"): HTMLButtonElement {
    const element = screen.getByTestId(`${testId}-row-${id}-handle`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`The handle of group ${id} is not a button`);
    return element;
}

/** One whole drag of a linked group's handle: `distance` px down, or up when negative. */
function dragHandle(id: number, distance: number): void {
    dragBy(handleOf(id), PRESS_Y, PRESS_Y + distance);
}

function rowNames(): string[] {
    return screen.getAllByTestId(/^keeta-group-links-row-\d+$/).map(row => row.textContent ?? "");
}

/** How many inline style declarations each row carries: none unless a drag left something behind. */
function rowStyleCounts(): number[] {
    return screen.getAllByTestId(/^keeta-group-links-row-\d+$/).map(row => row.style.length);
}

beforeEach(() => {
    stubPointerCapture();
    mockBoxes(ROW_BOXES);
});

afterEach(() => {
    jest.restoreAllMocks();
});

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
        expect(screen.getByTestId("keeta-option-groups-row-21-handle")).toBeTruthy();
        expect(screen.queryByTestId("keeta-group-links-row-21")).toBeNull();
        expect(screen.queryByTestId("keeta-group-links-row-21-handle")).toBeNull();
    });
});

describe("KeetaGroupLinkPicker: order and removal", () => {
    it("reports the whole list when a group is dragged below the next one", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22] });

        dragHandle(21, ROW_PITCH);

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith([22, 21]);
    });

    it("reports the ids of the groups it did not touch too when one is dragged several places up", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22, 23] });

        dragHandle(23, -2 * ROW_PITCH);

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith([23, 21, 22]);
    });

    it("reports nothing when a group is dragged less than half way past the next one", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22] });

        dragHandle(21, 20);

        expect(onChange).not.toHaveBeenCalled();
    });

    it("reports the whole list with the group swapped with its neighbour when the arrow key moves it down", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22] });

        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith([22, 21]);
    });

    it("reports the whole list with the group swapped with its neighbour when the arrow key moves it up", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22, 23] });

        fireEvent.keyDown(handleOf(23), { key: "ArrowUp" });

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith([21, 23, 22]);
    });

    it("reports nothing for an arrow key that points off either end of the list", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22] });

        fireEvent.keyDown(handleOf(21), { key: "ArrowUp" });
        fireEvent.keyDown(handleOf(22), { key: "ArrowDown" });

        expect(onChange).not.toHaveBeenCalled();
    });

    it("locks the handle of a lone group, which has nowhere to go", () => {
        const { onChange } = renderPicker({ linkedIds: [21] });

        expect(handleOf(21).disabled).toBe(true);
        dragHandle(21, ROW_PITCH);
        expect(onChange).not.toHaveBeenCalled();
    });

    it("moves a linked group the list does not know like any other", () => {
        const { onChange } = renderPicker({ linkedIds: [99, 21] });

        expect(screen.getByRole("button", { name: "Move Group 99: drag, or use the arrow keys" })).toBe(handleOf(99));
        fireEvent.keyDown(handleOf(99), { key: "ArrowDown" });

        expect(onChange).toHaveBeenCalledWith([21, 99]);
    });

    it("shows a move at once and keeps every handle open, so the same group can be moved again", () => {
        const onChange = jest.fn<void, [number[]]>();
        render(<StatefulPicker initial={[21, 22, 23]} onChange={onChange} />);

        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });
        expect(rowNames()).toEqual([
            expect.stringContaining("Dough choice"),
            expect.stringContaining("Extra toppings"),
            expect.stringContaining("Cherry choice"),
        ]);
        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });

        expect(rowNames()[2]).toContain("Extra toppings");
        expect(onChange.mock.calls).toEqual([[[22, 21, 23]], [[22, 23, 21]]]);
        for (const id of [21, 22, 23]) expect(handleOf(id).disabled).toBe(false);
    });

    it("gives focus back to the handle of the group an arrow key moved, so the key can be pressed again", () => {
        // A browser can drop focus from a row React moves; the parent does it here, as the move is applied.
        const onChange = jest.fn<void, [number[]]>(() => handleOf(21).blur());
        render(<StatefulPicker initial={[21, 22, 23]} onChange={onChange} />);
        act(() => handleOf(21).focus());

        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });

        expect(handleOf(21).matches(":focus")).toBe(true);
        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });
        expect(onChange.mock.calls).toEqual([[[22, 21, 23]], [[22, 23, 21]]]);
        expect(handleOf(21).matches(":focus")).toBe(true);
    });

    it("shows a dragged group in its new place with no drag styling left on the rows", () => {
        render(<StatefulPicker initial={[21, 22]} onChange={jest.fn<void, [number[]]>()} />);

        dragHandle(21, ROW_PITCH);

        expect(rowNames()[0]).toContain("Dough choice");
        expect(rowNames()[1]).toContain("Extra toppings");
        expect(rowStyleCounts()).toEqual([0, 0]);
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

    it("has no up or down arrows any more", () => {
        renderPicker({ linkedIds: [21, 22] });

        for (const id of [21, 22]) {
            expect(screen.queryByTestId(`keeta-group-links-row-${id}-up`)).toBeNull();
            expect(screen.queryByTestId(`keeta-group-links-row-${id}-down`)).toBeNull();
        }
        expect(screen.queryByRole("button", { name: "Move Extra toppings up" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Move Extra toppings down" })).toBeNull();
    });

    it("names each handle after its group", () => {
        renderPicker({ linkedIds: [21, 22] });

        expect(screen.getByRole("button", { name: "Move Extra toppings: drag, or use the arrow keys" })).toBe(handleOf(21));
        expect(screen.getByRole("button", { name: "Move Dough choice: drag, or use the arrow keys" })).toBe(handleOf(22));
    });

    it("keeps the handle where the arrows were: before Remove", () => {
        renderPicker({ linkedIds: [21, 22] });

        const buttons = within(screen.getByTestId("keeta-group-links-row-22")).getAllByRole("button");

        expect(buttons.map(button => button.getAttribute("data-testid"))).toEqual([
            "keeta-group-links-row-22-handle",
            "keeta-group-links-remove-22",
        ]);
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
    it("locks the handles, the remove buttons and the add select while a save is running", () => {
        renderPicker({ linkedIds: [21, 22], disabled: true });

        expect(handleOf(21).disabled).toBe(true);
        expect(handleOf(22).disabled).toBe(true);
        expect((screen.getByTestId("keeta-group-links-remove-21") as HTMLButtonElement).disabled).toBe(true);
        expect(addSelect().getAttribute("aria-disabled")).toBe("true");
    });

    it("reports nothing for a drag or an arrow key while it is locked", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22], disabled: true });

        dragHandle(21, ROW_PITCH);
        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });
        fireEvent.keyDown(handleOf(22), { key: "ArrowUp" });

        expect(onChange).not.toHaveBeenCalled();
    });
});
