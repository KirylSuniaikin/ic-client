import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React, { StrictMode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import {
    createModifierGroup,
    fetchItemModifiers,
    fetchModifierGroups,
    fetchModifierTargets,
    previewItemModifiersUpdate,
    updateItemModifiers,
} from "../../../../../shared/api/modifierGroups";
import { clearMatchMedia, stubViewportWidth } from "../../../../../shared/hooks/stubMatchMedia.testutil";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { MenuNoticeContext } from "../../context/MenuNoticeContext";
import type { MenuNotice } from "../../context/MenuNoticeContext";
import {
    CONVERTED_GROUPS,
    makeDryRun,
    makeItemModifiers,
    makeItemOverride,
    makeItemsUnorderableWarning,
    makeModifierGroup,
    makeModifierGroupSummary,
    makeModifierTargets,
    makeResolvedGroup,
    makeResolvedOption,
} from "../../modifierGroupFixtures.testutil";
import type { ItemModifiersRequest, ItemModifiersTO, ModifierGroupSummaryTO, ResolvedGroupTO } from "../../modifierGroupTypes";
import { MenuAdminApiError } from "../../types";
import { ItemModifiersSheet } from "./ItemModifiersSheet";

jest.mock("../../../../../shared/api/modifierGroups");

const mockFetch = jest.mocked(fetchItemModifiers);
const mockGroups = jest.mocked(fetchModifierGroups);
const mockPreview = jest.mocked(previewItemModifiersUpdate);
const mockUpdate = jest.mocked(updateItemModifiers);

const SAUCES = makeModifierGroupSummary({ id: 60, name: "Sauces", priority: 60 });
const ATTACHABLE: ModifierGroupSummaryTO[] = [
    ...CONVERTED_GROUPS,
    SAUCES,
    makeModifierGroupSummary({ id: 61, name: "Switched off", enabled: false }),
    makeModifierGroupSummary({ id: 62, name: "Old", archived: true }),
];

/** The five converted groups as the resolver answers for one pizza: ids 1 to 5, priorities 10 to 50. */
function resolvedFive(): ResolvedGroupTO[] {
    return CONVERTED_GROUPS.map(group =>
        makeResolvedGroup({
            groupId: group.id,
            name: group.name,
            nameAr: group.nameAr,
            kind: group.kind,
            systemKey: group.systemKey,
            pricing: group.pricing,
            min: group.min,
            max: group.max,
            priority: group.priority,
            options:
                group.kind === "REMOVE"
                    ? [makeResolvedOption({ optionId: null, componentId: 9, name: "Cheese", price: 0, keetaPrice: null })]
                    : [
                          makeResolvedOption({ optionId: group.id * 100, name: `${group.name} A`, price: 0.5, keetaPrice: 0.6 }),
                          makeResolvedOption({ optionId: group.id * 100 + 1, name: `${group.name} B`, price: 0.7, keetaPrice: null }),
                      ],
        })
    );
}

function itemWith(overrides: Partial<ItemModifiersTO> = {}): ItemModifiersTO {
    const groups = resolvedFive();
    return makeItemModifiers({
        sizes: (["S", "M", "L"] as const).map((size, index) => ({ menuItemId: 100 + index, size, groups })),
        ...overrides,
    });
}

function renderSheet(strict = false) {
    const onClose = jest.fn<void, []>();
    const onSaved = jest.fn<void, [ItemModifiersTO]>();
    const notices: MenuNotice[] = [];
    const sheet = (
        <MenuNoticeContext.Provider value={notice => void notices.push(notice)}>
            <ItemModifiersSheet open itemGroupId={10} onClose={onClose} onSaved={onSaved} />
        </MenuNoticeContext.Provider>
    );
    render(strict ? <StrictMode>{sheet}</StrictMode> : sheet);
    return { onClose, onSaved, notices };
}

function input(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function click(testId: string): void {
    fireEvent.click(screen.getByTestId(testId));
}

function isOn(testId: string): boolean {
    return input(testId).checked;
}

async function ready(): Promise<void> {
    await screen.findByTestId("item-group-1");
}

function lastRequest(): ItemModifiersRequest {
    const call = mockUpdate.mock.calls[mockUpdate.mock.calls.length - 1];
    return call[1];
}

beforeEach(() => {
    jest.resetAllMocks();
    mockFetch.mockResolvedValue(itemWith());
    mockGroups.mockResolvedValue(ATTACHABLE);
    mockPreview.mockResolvedValue(makeDryRun());
    mockUpdate.mockImplementation(async () => itemWith());
});

afterEach(() => {
    clearMatchMedia();
});

describe("ItemModifiersSheet: loading", () => {
    it("reads the item once under StrictMode and lists the groups in priority order", async () => {
        renderSheet(true);

        await ready();

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch).toHaveBeenCalledWith(10);
        const ids = screen.getAllByTestId(/^item-group-\d+$/).map(element => element.getAttribute("data-testid"));
        expect(ids).toEqual(["item-group-1", "item-group-2", "item-group-3", "item-group-4", "item-group-5"]);
        expect(screen.getByText("Pepperoni")).toBeTruthy();
        expect(screen.queryByText("Modifier groups of this item")).toBeNull();
    });

    it("orders by the effective priority and marks a hidden group as changed", async () => {
        mockFetch.mockResolvedValue(itemWith({ overrides: [makeItemOverride({ groupId: 4, hidden: true, priority: 5 })] }));
        mockGroups.mockResolvedValue(ATTACHABLE);

        renderSheet();
        await ready();

        await waitFor(() => {
            const ids = screen.getAllByTestId(/^item-group-\d+$/).map(element => element.getAttribute("data-testid"));
            expect(ids[0]).toBe("item-group-4");
        });
        expect(screen.getByTestId("item-group-changed-4").textContent).toBe("Changed");
        expect(screen.queryByTestId("item-group-changed-1")).toBeNull();
        expect(isOn("item-group-visible-4")).toBe(false);
    });

    it("shows the failure with Retry and keeps Save disabled", async () => {
        mockFetch.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Item read is down"));

        renderSheet();

        const alert = await screen.findByTestId("item-modifiers-error");
        expect(alert.textContent).toContain("Item read is down");
        expect((screen.getByTestId("item-modifiers-save") as HTMLButtonElement).disabled).toBe(true);
        click("item-modifiers-retry");
        await ready();
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("offers a size selector only for more than one size, and says the changes hold for every size", async () => {
        renderSheet();
        await ready();

        expect(screen.getByTestId("item-modifiers-size-S")).toBeTruthy();
        expect(screen.getByTestId("item-modifiers-size-L")).toBeTruthy();
        fireEvent.mouseOver(screen.getByRole("img", { name: "About Size shown" }));
        expect((await screen.findByRole("tooltip")).textContent).toContain("at every size");
    });

    it("shows the groups of the size picked in the selector", async () => {
        const small = resolvedFive().filter(group => group.groupId !== 3);
        mockFetch.mockResolvedValue(
            itemWith({
                sizes: [
                    { menuItemId: 1, size: "S", groups: small },
                    { menuItemId: 2, size: "L", groups: resolvedFive() },
                ],
            })
        );
        renderSheet();
        await ready();
        expect(screen.queryByTestId("item-group-3")).toBeNull();

        click("item-modifiers-size-L");

        expect(await screen.findByTestId("item-group-3")).toBeTruthy();
    });

    it("hides the size selector for a one-size item", async () => {
        mockFetch.mockResolvedValue(itemWith({ sizes: [{ menuItemId: 1, size: null, groups: resolvedFive() }] }));

        renderSheet();
        await ready();

        expect(screen.queryByTestId("item-modifiers-size-single")).toBeNull();
    });
});

describe("ItemModifiersSheet: saving", () => {
    it("runs the dry run, then the real PUT with no confirm, and closes with a saved notice", async () => {
        const { onClose, onSaved, notices } = renderSheet();
        await ready();
        click("item-group-visible-4");

        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockPreview.mock.invocationCallOrder[0]).toBeLessThan(mockUpdate.mock.invocationCallOrder[0]);
        expect(screen.queryByTestId("item-modifiers-warn-sheet")).toBeNull();
        expect(lastRequest()).toEqual({
            overrides: [{ groupId: 4, hidden: true, priority: null, min: null, max: null, options: [] }],
            itemGroupIds: [],
        });
        expect(onSaved).toHaveBeenCalledTimes(1);
        expect(notices).toEqual([{ kind: "saved", name: "Pepperoni", warnings: [] }]);
    });

    it("asks first on a warning, writes only after Save anyway, and keeps the draft on Go back", async () => {
        const warning = makeItemsUnorderableWarning(["Margherita"]);
        mockPreview.mockResolvedValue(makeDryRun([warning]));
        const { onClose } = renderSheet();
        await ready();
        click("item-group-visible-4");

        click("item-modifiers-save");
        await screen.findByTestId("item-modifiers-warn-sheet");
        expect(screen.getByText(warning.message)).toBeTruthy();
        expect(mockUpdate).not.toHaveBeenCalled();
        click("item-modifiers-warn-sheet-cancel");

        await waitFor(() => expect(screen.queryByTestId("item-modifiers-warn-sheet")).toBeNull());
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(isOn("item-group-visible-4")).toBe(false);
        expect(onClose).not.toHaveBeenCalled();

        click("item-modifiers-save");
        await screen.findByTestId("item-modifiers-warn-sheet");
        click("item-modifiers-warn-sheet-confirm");

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    it("sends no override for a group switched off and on again", async () => {
        const { onClose } = renderSheet();
        await ready();
        click("item-group-visible-4");
        click("item-group-visible-4");

        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().overrides).toEqual([]);
    });

    it("shows a refused PUT as a form alert and keeps the draft", async () => {
        mockUpdate.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "Priority must be 1 or more"));
        const { onClose } = renderSheet();
        await ready();
        click("item-group-visible-4");

        click("item-modifiers-save");

        const alert = await screen.findByTestId("item-modifiers-save-error");
        expect(alert.textContent).toContain("Priority must be 1 or more");
        expect(onClose).not.toHaveBeenCalled();
        expect(isOn("item-group-visible-4")).toBe(false);
    });
});

describe("ItemModifiersSheet: reorder mode", () => {
    it("shows the handles only while reordering, in place of the switches", async () => {
        renderSheet();
        await ready();
        expect(screen.queryByTestId("item-group-handle-1")).toBeNull();

        click("item-modifiers-reorder");
        expect(screen.getByTestId("item-group-handle-1")).toBeTruthy();
        expect(screen.queryByTestId("item-group-visible-1")).toBeNull();
        expect(screen.queryByTestId("item-modifiers-add-group-open")).toBeNull();
        expect(screen.getByTestId("item-modifiers-reorder").textContent).toBe("Done");

        click("item-modifiers-reorder");
        expect(screen.queryByTestId("item-group-handle-1")).toBeNull();
        expect(screen.getByTestId("item-group-visible-1")).toBeTruthy();
    });
});

describe("ItemModifiersSheet: dragging", () => {
    it("puts a group moved to the start at half of the first priority and sends only that group", async () => {
        const { onClose } = renderSheet();
        await ready();

        // Dough one place down is Garlic crust one place up: it leads, at half of Dough's 10.
        click("item-modifiers-reorder");
        fireEvent.keyDown(screen.getByTestId("item-group-handle-1"), { key: "ArrowDown" });
        await waitFor(() => {
            const ids = screen.getAllByTestId(/^item-group-\d+$/).map(element => element.getAttribute("data-testid"));
            expect(ids.slice(0, 3)).toEqual(["item-group-2", "item-group-1", "item-group-3"]);
        });
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().overrides).toEqual([{ groupId: 2, hidden: false, priority: 5, min: null, max: null, options: [] }]);
    });

    it("puts a group moved between two others at their midpoint", async () => {
        const { onClose } = renderSheet();
        await ready();

        click("item-modifiers-reorder");
        fireEvent.keyDown(screen.getByTestId("item-group-handle-4"), { key: "ArrowDown" });
        await waitFor(() => {
            const ids = screen.getAllByTestId(/^item-group-\d+$/).map(element => element.getAttribute("data-testid"));
            expect(ids[4]).toBe("item-group-4");
        });
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        // Drizzles one place down is Remove ingredients one place up: between Extras (30) and Drizzles (40).
        expect(lastRequest().overrides.map(override => [override.groupId, override.priority])).toEqual([[5, 35]]);
    });

    it("renumbers every group of the item, the ones missing from the shown size included, when there is no gap", async () => {
        // Dough (15) is on M and L only; the sheet opens on S, which has Garlic crust 20, Extras 21 and Drizzles 22.
        const at = (id: number, priority: number): ResolvedGroupTO => makeResolvedGroup({ groupId: id, name: `G${id}`, priority, options: [] });
        const small = [at(2, 20), at(3, 21), at(4, 22)];
        const rest = [at(1, 15), ...small];
        mockFetch.mockResolvedValue(
            makeItemModifiers({
                sizes: [{ menuItemId: 1, size: "S", groups: small }, { menuItemId: 2, size: "M", groups: rest }, { menuItemId: 3, size: "L", groups: rest }],
            })
        );
        const { onClose } = renderSheet();
        await screen.findByTestId("item-group-2");

        click("item-modifiers-reorder");
        fireEvent.keyDown(screen.getByTestId("item-group-handle-4"), { key: "ArrowUp" });
        await waitFor(() => {
            const ids = screen.getAllByTestId(/^item-group-\d+$/).map(element => element.getAttribute("data-testid"));
            expect(ids).toEqual(["item-group-2", "item-group-4", "item-group-3"]);
        });
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        // 1, 2, 4, 3 become 10, 20, 30, 40; Garlic crust already is 20, so it keeps inheriting.
        expect(lastRequest().overrides.map(override => [override.groupId, override.priority])).toEqual([
            [1, 10],
            [4, 30],
            [3, 40],
        ]);
    });

    it("keeps a stored priority override explicit when the group list arrives only after the drag started", async () => {
        // Group 2 is stored at 30 while its general priority is 50; a renumber puts it at 30 again, which is NOT inherited.
        const at = (id: number, priority: number): ResolvedGroupTO => makeResolvedGroup({ groupId: id, name: `G${id}`, priority, options: [] });
        const size = (menuItemId: number, size: "S" | "M" | "L") => ({ menuItemId, size, groups: [at(1, 29), at(2, 30), at(3, 31)] });
        mockFetch.mockResolvedValue(makeItemModifiers({ sizes: [size(1, "S")], overrides: [makeItemOverride({ groupId: 2, priority: 30 })] }));
        let release: (groups: ModifierGroupSummaryTO[]) => void = () => undefined;
        mockGroups.mockReturnValue(new Promise<ModifierGroupSummaryTO[]>(resolve => (release = resolve)));
        const { onClose } = renderSheet();
        await screen.findByTestId("item-group-2");

        click("item-modifiers-reorder");
        fireEvent.keyDown(screen.getByTestId("item-group-handle-3"), { key: "ArrowUp" });
        release([
            makeModifierGroupSummary({ id: 1, priority: 29 }),
            makeModifierGroupSummary({ id: 2, priority: 50 }),
            makeModifierGroupSummary({ id: 3, priority: 31 }),
        ]);
        await waitFor(() => {
            const ids = screen.getAllByTestId(/^item-group-\d+$/).map(element => element.getAttribute("data-testid"));
            expect(ids).toEqual(["item-group-1", "item-group-3", "item-group-2"]);
        });
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        const sent = lastRequest().overrides.map(override => [override.groupId, override.priority]).sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0));
        expect(sent).toEqual([
            [1, 10],
            [2, 30],
            [3, 20],
        ]);
    });

    it("shows the server's message when a drag needs the group list and it is refused", async () => {
        mockFetch.mockResolvedValue(itemWith({ overrides: [makeItemOverride({ groupId: 4, hidden: true })] }));
        mockGroups.mockRejectedValue(new MenuAdminApiError(500, null, "Groups are down"));
        renderSheet();
        await ready();

        click("item-modifiers-reorder");
        fireEvent.keyDown(screen.getByTestId("item-group-handle-1"), { key: "ArrowDown" });

        const alert = await screen.findByTestId("item-modifiers-action-error");
        expect(alert.textContent).toContain("Groups are down");
    });
});

describe("ItemModifiersSheet: group controls", () => {
    it("offers SYSTEM and REMOVE groups only the switch, and their options read-only", async () => {
        renderSheet();
        await ready();

        click("item-group-open-1");
        expect(screen.getByTestId("item-group-visible-1")).toBeTruthy();
        expect(screen.queryByTestId("item-group-min-1")).toBeNull();
        expect(screen.queryByTestId("item-option-visible-100")).toBeNull();

        click("item-group-back");
        click("item-group-open-5");
        expect(screen.queryByTestId("item-group-max-5")).toBeNull();
        expect(screen.getByTestId("item-option-component-9").textContent).toContain("Cheese");
    });

    it("opens one group as a step with Back, and keeps what was changed in it", async () => {
        renderSheet();
        await ready();

        click("item-group-open-4");
        expect(document.activeElement).toBe(screen.getByTestId("item-group-back"));
        expect(screen.queryByTestId("item-group-1")).toBeNull();
        expect(screen.queryByTestId("item-modifiers-size-S")).toBeNull();
        fireEvent.change(input("item-group-min-4"), { target: { value: "1" } });
        click("item-group-back");

        expect(document.activeElement).toBe(screen.getByTestId("item-group-open-4"));
        expect(screen.getByTestId("item-group-changed-4")).toBeTruthy();
        click("item-group-open-4");
        expect(input("item-group-min-4").value).toBe("1");
    });

    it("opens the group and the option a refused Save is about, from the list", async () => {
        renderSheet();
        await ready();
        click("item-group-open-4");
        click("item-option-toggle-400");
        click("item-option-price-switch-400");
        fireEvent.change(input("item-option-400-price-single"), { target: { value: "" } });
        click("item-group-back");

        click("item-modifiers-save");

        expect(await screen.findByTestId("item-option-price-needed-400")).toBeTruthy();
        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("moves to a size that has the group a refused Save is about", async () => {
        const small = resolvedFive().filter(group => group.groupId !== 3);
        mockFetch.mockResolvedValue(itemWith({ sizes: [{ menuItemId: 1, size: "S", groups: small }, { menuItemId: 2, size: "L", groups: resolvedFive() }] }));
        renderSheet();
        await ready();
        click("item-modifiers-size-L");
        click("item-group-open-3");
        fireEvent.change(input("item-group-max-3"), { target: { value: "0" } });
        click("item-group-back");
        click("item-modifiers-size-S");

        click("item-modifiers-save");

        expect(await screen.findByTestId("item-group-max-3")).toBeTruthy();
        expect(screen.getByText("Enter a whole number, 1 or more.")).toBeTruthy();
    });

    it("blocks a max below 1 and a max below the min, and sends nothing", async () => {
        renderSheet();
        await ready();
        click("item-group-open-4");

        fireEvent.change(input("item-group-max-4"), { target: { value: "0" } });
        click("item-modifiers-save");
        await screen.findAllByText("Enter a whole number, 1 or more.");
        fireEvent.change(input("item-group-min-4"), { target: { value: "3" } });
        fireEvent.change(input("item-group-max-4"), { target: { value: "2" } });

        expect(screen.getByText("The most cannot be below the least.")).toBeTruthy();
        click("item-modifiers-save");
        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("blocks a negative min", async () => {
        renderSheet();
        await ready();
        click("item-group-open-4");

        fireEvent.change(input("item-group-min-4"), { target: { value: "-1" } });

        expect(screen.getByText("Enter a whole number, 0 or more.")).toBeTruthy();
        click("item-modifiers-save");
        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("sends typed min and max, and a blank field as inherit", async () => {
        const { onClose } = renderSheet();
        await ready();
        click("item-group-open-4");
        expect(input("item-group-min-4").placeholder).toBe("0");

        fireEvent.change(input("item-group-min-4"), { target: { value: "1" } });
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().overrides).toEqual([{ groupId: 4, hidden: false, priority: null, min: 1, max: null, options: [] }]);
    });

    it("hides an option for this item", async () => {
        const { onClose } = renderSheet();
        await ready();
        click("item-group-open-4");

        click("item-option-visible-400");
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().overrides[0].options).toEqual([{ optionId: 400, hidden: true, isDefault: null, prices: null }]);
    });

    it("stores null when the default is set back to the inherited value", async () => {
        const { onClose } = renderSheet();
        await ready();
        click("item-group-open-4");
        click("item-option-toggle-400");
        expect(isOn("item-option-default-400")).toBe(false);

        click("item-option-default-400");
        expect(isOn("item-option-default-400")).toBe(true);
        click("item-option-default-400");
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().overrides).toEqual([]);
    });

    it("seeds a price override from the resolved price, and turning it off sends null", async () => {
        const { onClose } = renderSheet();
        await ready();
        click("item-group-open-4");

        click("item-option-toggle-400");
        click("item-option-price-switch-400");
        expect(input("item-option-400-price-single").value).toBe("0.5");
        fireEvent.change(input("item-option-400-price-single"), { target: { value: "0.8" } });
        click("item-modifiers-save");
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().overrides[0].options).toEqual([
            { optionId: 400, hidden: false, isDefault: null, prices: [{ size: null, price: 0.8, keetaPrice: 0.6, offered: true }] },
        ]);
    });

    it("turns a price override off again with no override left", async () => {
        const { onClose } = renderSheet();
        await ready();
        click("item-group-open-4");
        click("item-option-toggle-400");
        click("item-option-price-switch-400");

        click("item-option-price-switch-400");
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().overrides).toEqual([]);
    });

    it("requires a price in an override", async () => {
        renderSheet();
        await ready();
        click("item-group-open-4");
        click("item-option-toggle-400");
        click("item-option-price-switch-400");
        fireEvent.change(input("item-option-400-price-single"), { target: { value: "" } });

        click("item-modifiers-save");

        await screen.findByTestId("item-option-price-needed-400");
        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("seeds a per-size override with the sizes the option is at as offered", async () => {
        renderSheet();
        await ready();
        click("item-group-open-3");

        click("item-option-toggle-300");
        click("item-option-price-switch-300");

        expect(isOn("item-option-300-offered-S")).toBe(true);
        expect(input("item-option-300-price-M").value).toBe("0.5");
    });
});

describe("ItemModifiersSheet: reset", () => {
    const customised = () =>
        itemWith({
            overrides: [makeItemOverride({ groupId: 4, hidden: true }), makeItemOverride({ groupId: 3, min: 1 })],
            itemGroupIds: [60],
        });

    it("resets one group", async () => {
        mockFetch.mockResolvedValue(customised());
        const { onClose } = renderSheet();
        await ready();
        click("item-group-open-4");

        click("item-group-reset-4");
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().overrides.map(override => override.groupId)).toEqual([3]);
    });

    it("asks before resetting everything, and keeps the item-only groups", async () => {
        mockFetch.mockResolvedValue(customised());
        const { onClose } = renderSheet();
        await ready();

        click("item-modifiers-reset-all");
        expect(screen.getByTestId("item-modifiers-reset-sheet")).toBeTruthy();
        click("item-modifiers-reset-sheet-cancel");
        await waitFor(() => expect(screen.queryByTestId("item-modifiers-reset-sheet")).toBeNull());
        expect(screen.getByTestId("item-modifiers-reset-all")).toBeTruthy();

        click("item-modifiers-reset-all");
        click("item-modifiers-reset-sheet-confirm");
        await waitFor(() => expect(screen.queryByTestId("item-modifiers-reset-all")).toBeNull());
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest()).toEqual({ overrides: [], itemGroupIds: [60] });
    });
});

describe("ItemModifiersSheet: closing", () => {
    const CLOSERS: Array<[string, () => void]> = [
        ["the corner button", () => void fireEvent.click(screen.getByRole("button", { name: "Close" }))],
        ["Escape", () => void fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })],
        ["a tap outside", () => tapOutside()],
    ];
    function tapOutside(): void {
        const container = screen.getByRole("dialog").parentElement;
        if (container === null) throw new Error("The dialog has no container");
        fireEvent.mouseDown(container);
        fireEvent.click(container);
    }

    it.each(CLOSERS)("closes at once by %s when nothing changed", async (_label, close) => {
        const { onClose } = renderSheet();
        await ready();

        close();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(screen.queryByTestId("item-modifiers-discard-sheet")).toBeNull();
    });

    it.each(CLOSERS)("asks by %s when something changed; Keep editing keeps it, Discard closes unsaved", async (_label, close) => {
        const { onClose } = renderSheet();
        await ready();
        click("item-group-visible-4");

        close();
        await screen.findByTestId("item-modifiers-discard-sheet");
        expect(onClose).not.toHaveBeenCalled();
        click("item-modifiers-discard-sheet-cancel");
        await waitFor(() => expect(screen.queryByTestId("item-modifiers-discard-sheet")).toBeNull());
        expect(isOn("item-group-visible-4")).toBe(false);

        fireEvent.click(screen.getByRole("button", { name: "Close" }));
        await screen.findByTestId("item-modifiers-discard-sheet");
        click("item-modifiers-discard-sheet-confirm");
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("counts a figure whose field still has the focus, and takes the focus off it first", async () => {
        const { onClose } = renderSheet();
        await ready();
        click("item-group-open-4");
        const field = input("item-group-min-4");
        field.focus();
        const blurred = jest.fn<void, []>();
        field.addEventListener("blur", blurred);
        fireEvent.change(field, { target: { value: "1" } });

        fireEvent.click(screen.getByRole("button", { name: "Close" }));

        expect(await screen.findByTestId("item-modifiers-discard-sheet")).toBeTruthy();
        expect(blurred).toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("does not ask after a change was taken back", async () => {
        const { onClose } = renderSheet();
        await ready();
        click("item-group-visible-4");
        click("item-group-visible-4");

        fireEvent.click(screen.getByRole("button", { name: "Close" }));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("stays open while a save is running", async () => {
        mockUpdate.mockReturnValue(new Promise<ItemModifiersTO>(() => undefined));
        const { onClose } = renderSheet();
        await ready();
        click("item-group-visible-4");
        click("item-modifiers-save");
        await waitFor(() => expect(mockUpdate).toHaveBeenCalled());

        fireEvent.click(screen.getByRole("button", { name: "Close" }));

        expect(screen.queryByTestId("item-modifiers-discard-sheet")).toBeNull();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("closes without a question when the item could not be read", async () => {
        mockFetch.mockRejectedValue(new MenuAdminApiError(500, null, "Item read is down"));
        const { onClose } = renderSheet();
        await screen.findByTestId("item-modifiers-error");

        fireEvent.click(screen.getByRole("button", { name: "Close" }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

describe("ItemModifiersSheet: item-only groups", () => {
    it("lists only live, enabled CHOICE groups the item does not have, and adds the picked one", async () => {
        const { onClose } = renderSheet();
        await ready();

        click("item-modifiers-add-group-open");
        await screen.findByRole("option", { name: "Sauces" });
        expect(screen.queryByRole("option", { name: "Switched off" })).toBeNull();
        expect(screen.queryByRole("option", { name: "Old" })).toBeNull();
        expect(screen.queryByRole("option", { name: "Drizzles" })).toBeNull();
        fireEvent.click(screen.getByRole("option", { name: "Sauces" }));
        expect(await screen.findByTestId("item-group-60")).toBeTruthy();
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().itemGroupIds).toEqual([60]);
        expect(mockGroups).toHaveBeenCalledTimes(1);
    });

    it("makes a new group without leaving the item and adds it to the item", async () => {
        const { onClose } = renderSheet();
        await ready();
        const dips = makeModifierGroup({ id: 77, name: "Dips", attachments: [], options: [] });
        jest.mocked(createModifierGroup).mockResolvedValue(dips);
        jest.mocked(fetchModifierTargets).mockResolvedValue(makeModifierTargets());
        mockGroups.mockResolvedValue([...CONVERTED_GROUPS, makeModifierGroupSummary({ id: 77, name: "Dips", attachments: [] })]);

        click("item-modifiers-new-group");
        fireEvent.change(await screen.findByTestId("menu-modifier-group-name"), { target: { value: "Dips" } });
        click("menu-modifier-group-save");

        expect((await screen.findByTestId("item-group-77")).textContent).toContain("Dips");
        expect(onClose).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByTestId("menu-modifier-group-name")).toBeNull());
        click("item-modifiers-save");
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().itemGroupIds).toEqual([77]);
    });

    it("removes an item-only group again", async () => {
        const { onClose } = renderSheet();
        await ready();
        click("item-modifiers-add-group-open");
        fireEvent.click(await screen.findByRole("option", { name: "Sauces" }));

        click("item-group-remove-60");
        await waitFor(() => expect(screen.queryByTestId("item-group-60")).toBeNull());
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest().itemGroupIds).toEqual([]);
    });

    it("removes a group only the item attaches, drops it from the list and sends no override naming it", async () => {
        const dips = makeModifierGroupSummary({ id: 63, name: "Dips", attachments: [] });
        mockGroups.mockResolvedValue([...ATTACHABLE, dips]);
        const direct = [...resolvedFive(), makeResolvedGroup({ groupId: 63, name: "Dips", priority: 70, source: "ITEM", options: [] })];
        mockFetch.mockResolvedValue(
            itemWith({
                sizes: [{ menuItemId: 1, size: "S", groups: direct }, { menuItemId: 2, size: "M", groups: direct }],
                overrides: [makeItemOverride({ groupId: 63, hidden: true })],
                itemGroupIds: [63],
            })
        );
        const { onClose } = renderSheet();
        await ready();
        click("item-group-open-63");

        click("item-group-remove-63");
        await waitFor(() => expect(screen.queryByTestId("item-group-63")).toBeNull());
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest()).toEqual({ overrides: [], itemGroupIds: [] });
    });

    it("keeps a group the category also attaches after Remove, as a category group with its override", async () => {
        const direct = resolvedFive().map(group => (group.groupId === 4 ? { ...group, source: "ITEM" as const } : group));
        mockFetch.mockResolvedValue(
            itemWith({
                sizes: [{ menuItemId: 1, size: "S", groups: direct }, { menuItemId: 2, size: "M", groups: direct }],
                overrides: [makeItemOverride({ groupId: 4, hidden: true })],
                itemGroupIds: [4],
            })
        );
        const { onClose } = renderSheet();
        await ready();
        click("item-group-open-4");

        click("item-group-remove-4");
        await waitFor(() => expect(screen.queryByTestId("item-group-remove-4")).toBeNull());
        expect(screen.getByTestId("item-group-details-4")).toBeTruthy();
        click("item-modifiers-save");

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(lastRequest()).toEqual({
            overrides: [{ groupId: 4, hidden: true, priority: null, min: null, max: null, options: [] }],
            itemGroupIds: [],
        });
    });

    it("shows the server's message when the group list a Remove needs is refused", async () => {
        mockGroups.mockRejectedValue(new MenuAdminApiError(500, null, "Groups are down"));
        const direct = resolvedFive().map(group => (group.groupId === 4 ? { ...group, source: "ITEM" as const } : group));
        mockFetch.mockResolvedValue(itemWith({ sizes: [{ menuItemId: 1, size: "S", groups: direct }], itemGroupIds: [4] }));
        renderSheet();
        await ready();
        click("item-group-open-4");

        click("item-group-remove-4");

        const alert = await screen.findByTestId("item-modifiers-action-error");
        expect(alert.textContent).toContain("Groups are down");
        expect(screen.getByTestId("item-group-remove-4")).toBeTruthy();
    });

    it("shows a refused group list under the field", async () => {
        mockGroups.mockRejectedValue(new MenuAdminApiError(500, null, "Groups are down"));
        renderSheet();
        await ready();

        click("item-modifiers-add-group-open");

        expect(await screen.findByText("Groups are down")).toBeTruthy();
    });
});

describe.each([
    ["a phone", 360],
    ["a desktop", 1280],
])("ItemModifiersSheet on %s", (_name, width) => {
    it("renders the sheet and keeps the group picker above it", async () => {
        stubViewportWidth(width);
        renderSheet();
        await ready();
        // Long English and Arabic names wrap inside the sheet, they do not widen it.
        expect(screen.getByTestId("menu-item-modifier-groups-sheet")).toBeTruthy();

        click("item-modifiers-add-group-open");
        const popper = (await screen.findByRole("listbox")).closest(".MuiAutocomplete-popper");

        if (!(popper instanceof HTMLElement)) throw new Error("The group popper is not rendered");
        expect(Number(getComputedStyle(popper).zIndex)).toBe(SHEET_Z_INDEX + 10);
    });
});
