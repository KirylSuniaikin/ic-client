import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React, { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { GroupLinkPicker } from "./GroupLinkPicker";
import type { KeetaGroupSummaryTO } from "../../types";
import { makeGroup } from "../../keetaCatalogFixtures.testutil";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";
import { hintTextOf } from "../../../menu-editor/components/menuHint.testutil";

installPointerEvents();

const EXTRAS = makeGroup({ id: 21, code: "grp-21", displayName: "Extra toppings" });
const DOUGH = makeGroup({ id: 22, code: "grp-22", role: "DOUGH", displayName: "Dough choice" });
const CHERRY = makeGroup({ id: 23, code: "grp-23", role: "CHERRY", displayName: "Cherry choice" });
const GROUPS = [EXTRAS, DOUGH, CHERRY];
const TEST_ID = "keeta-product-groups";
const NEVER_LOCKED = (): boolean => false;
const SEEDED_LOCKED = (group: KeetaGroupSummaryTO): boolean => group.role !== "CUSTOM";

// The linked rows as they stand on screen: 50 px tall, with the picker's 8 px gap between them.
const ROW_PITCH = 58;
const ROW_BOXES = {
    "keeta-product-groups-row-21": { top: 0, height: 50 },
    "keeta-product-groups-row-22": { top: ROW_PITCH, height: 50 },
    "keeta-product-groups-row-23": { top: 2 * ROW_PITCH, height: 50 },
};
// Where a press lands; only how far the pointer travels from there decides the drop.
const PRESS_Y = 25;

interface RenderOptions {
    linkedIds?: number[];
    disabled?: boolean;
    isLocked?: (group: KeetaGroupSummaryTO) => boolean;
    excludeIds?: number[];
}

function renderPicker({ linkedIds = [21, 22], disabled, isLocked = NEVER_LOCKED, excludeIds }: RenderOptions = {}) {
    const onChange = jest.fn<void, [number[]]>();
    render(
        <GroupLinkPicker
            groups={GROUPS}
            linkedIds={linkedIds}
            onChange={onChange}
            isLocked={isLocked}
            excludeIds={excludeIds}
            disabled={disabled}
            testId={TEST_ID}
        />
    );
    return { onChange };
}

/** A parent that keeps the order it is given, as the product sheet does with its draft. */
function StatefulPicker({ initial, onChange }: { initial: number[]; onChange: (ids: number[]) => void }): React.JSX.Element {
    const [linkedIds, setLinkedIds] = useState(initial);
    return (
        <GroupLinkPicker
            groups={GROUPS}
            linkedIds={linkedIds}
            isLocked={NEVER_LOCKED}
            testId={TEST_ID}
            onChange={ids => {
                onChange(ids);
                setLinkedIds(ids);
            }}
        />
    );
}

function addSelect(): HTMLElement {
    return within(screen.getByTestId(`${TEST_ID}-add`)).getByRole("combobox");
}

function handleOf(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`${TEST_ID}-row-${id}-handle`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`The handle of group ${id} is not a button`);
    return element;
}

function removeOf(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`${TEST_ID}-remove-${id}`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`The remove of group ${id} is not a button`);
    return element;
}

/** One whole drag of a linked group's handle: `distance` px down, or up when negative. */
function dragHandle(id: number, distance: number): void {
    dragBy(handleOf(id), PRESS_Y, PRESS_Y + distance);
}

function rowNames(): string[] {
    return screen.getAllByTestId(/^keeta-product-groups-row-\d+$/).map(row => row.textContent ?? "");
}

beforeEach(() => {
    stubPointerCapture();
    mockBoxes(ROW_BOXES);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("GroupLinkPicker: the linked list", () => {
    it("lists the linked groups in the order given, each with its role", () => {
        renderPicker({ linkedIds: [22, 21] });

        const rows = screen.getAllByTestId(/^keeta-product-groups-row-\d+$/);
        expect(rows.map(row => row.textContent)).toEqual([
            expect.stringContaining("Dough choice"),
            expect.stringContaining("Extra toppings"),
        ]);
        expect(rows[0].textContent).toContain("Dough");
        expect(rows[1].textContent).toContain("Custom");
    });

    it("says nothing is linked when the list is empty", () => {
        renderPicker({ linkedIds: [] });

        expect(screen.getByTestId("keeta-product-groups-empty").textContent).toBe("No choice group is linked.");
        expect(screen.queryAllByTestId(/^keeta-product-groups-row-\d+$/)).toHaveLength(0);
    });

    it("names a linked group the list does not know by its id, and lets it be removed even when seeded links are locked", () => {
        const { onChange } = renderPicker({ linkedIds: [99, 22], isLocked: SEEDED_LOCKED });

        expect(screen.getByTestId("keeta-product-groups-row-99").textContent).toContain("Group 99");
        expect(screen.queryByTestId("keeta-product-groups-locked-99")).toBeNull();
        fireEvent.click(removeOf(99));

        expect(onChange).toHaveBeenCalledWith([22]);
    });

    it("wraps a long name inside its row instead of overflowing it", () => {
        const longName = "Choose your favourite sauce for the crust ".repeat(4).trim();
        render(
            <GroupLinkPicker
                groups={[{ ...EXTRAS, displayName: longName }]}
                linkedIds={[21]}
                onChange={jest.fn<void, [number[]]>()}
                isLocked={NEVER_LOCKED}
                testId={TEST_ID}
            />
        );

        const name = within(screen.getByTestId("keeta-product-groups-row-21")).getByText(longName);
        expect(window.getComputedStyle(name).wordBreak).toBe("break-word");
    });
});

describe("GroupLinkPicker: locked links (K2)", () => {
    it("shows a lock chip and no remove on a locked link, and the reason once under the list", async () => {
        renderPicker({ linkedIds: [21, 22, 23], isLocked: SEEDED_LOCKED });

        expect(screen.getByTestId("keeta-product-groups-locked-22").textContent).toBe("Built from your menu");
        expect(screen.getByTestId("keeta-product-groups-locked-23")).toBeTruthy();
        expect(screen.queryByTestId("keeta-product-groups-remove-22")).toBeNull();
        expect(screen.queryByTestId("keeta-product-groups-remove-23")).toBeNull();
        expect(screen.queryByTestId("keeta-product-groups-locked-21")).toBeNull();
        expect(removeOf(21)).toBeTruthy();
        expect(screen.getAllByTestId("keeta-product-groups-lock-hint")).toHaveLength(1);
        expect(await hintTextOf("keeta-product-groups-lock-hint")).toBe("Built from your menu — follows the menu editor.");
    });

    it("still moves a locked link", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22], isLocked: SEEDED_LOCKED });

        fireEvent.keyDown(handleOf(22), { key: "ArrowUp" });

        expect(onChange).toHaveBeenCalledWith([22, 21]);
    });

    it("shows no reason when no locked link is shown", () => {
        renderPicker({ linkedIds: [21], isLocked: SEEDED_LOCKED });

        expect(screen.queryByTestId("keeta-product-groups-lock-hint")).toBeNull();
    });
});

describe("GroupLinkPicker: order and removal", () => {
    it("reports the whole list when a group is dragged below the next one", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22] });

        dragHandle(21, ROW_PITCH);

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith([22, 21]);
    });

    it("reports nothing when a group is dragged less than half way past the next one", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22] });

        dragHandle(21, 20);

        expect(onChange).not.toHaveBeenCalled();
    });

    it("reports the whole list with the group swapped with its neighbour when an arrow key moves it", () => {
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

    it("shows a move at once and keeps every handle open, so the same group can be moved again", () => {
        const onChange = jest.fn<void, [number[]]>();
        render(<StatefulPicker initial={[21, 22, 23]} onChange={onChange} />);

        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });
        expect(rowNames()[1]).toContain("Extra toppings");
        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });

        expect(rowNames()[2]).toContain("Extra toppings");
        expect(onChange.mock.calls).toEqual([[[22, 21, 23]], [[22, 23, 21]]]);
        for (const id of [21, 22, 23]) expect(handleOf(id).disabled).toBe(false);
    });

    it("gives focus back to the handle of the group an arrow key moved", () => {
        // A browser can drop focus from a row React moves; the parent does it here, as the move is applied.
        const onChange = jest.fn<void, [number[]]>(() => handleOf(21).blur());
        render(<StatefulPicker initial={[21, 22, 23]} onChange={onChange} />);
        act(() => handleOf(21).focus());

        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });

        expect(handleOf(21).matches(":focus")).toBe(true);
    });

    it("reports the list without a group that is removed, keeping the order of the rest", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22, 23] });

        fireEvent.click(removeOf(22));

        expect(onChange).toHaveBeenCalledWith([21, 23]);
    });

    it("names the handle and the remove button after the group for a screen reader", () => {
        renderPicker({ linkedIds: [21, 22] });

        expect(screen.getByRole("button", { name: "Move Extra toppings: drag, or use the arrow keys" })).toBe(handleOf(21));
        expect(screen.getByRole("button", { name: "Remove Extra toppings" })).toBe(removeOf(21));
    });
});

describe("GroupLinkPicker: adding", () => {
    it("offers only the groups that are not linked yet, each with its role", async () => {
        renderPicker({ linkedIds: [21] });

        fireEvent.mouseDown(addSelect());

        expect(await screen.findByRole("option", { name: "Dough choice (Dough)" })).toBeTruthy();
        expect(screen.getAllByRole("option")).toHaveLength(2);
        expect(screen.queryByRole("option", { name: /Extra toppings/ })).toBeNull();
    });

    it("never offers an excluded group", async () => {
        renderPicker({ linkedIds: [], excludeIds: [22] });

        fireEvent.mouseDown(addSelect());

        await screen.findByRole("option", { name: "Extra toppings (Custom)" });
        expect(screen.queryByRole("option", { name: /Dough choice/ })).toBeNull();
        expect(screen.getAllByRole("option")).toHaveLength(2);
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

describe("GroupLinkPicker: disabled", () => {
    it("locks the handles, the remove buttons and the add select, and reports nothing", () => {
        const { onChange } = renderPicker({ linkedIds: [21, 22], disabled: true });

        expect(handleOf(21).disabled).toBe(true);
        expect(removeOf(21).disabled).toBe(true);
        expect(addSelect().getAttribute("aria-disabled")).toBe("true");
        fireEvent.keyDown(handleOf(21), { key: "ArrowDown" });
        dragHandle(21, ROW_PITCH);

        expect(onChange).not.toHaveBeenCalled();
    });
});
