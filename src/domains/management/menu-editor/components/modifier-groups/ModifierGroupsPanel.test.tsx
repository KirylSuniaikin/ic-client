import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import {
    createModifierGroup,
    fetchModifierGroup,
    fetchModifierGroups,
    fetchModifierTargets,
    reorderModifierGroups,
} from "../../../../../shared/api/modifierGroups";
import * as menuAdminApi from "../../../../../shared/api/menuAdmin";
import * as keetaApi from "../../../../../shared/api/keeta";
import { MenuAdminApiError } from "../../types";
import { useModifierGroups } from "../../hooks/useModifierGroups";
import {
    CONVERTED_GROUPS,
    makeAttachment,
    makeModifierGroup,
    makeItemModifiers,
    makeModifierGroupSummary,
    makeModifierTargets,
} from "../../modifierGroupFixtures.testutil";
import type { ModifierGroupSummaryTO } from "../../modifierGroupTypes";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";
import { setPhone } from "../../../purchases/components/testMedia";
import { ItemModifiersSheet } from "./ItemModifiersSheet";
import { ModifierGroupsPanel } from "./ModifierGroupsPanel";

jest.mock("../../../../../shared/api/modifierGroups");
jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/keeta");
// The item sheet has its own tests; here only the hand-off is checked.
jest.mock("./ItemModifiersSheet");

installPointerEvents();

const mockFetch = jest.mocked(fetchModifierGroups);
const mockReorder = jest.mocked(reorderModifierGroups);
const mockFetchGroup = jest.mocked(fetchModifierGroup);
const mockTargets = jest.mocked(fetchModifierTargets);
const mockCreate = jest.mocked(createModifierGroup);

const [DOUGH, GARLIC, EXTRAS, DRIZZLES, REMOVE] = CONVERTED_GROUPS;
const OLD = makeModifierGroupSummary({ id: 9, name: "Old sauces", priority: 90, archived: true });
const KEETA_ONLY = makeModifierGroupSummary({
    id: 7,
    name: "Very long English group name that must wrap on a phone without pushing the handle off screen",
    nameAr: "اسم مجموعة طويل جدا باللغة العربية يجب أن يلتف على الهاتف",
    priority: 60,
    soldOnOurs: false,
    enabled: false,
    min: 1,
    max: 3,
    maxPerOption: 2,
    attachments: [
        makeAttachment({ categoryId: 1, name: "Pizzas" }),
        makeAttachment({ categoryId: 2, name: "Wraps" }),
        makeAttachment({ categoryId: 3, name: "Sides" }),
    ],
});

function Harness(): React.JSX.Element {
    const list = useModifierGroups();
    return <ModifierGroupsPanel list={list} />;
}

async function renderLoaded(strict = false): Promise<void> {
    render(strict ? <React.StrictMode><Harness /></React.StrictMode> : <Harness />);
    await screen.findByTestId("modifier-group-row-1");
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function rowIds(): string[] {
    return screen.getAllByTestId(/^modifier-group-open-/).map(row => row.getAttribute("data-testid")?.replace("modifier-group-open-", "") ?? "");
}

async function nameValue(): Promise<string> {
    const field = await screen.findByTestId("menu-modifier-group-name");
    if (!(field instanceof HTMLInputElement)) throw new Error("the name field is not an input");
    return field.value;
}

function handleOf(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`modifier-group-handle-${id}`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`The handle of group ${id} is not a button`);
    return element;
}

const ROW_PITCH = 58;
const BOXES = {
    "modifier-group-row-1": { top: 0, height: 50 },
    "modifier-group-row-2": { top: ROW_PITCH, height: 50 },
    "modifier-group-row-3": { top: 2 * ROW_PITCH, height: 50 },
    "modifier-group-row-4": { top: 3 * ROW_PITCH, height: 50 },
    "modifier-group-row-5": { top: 4 * ROW_PITCH, height: 50 },
};
const PRESS_Y = 25;

beforeEach(() => {
    jest.mocked(ItemModifiersSheet).mockImplementation(({ open, itemGroupId, onSaved }) =>
        open ? (
            <div data-testid="stub-item-sheet" data-item={itemGroupId}>
                <button type="button" data-testid="stub-item-sheet-save" onClick={() => onSaved?.(makeItemModifiers({ itemGroupId }))} />
            </div>
        ) : (
            <></>
        ),
    );
    mockFetch.mockImplementation(async (includeArchived: boolean) => (includeArchived ? [...CONVERTED_GROUPS, OLD] : [...CONVERTED_GROUPS]));
    stubPointerCapture();
    mockBoxes(BOXES);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("ModifierGroupsPanel: reading", () => {
    it("reads the list once on open, StrictMode included", async () => {
        await renderLoaded(true);

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch).toHaveBeenCalledWith(false);
        expect(rowIds()).toEqual(["1", "2", "3", "4", "5"]);
    });

    it("shows a spinner, not an empty text, while the first read is pending", () => {
        mockFetch.mockImplementation(() => new Promise<ModifierGroupSummaryTO[]>(() => undefined));
        render(<Harness />);

        expect(screen.getByTestId("menu-modifier-groups-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-modifier-groups-empty")).toBeNull();
    });

    it("shows the empty text when there are no groups", async () => {
        mockFetch.mockResolvedValue([]);
        render(<Harness />);

        expect((await screen.findByTestId("menu-modifier-groups-empty")).textContent).toBe("No groups yet.");
        expect(screen.queryByTestId("menu-modifier-groups-loading")).toBeNull();
    });

    it("shows the error with Retry, and a retry reads again", async () => {
        mockFetch.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        render(<Harness />);

        expect((await screen.findByTestId("menu-modifier-groups-error")).textContent).toContain("Could not load the groups: Request failed (HTTP 500)");
        fireEvent.click(screen.getByTestId("menu-modifier-groups-retry"));

        await screen.findByTestId("modifier-group-row-1");
        expect(screen.queryByTestId("menu-modifier-groups-error")).toBeNull();
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });
});

describe("ModifierGroupsPanel: rows", () => {
    it("shows each converted group's name, Arabic name, rule and where it applies", async () => {
        await renderLoaded();

        expect(textOf("modifier-group-open-1")).toContain("Dough");
        expect(textOf("modifier-group-open-1")).toContain("العجين");
        expect(textOf("modifier-group-rule-1")).toBe("Required, choose 1");
        expect(textOf("modifier-group-applies-1")).toBe("Applies to Pizzas (M, L)");
        expect(textOf("modifier-group-rule-3")).toBe("Optional");
        expect(textOf("modifier-group-applies-5")).toBe("Applies to Pizzas, Wraps");
    });

    it("words a repeatable, limited group and counts the attachments beyond two", async () => {
        mockFetch.mockResolvedValue([DOUGH, KEETA_ONLY]);
        render(<Harness />);
        await screen.findByTestId("modifier-group-row-7");

        expect(textOf("modifier-group-rule-7")).toBe("Required, choose 1 to 3. Each option up to 2 times");
        expect(textOf("modifier-group-applies-7")).toBe("Applies to Pizzas, Wraps and 1 more");
    });

    it("sets Arabic names right to left", async () => {
        await renderLoaded();

        expect(screen.getByText("العجين").getAttribute("dir")).toBe("rtl");
    });

    it("shows the Keeta only and Off chips, and none on an ordinary group", async () => {
        mockFetch.mockResolvedValue([DOUGH, KEETA_ONLY]);
        render(<Harness />);
        await screen.findByTestId("modifier-group-row-7");

        expect(textOf("modifier-group-keeta-only-7")).toBe("Keeta only");
        expect(textOf("modifier-group-off-7")).toBe("Off");
        expect(screen.queryByTestId("modifier-group-archived-7")).toBeNull();
        expect(screen.queryByTestId("modifier-group-keeta-only-1")).toBeNull();
        expect(screen.queryByTestId("modifier-group-off-1")).toBeNull();
    });

    it("shows the Archived chip on an archived row", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-modifier-groups-show-archived"));

        await screen.findByTestId("modifier-group-row-9");
        expect(textOf("modifier-group-archived-9")).toBe("Archived");
    });
});

describe("ModifierGroupsPanel: Show archived", () => {
    it("reads again with archived rows, hides the handles, and brings them back when turned off", async () => {
        await renderLoaded();
        expect(handleOf(1)).toBeTruthy();

        fireEvent.click(screen.getByTestId("menu-modifier-groups-show-archived"));

        await screen.findByTestId("modifier-group-row-9");
        expect(mockFetch).toHaveBeenLastCalledWith(true);
        expect(screen.queryByTestId("modifier-group-handle-1")).toBeNull();
        expect(screen.queryByTestId("modifier-group-handle-9")).toBeNull();

        fireEvent.click(screen.getByTestId("menu-modifier-groups-show-archived"));

        await waitFor(() => expect(screen.queryByTestId("modifier-group-row-9")).toBeNull());
        expect(mockFetch).toHaveBeenLastCalledWith(false);
        expect(handleOf(1)).toBeTruthy();
    });
});

describe("ModifierGroupsPanel: reordering", () => {
    it("sends every live id once and shows the server's order", async () => {
        await renderLoaded();
        const answer = [GARLIC, DOUGH, EXTRAS, DRIZZLES, REMOVE].map((group, index) => ({ ...group, priority: (index + 1) * 10 }));
        mockReorder.mockResolvedValue(answer);

        dragBy(handleOf(1), PRESS_Y, PRESS_Y + ROW_PITCH);

        await waitFor(() => expect(rowIds()).toEqual(["2", "1", "3", "4", "5"]));
        expect(mockReorder).toHaveBeenCalledTimes(1);
        expect(mockReorder).toHaveBeenCalledWith([2, 1, 3, 4, 5]);
        expect(screen.queryByTestId("menu-modifier-groups-action-error")).toBeNull();
    });

    it("puts the old order back and shows the refusal when the server refuses", async () => {
        await renderLoaded();
        mockReorder.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "Send every group"));

        dragBy(handleOf(1), PRESS_Y, PRESS_Y + ROW_PITCH);

        expect((await screen.findByTestId("menu-modifier-groups-action-error")).textContent).toBe("Send every group");
        await waitFor(() => expect(rowIds()).toEqual(["1", "2", "3", "4", "5"]));
    });

    it("reads the list again and shows the refusal on STALE_LIST", async () => {
        await renderLoaded();
        mockReorder.mockRejectedValue(new MenuAdminApiError(409, "STALE_LIST", "The list changed"));

        dragBy(handleOf(1), PRESS_Y, PRESS_Y + ROW_PITCH);

        expect((await screen.findByTestId("menu-modifier-groups-action-error")).textContent).toBe("The list changed");
        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    });
});

describe("ModifierGroupsPanel: opening", () => {
    beforeEach(() => {
        mockFetchGroup.mockImplementation(async (id: number) => makeModifierGroup({ ...(CONVERTED_GROUPS.find(group => group.id === id) ?? EXTRAS), options: [], warnings: [] }));
        mockTargets.mockResolvedValue(makeModifierTargets());
    });

    it("opens the sheet on the row clicked and reads that group", async () => {
        await renderLoaded();
        const root = screen.getByTestId("menu-modifier-groups");
        expect(root.getAttribute("data-sheet-open")).toBe("false");
        expect(screen.queryByTestId("menu-modifier-group-sheet")).toBeNull();

        fireEvent.click(screen.getByTestId("modifier-group-open-3"));

        expect(root.getAttribute("data-sheet-open")).toBe("true");
        expect(root.getAttribute("data-sheet-group")).toBe("3");
        expect(await nameValue()).toBe("Extras");
        expect(mockFetchGroup).toHaveBeenCalledWith(3);
    });

    it("opens New group as an empty sheet, without reading a group", async () => {
        await renderLoaded();
        const root = screen.getByTestId("menu-modifier-groups");

        fireEvent.click(screen.getByTestId("menu-modifier-groups-add"));

        expect(screen.getByTestId("menu-modifier-groups-add").textContent).toBe("New group");
        expect(root.getAttribute("data-sheet-open")).toBe("true");
        expect(root.getAttribute("data-sheet-group")).toBe("");
        expect(await nameValue()).toBe("");
        expect(mockFetchGroup).not.toHaveBeenCalled();
    });

    it("adds a created group to the list when the sheet saves it", async () => {
        mockCreate.mockResolvedValue(makeModifierGroup({ id: 77, name: "Toppings", priority: 99, options: [], warnings: [] }));
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-modifier-groups-add"));
        fireEvent.change(await screen.findByTestId("menu-modifier-group-name"), { target: { value: "Toppings" } });
        fireEvent.click(screen.getByTestId("menu-modifier-group-save"));

        await screen.findByTestId("modifier-group-row-77");
        expect(rowIds()).toEqual(["1", "2", "3", "4", "5", "77"]);
        await waitFor(() => expect(screen.getByTestId("menu-modifier-groups").getAttribute("data-sheet-open")).toBe("false"));
    });
});

describe("ModifierGroupsPanel: the Items picker", () => {
    function pickerRows(): string[] {
        return screen.queryAllByTestId(/^menu-modifier-items-row-/).map(row => row.getAttribute("data-testid")?.replace("menu-modifier-items-row-", "") ?? "");
    }

    it("reads the targets only when the picker opens, once, StrictMode included", async () => {
        mockTargets.mockResolvedValue(makeModifierTargets());
        await renderLoaded(true);
        expect(mockTargets).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("menu-modifier-groups-items"));
        await screen.findByTestId("menu-modifier-items-row-10");
        fireEvent.click(screen.getByTestId("menu-modifier-items-row-10"));
        await waitFor(() => expect(screen.queryByTestId("menu-modifier-items-picker")).toBeNull());
        fireEvent.click(screen.getByTestId("menu-modifier-groups-items"));
        await screen.findByTestId("menu-modifier-items-row-10");

        expect(mockTargets).toHaveBeenCalledTimes(1);
    });

    it("lists the items and marks the customised one", async () => {
        mockTargets.mockResolvedValue(makeModifierTargets());
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-modifier-groups-items"));
        await screen.findByTestId("menu-modifier-items-row-10");

        expect(pickerRows()).toEqual(["10", "11", "20"]);
        expect(screen.getByTestId("menu-modifier-items-customised-11")).toBeTruthy();
        expect(screen.queryByTestId("menu-modifier-items-customised-10")).toBeNull();
    });

    it("closes the picker and opens the item sheet for the picked item", async () => {
        mockTargets.mockResolvedValue(makeModifierTargets());
        await renderLoaded();
        expect(screen.queryByTestId("stub-item-sheet")).toBeNull();

        fireEvent.click(screen.getByTestId("menu-modifier-groups-items"));
        fireEvent.click(await screen.findByTestId("menu-modifier-items-row-20"));

        expect(screen.getByTestId("stub-item-sheet").getAttribute("data-item")).toBe("20");
        await waitFor(() => expect(screen.queryByTestId("menu-modifier-items-picker")).toBeNull());
    });

    it("reads the targets again after a save, so the Customised mark follows", async () => {
        mockTargets.mockResolvedValueOnce(makeModifierTargets());
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-modifier-groups-items"));
        fireEvent.click(await screen.findByTestId("menu-modifier-items-row-10"));
        const marked = makeModifierTargets();
        mockTargets.mockResolvedValueOnce({ ...marked, items: marked.items.map(item => (item.itemGroupId === 10 ? { ...item, overridden: true } : item)) });

        fireEvent.click(screen.getByTestId("stub-item-sheet-save"));
        await waitFor(() => expect(mockTargets).toHaveBeenCalledTimes(2));
        fireEvent.click(screen.getByTestId("menu-modifier-groups-items"));

        expect(await screen.findByTestId("menu-modifier-items-customised-10")).toBeTruthy();
    });

    it("makes no call to the owner-only menuAdmin or keeta modules, so a manager can use it", async () => {
        mockTargets.mockResolvedValue(makeModifierTargets());
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-modifier-groups-items"));
        fireEvent.click(await screen.findByTestId("menu-modifier-items-row-10"));

        const calls = [...Object.values(menuAdminApi), ...Object.values(keetaApi)]
            .filter(jest.isMockFunction)
            .reduce((total, mock) => total + mock.mock.calls.length, 0);
        expect(calls).toBe(0);
    });

    it.each([
        ["a phone", true],
        ["a desktop", false],
    ])("shows the Items button beside Add on %s", async (_label, phone) => {
        setPhone(phone);
        await renderLoaded();

        expect(screen.getByTestId("menu-modifier-groups-items").textContent).toBe("Items");
        expect(screen.getByTestId("menu-modifier-groups-add")).toBeTruthy();
        setPhone(false);
    });
});
