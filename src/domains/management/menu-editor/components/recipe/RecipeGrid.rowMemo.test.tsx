import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React, { useCallback, useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { RecipeGrid } from "./RecipeGrid";
import { IngredientStoreProvider, useIngredientStore } from "../../context/IngredientStoreContext";
import { fetchIngredients } from "../../../../../shared/api/menuAdmin";
import type { IngredientTO } from "../../types";
import { ruleFor } from "../../utils/menuRules";
import type { SizeKey } from "../../utils/menuRules";
import {
    EMPTY_RECIPE,
    addRecipeRow,
    recipeErrors,
    moveRecipeRows, removeRecipeRow,
    setRecipeAmount,
    setRecipeRemovable,
    setRecipeShown,
} from "../../utils/recipeDraft";
import type { RecipeDraft } from "../../utils/recipeDraft";
import { BUILT_IN_CATEGORIES, makeIngredient } from "../../menuEditorFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

// Counting stand-in for the amount cell. The real one keeps its keystrokes in its own state and is not memoized, so it
// renders exactly when its row does: a count that moves for a row nobody touched is a row that re-rendered, which is
// the expensive regression this file guards (an inline arrow in the rows' map, a callback rebuilt per render).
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

const mockFetchIngredients = jest.mocked(fetchIngredients);

const MOZZARELLA = makeIngredient({ id: 7, name: "Mozzarella" });
const PEPPERONI = makeIngredient({ id: 8, name: "Pepperoni", defaultDeletable: true });
const BASIL = makeIngredient({ id: 10, name: "Basil" });
const OLIVES = makeIngredient({ id: 9, name: "Olives", unit: "PIECES" });
const KEYS: SizeKey[] = ["S", "M", "L"];
/** Once, outside the harness: the editor hands the grid the same rule object on every render. */
const PIZZA_RULE = ruleFor("Pizzas", BUILT_IN_CATEGORIES);

function recipeOfThree(): RecipeDraft {
    let recipe = EMPTY_RECIPE;
    for (const ingredient of [MOZZARELLA, PEPPERONI, BASIL]) recipe = addRecipeRow(recipe, ingredient);
    for (const row of recipe.rows) for (const key of KEYS) recipe = setRecipeAmount(recipe, row.componentId, key, "10");
    return recipe;
}

/** Basil has no amount at all, so it is the one row a Save with errors can colour. */
function recipeWithAnEmptyRow(): RecipeDraft {
    return { rows: recipeOfThree().rows.map(row => (row.componentId === 10 ? { ...row, amounts: {} } : row)) };
}

/** Shows how far the ingredient list has got, so a test waits for the list and not for the request that fetches it. */
function StoreStatus(): React.JSX.Element {
    const { status } = useIngredientStore();
    return <span data-testid="store-status" data-status={status} />;
}

function Harness({ initial, showErrors = false }: { initial: RecipeDraft; showErrors?: boolean }): React.JSX.Element {
    const [recipe, setRecipe] = useState(initial);
    const add = useCallback((ingredient: IngredientTO) => setRecipe(prev => addRecipeRow(prev, ingredient)), []);
    const remove = useCallback((componentId: number) => setRecipe(prev => removeRecipeRow(prev, componentId)), []);
    const reorder = useCallback((ids: number[]) => setRecipe(prev => moveRecipeRows(prev, ids)), []);
    const commit = useCallback((componentId: number, key: SizeKey, raw: string) => setRecipe(prev => setRecipeAmount(prev, componentId, key, raw)), []);
    const shown = useCallback((componentId: number, on: boolean) => setRecipe(prev => setRecipeShown(prev, componentId, on)), []);
    const removable = useCallback((componentId: number, on: boolean) => setRecipe(prev => setRecipeRemovable(prev, componentId, on)), []);
    return (
        <IngredientStoreProvider>
            <StoreStatus />
            <RecipeGrid
                recipe={recipe}
                sizeKeys={KEYS}
                rule={PIZZA_RULE}
                errors={recipeErrors(recipe, KEYS)}
                showErrors={showErrors}
                disabled={false}
                onAdd={add}
                onCreate={() => undefined}
                onRemove={remove}
                onReorder={reorder}
                onCommitAmount={commit}
                onShown={shown}
                onRemovable={removable}
            />
        </IngredientStoreProvider>
    );
}

async function renderHarness(initial: RecipeDraft, showErrors = false) {
    const view = render(<Harness initial={initial} showErrors={showErrors} />);
    await waitFor(() => expect(screen.getByTestId("store-status").getAttribute("data-status")).toBe("ready"));
    for (const id of Object.keys(mockCellRenders)) delete mockCellRenders[id];
    return view;
}

/** How many times the cells of one row have rendered since the counts were last cleared. */
function renders(componentId: number): number {
    return KEYS.reduce((sum, key) => sum + (mockCellRenders[`menu-recipe-amount-${componentId}-${key}`] ?? 0), 0);
}

function cellValue(componentId: number, key: SizeKey): string {
    const cell = screen.getByTestId(`menu-recipe-amount-${componentId}-${key}`);
    if (!(cell instanceof HTMLInputElement)) throw new Error("the amount cell is not an input");
    return cell.value;
}

function commitAmount(componentId: number, key: SizeKey, text: string): void {
    const cell = screen.getByTestId(`menu-recipe-amount-${componentId}-${key}`);
    fireEvent.change(cell, { target: { value: text } });
    fireEvent.blur(cell);
}

/** Opens a row's "⋯", where its switches and its removal are. */
function openMenu(componentId: number): void {
    fireEvent.click(screen.getByTestId(`menu-recipe-more-${componentId}`));
}

beforeEach(() => {
    for (const id of Object.keys(mockCellRenders)) delete mockCellRenders[id];
    mockFetchIngredients.mockResolvedValue([BASIL, MOZZARELLA, OLIVES, PEPPERONI]);
});

describe("RecipeGrid row memoization", () => {
    it("renders the edited row and none of the others when an amount is committed", async () => {
        await renderHarness(recipeOfThree());

        commitAmount(7, "S", "95");

        expect(renders(7)).toBeGreaterThan(0);
        expect(renders(8)).toBe(0);
        expect(renders(10)).toBe(0);
        expect(cellValue(8, "S")).toBe("10");
    });

    it("renders only the row whose switch was turned", async () => {
        await renderHarness(recipeOfThree());

        openMenu(10);
        fireEvent.click(screen.getByTestId("menu-recipe-shown-10"));

        expect(renders(10)).toBeGreaterThan(0);
        expect(renders(7)).toBe(0);
        expect(renders(8)).toBe(0);
    });

    it("renders only the row whose Customer may remove switch was turned", async () => {
        await renderHarness(recipeOfThree());

        openMenu(7);
        fireEvent.click(screen.getByTestId("menu-recipe-removable-7"));

        expect(renders(7)).toBeGreaterThan(0);
        expect(renders(8)).toBe(0);
        expect(renders(10)).toBe(0);
    });

    it("renders no row's cells, its own included, when a row's menu opens", async () => {
        await renderHarness(recipeOfThree());

        openMenu(7);

        expect(screen.getByTestId("menu-recipe-menu-7")).toBeTruthy();
        expect(renders(7) + renders(8) + renders(10)).toBe(0);
    });

    it("renders the rows that were already there no more when an ingredient is added", async () => {
        await renderHarness(recipeOfThree());
        fireEvent.focus(screen.getByTestId("menu-recipe-add"));

        fireEvent.click(await screen.findByRole("option", { name: "Olives" }));

        expect(screen.getByTestId("menu-recipe-row-9")).toBeTruthy();
        expect(renders(9)).toBeGreaterThan(0);
        expect(renders(7)).toBe(0);
        expect(renders(8)).toBe(0);
        expect(renders(10)).toBe(0);
    });

    it("renders the rows that stay no more when one is removed", async () => {
        await renderHarness(recipeOfThree());

        openMenu(8);
        fireEvent.click(screen.getByTestId("menu-recipe-remove-8"));

        expect(screen.queryByTestId("menu-recipe-row-8")).toBeNull();
        expect(renders(7)).toBe(0);
        expect(renders(10)).toBe(0);
    });

    it("renders only the rows with a problem when Save shows the errors, whatever the many others", async () => {
        const view = await renderHarness(recipeWithAnEmptyRow());

        view.rerender(<Harness initial={recipeWithAnEmptyRow()} showErrors />);

        expect(screen.getByTestId("menu-recipe-row-error-10")).toBeTruthy();
        expect(renders(10)).toBeGreaterThan(0);
        expect(renders(7)).toBe(0);
        expect(renders(8)).toBe(0);
    });

    it("renders no row when only the picker's box changes", async () => {
        await renderHarness(recipeOfThree());

        fireEvent.focus(screen.getByTestId("menu-recipe-add"));
        fireEvent.change(screen.getByTestId("menu-recipe-add"), { target: { value: "oli" } });

        expect(renders(7) + renders(8) + renders(10)).toBe(0);
    });

    it("does not render a row for an amount committed unchanged", async () => {
        await renderHarness(recipeOfThree());

        commitAmount(8, "M", "10");
        commitAmount(8, "M", " 10 ");

        expect(renders(7) + renders(8) + renders(10)).toBe(0);
    });
});
