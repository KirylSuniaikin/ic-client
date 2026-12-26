import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";
import { useModifierGroupsFeature } from "../../../_shared/hooks/useModifierGroupsFeature";

import { ItemEditor } from "./ItemEditor";
import { IngredientStoreProvider } from "../../context/IngredientStoreContext";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import { fetchIngredients, fetchMenuItem, previewMenuCost } from "../../../../../shared/api/menuAdmin";
import type { IBranch } from "../../../inventory/types";
import type { SizeKey } from "../../utils/menuRules";
import { BUILT_IN_CATEGORIES, makeCostLine, makeCostSummary, makeGroup } from "../../menuEditorFixtures.testutil";
import { fetchKeetaItemAvailableTime, fetchKeetaGroups, fetchKeetaProduct } from "../../../../../shared/api/keeta";
import { makeItemAvailableTime, makeProduct } from "../../../keeta/keetaCatalogFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/keeta");
jest.mock("../../../_shared/hooks/useModifierGroupsFeature");

beforeEach(() => {
    jest.mocked(useModifierGroupsFeature).mockReturnValue({ loading: false, enabled: false });
});

// Counting stand-in for the recipe's amount cell, as in RecipeGrid.rowMemo.test.tsx: the real cell renders exactly
// when its row does, so a count that moves for a row nobody touched is a row that re-rendered. The grid's own test
// holds the callbacks stable by hand; this file guards the real wiring, where the callbacks, the size keys and the
// row errors come from the item form and the editor re-renders on every keystroke of its other fields.
// Prefixed `mock*` for the hoisted factory.
const mockCellRenders: Record<string, number> = {};

jest.mock("../../../../../shared/components/DecimalCellInput", () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const react: typeof React = require("react");
    type MockCellProps = { value: string; onCommit: (raw: string) => void; inputProps?: { "data-testid"?: string } };
    return {
        DecimalCellInput: function MockDecimalCellInput({ value, onCommit, inputProps }: MockCellProps) {
            const id = inputProps?.["data-testid"] ?? "unknown";
            mockCellRenders[id] = (mockCellRenders[id] ?? 0) + 1;
            return react.createElement("input", {
                "data-testid": id,
                defaultValue: value,
                onBlur: (event: React.FocusEvent<HTMLInputElement>) => onCommit(event.target.value),
            });
        },
    };
});

const mockFetchItem = jest.mocked(fetchMenuItem);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockPreview = jest.mocked(previewMenuCost);

const KEYS: SizeKey[] = ["S", "M", "L"];

function branch(id: string, name: string): IBranch {
    return { id, externalId: id, branchNo: 1, branchName: name, locale: "en", latitude: null, longitude: null };
}
const SCOPE_BRANCHES = [branch("branch-a", "Al Hidd"), branch("branch-b", "Riffa")];

function Editor(): React.JSX.Element {
    return (
        <ManagementBranchScopeProvider branches={SCOPE_BRANCHES} homeBranch={SCOPE_BRANCHES[0]}>
            <IngredientStoreProvider>
                <ItemEditor
                    open
                    groupId={10}
                    initialCategory="Pizzas"
                    categories={BUILT_IN_CATEGORIES}
                    onSaved={() => undefined}
                    onClose={() => undefined}
                />
            </IngredientStoreProvider>
        </ManagementBranchScopeProvider>
    );
}

function clearCounts(): void {
    for (const id of Object.keys(mockCellRenders)) delete mockCellRenders[id];
}

/** Opens the stored Pepperoni pizza (ingredients 7 and 8) and forgets the renders of getting there. */
async function openEditor(): Promise<void> {
    render(<Editor />);
    await screen.findByTestId("menu-item-name");
    clearCounts();
}

/** How many times the amount cells of one ingredient's row have rendered since the counts were last cleared. */
function renders(componentId: number): number {
    return KEYS.reduce((sum, key) => sum + (mockCellRenders[`menu-recipe-amount-${componentId}-${key}`] ?? 0), 0);
}

function field(testId: string): HTMLInputElement | HTMLTextAreaElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function switchOf(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function commitAmount(componentId: number, key: SizeKey, text: string): void {
    const cell = screen.getByTestId(`menu-recipe-amount-${componentId}-${key}`);
    fireEvent.change(cell, { target: { value: text } });
    fireEvent.blur(cell);
}

beforeEach(() => {
    clearCounts();
    window.localStorage.clear();
    mockFetchItem.mockResolvedValue(makeGroup());
    jest.mocked(fetchKeetaItemAvailableTime).mockResolvedValue(makeItemAvailableTime());
    // The editor reads the item's Keeta products (one per size) and the choice groups for its Channels and Modifiers cards.
    jest.mocked(fetchKeetaProduct).mockImplementation(async id => makeProduct({ id, menuItemId: null, groups: [] }));
    jest.mocked(fetchKeetaGroups).mockResolvedValue([]);
    // The ingredient list never answers: the rows under test come from the stored item.
    mockFetchIngredients.mockReturnValue(new Promise(() => undefined));
    mockPreview.mockResolvedValue({ sizes: [{ key: "S", lines: [makeCostLine()], summary: makeCostSummary() }] });
});

describe("ItemEditor recipe row memoization", () => {
    it("renders the recipe's rows once at the opening, one cell per size, so the counts below mean something", async () => {
        render(<Editor />);
        await screen.findByTestId("menu-item-name");

        expect(renders(7)).toBeGreaterThanOrEqual(KEYS.length);
        expect(renders(8)).toBeGreaterThanOrEqual(KEYS.length);
    });

    it("renders no row while a price is typed", async () => {
        await openEditor();

        fireEvent.change(field("menu-item-price-M"), { target: { value: "4.6" } });
        fireEvent.change(field("menu-item-price-M"), { target: { value: "4.65" } });
        fireEvent.change(field("menu-item-keeta-L"), { target: { value: "6" } });

        expect(field("menu-item-price-M").value).toBe("4.65");
        expect(renders(7) + renders(8)).toBe(0);
    });

    it("renders no row while the name or a description is typed", async () => {
        await openEditor();

        fireEvent.change(field("menu-item-name"), { target: { value: "Pepperoni Special" } });
        fireEvent.change(field("menu-item-description"), { target: { value: "Spicy" } });

        expect(field("menu-item-name").value).toBe("Pepperoni Special");
        expect(renders(7) + renders(8)).toBe(0);
    });

    it("renders no row when a branch is switched on", async () => {
        await openEditor();
        expect(switchOf("menu-item-branch-branch-b").checked).toBe(false);

        fireEvent.click(switchOf("menu-item-branch-branch-b"));

        expect(switchOf("menu-item-branch-branch-b").checked).toBe(true);
        expect(renders(7) + renders(8)).toBe(0);
    });

    it("renders no row when the cost figures arrive", async () => {
        await openEditor();

        expect(await screen.findByTestId("menu-cost-S-total", {}, { timeout: 3000 })).toBeTruthy();

        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(renders(7) + renders(8)).toBe(0);
    });

    it("renders only the edited row when an amount is committed", async () => {
        await openEditor();

        commitAmount(7, "S", "95");

        expect(renders(7)).toBeGreaterThan(0);
        expect(renders(8)).toBe(0);
    });

    it("renders only the row whose switch was turned", async () => {
        await openEditor();

        fireEvent.click(screen.getByTestId("menu-recipe-more-8"));
        fireEvent.click(switchOf("menu-recipe-shown-8"));

        expect(switchOf("menu-recipe-shown-8").checked).toBe(false);
        expect(renders(8)).toBeGreaterThan(0);
        expect(renders(7)).toBe(0);
    });

    it("renders only the row with a problem when Save shows the errors", async () => {
        await openEditor();
        for (const key of KEYS) commitAmount(8, key, "");
        clearCounts();

        fireEvent.click(screen.getByTestId("menu-item-submit"));

        expect(screen.getByTestId("menu-recipe-row-error-8")).toBeTruthy();
        expect(renders(8)).toBeGreaterThan(0);
        expect(renders(7)).toBe(0);
    });
});
