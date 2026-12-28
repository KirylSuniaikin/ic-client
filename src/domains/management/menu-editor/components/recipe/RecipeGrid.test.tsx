import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React, { useCallback, useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { RecipeGrid } from "./RecipeGrid";
import { IngredientStoreProvider, useIngredientStore } from "../../context/IngredientStoreContext";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { fetchIngredients } from "../../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../../types";
import type { IngredientTO } from "../../types";
import { ruleFromCategory } from "../../utils/menuRules";
import type { CategoryRule, MenuCategory, SizeKey } from "../../utils/menuRules";
import {
    EMPTY_RECIPE,
    addRecipeRow,
    recipeErrors,
    recipeFromSizes,
    moveRecipeRows, removeRecipeRow,
    setRecipeAmount,
    setRecipeRemovable,
    setRecipeShown,
} from "../../utils/recipeDraft";
import { hintTextOf } from "../menuHint.testutil";
import type { RecipeDraft } from "../../utils/recipeDraft";
import { BUILT_IN_CATEGORIES, makeCategory, makeGroup, makeIngredient } from "../../menuEditorFixtures.testutil";
import { smallInputPaddingTop } from "../menuFieldSx.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

/** A custom category whose customers may not remove ingredients. */
const NO_REMOVAL_CUSTOM = makeCategory({ id: 10, category: "Bowls", sizes: "ONE", removableShown: false });

/** The rule the editor hands the grid: from the category's API row. */
function ruleOf(category: MenuCategory | "Bowls"): CategoryRule {
    const row = [...BUILT_IN_CATEGORIES, NO_REMOVAL_CUSTOM].find(candidate => candidate.category === category);
    if (row === undefined) throw new Error(`No category fixture named ${category}`);
    return ruleFromCategory(row);
}

const mockFetchIngredients = jest.mocked(fetchIngredients);

const MOZZARELLA = makeIngredient({ id: 7, name: "Mozzarella" });
const PEPPERONI = makeIngredient({ id: 8, name: "Pepperoni", defaultDeletable: true });
const OLIVES = makeIngredient({ id: 9, name: "Olives", unit: "PIECES", label: "Black olives", defaultDeletable: true });
const BASIL = makeIngredient({ id: 10, name: "Basil", unit: "GRAMS" });
const STORE = [MOZZARELLA, PEPPERONI, OLIVES, BASIL];

const PIZZA_KEYS: SizeKey[] = ["S", "M", "L"];
const STORED_PIZZA = recipeFromSizes(makeGroup().sizes);

/** The recipe the harness holds now, for what a test asserts about the draft rather than the screen. */
let latest: RecipeDraft = EMPTY_RECIPE;

/** Shows how far the ingredient list has got, so a test waits for the list and not for the request that fetches it. */
function StoreStatus(): React.JSX.Element {
    const { status } = useIngredientStore();
    return <span data-testid="store-status" data-status={status} />;
}

interface HarnessProps {
    category?: MenuCategory | "Bowls";
    sizeKeys?: SizeKey[];
    initial?: RecipeDraft;
    showErrors?: boolean;
    disabled?: boolean;
    variant?: "card" | "page";
    onCreate?: (typedName: string) => void;
}

function Harness({ category = "Pizzas", sizeKeys = PIZZA_KEYS, initial = STORED_PIZZA, showErrors = false, disabled = false, variant, onCreate }: HarnessProps): React.JSX.Element {
    const [recipe, setRecipe] = useState(initial);
    latest = recipe;
    const add = useCallback((ingredient: IngredientTO) => setRecipe(prev => addRecipeRow(prev, ingredient)), []);
    const remove = useCallback((componentId: number) => setRecipe(prev => removeRecipeRow(prev, componentId)), []);
    const reorder = useCallback((ids: number[]) => setRecipe(prev => moveRecipeRows(prev, ids)), []);
    const commit = useCallback((componentId: number, key: SizeKey, raw: string) => setRecipe(prev => setRecipeAmount(prev, componentId, key, raw)), []);
    const shown = useCallback((componentId: number, on: boolean) => setRecipe(prev => setRecipeShown(prev, componentId, on)), []);
    const removable = useCallback((componentId: number, on: boolean) => setRecipe(prev => setRecipeRemovable(prev, componentId, on)), []);
    const create = useCallback((typedName: string) => onCreate?.(typedName), [onCreate]);
    return (
        <IngredientStoreProvider>
            <StoreStatus />
            <RecipeGrid
                variant={variant}
                recipe={recipe}
                sizeKeys={sizeKeys}
                rule={ruleOf(category)}
                errors={recipeErrors(recipe, sizeKeys)}
                showErrors={showErrors}
                disabled={disabled}
                onAdd={add}
                onCreate={create}
                onRemove={remove}
                onReorder={reorder}
                onCommitAmount={commit}
                onShown={shown}
                onRemovable={removable}
            />
        </IngredientStoreProvider>
    );
}

function storeStatus(): string | null {
    return screen.getByTestId("store-status").getAttribute("data-status");
}

/** Renders the grid and waits for the ingredient list, so the picker is settled before a test drives it. */
async function renderGrid(props: HarnessProps = {}): Promise<void> {
    render(<Harness {...props} />);
    await waitFor(() => expect(storeStatus()).toBe("ready"));
}

function field(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function row(componentId: number): HTMLElement {
    return screen.getByTestId(`menu-recipe-row-${componentId}`);
}

function rowIds(): string[] {
    return screen.queryAllByTestId(/^menu-recipe-row-\d+$/).map(element => (element.getAttribute("data-testid") ?? "").replace("menu-recipe-row-", ""));
}

function amount(componentId: number, key: SizeKey): HTMLInputElement {
    return field(`menu-recipe-amount-${componentId}-${key}`);
}

function commitAmount(componentId: number, key: SizeKey, text: string): void {
    fireEvent.change(amount(componentId, key), { target: { value: text } });
    fireEvent.blur(amount(componentId, key));
}

/** Opens a row's "⋯", where its switches and its removal are. */
function openMenu(componentId: number): void {
    fireEvent.click(screen.getByTestId(`menu-recipe-more-${componentId}`));
}

function closeMenu(componentId: number): void {
    fireEvent.keyDown(screen.getByTestId(`menu-recipe-menu-${componentId}`), { key: "Escape" });
}

function toggle(testId: string): void {
    fireEvent.click(screen.getByTestId(testId));
}

function switchNamed(name: string): HTMLInputElement {
    const element = screen.getByRole("switch", { name });
    if (!(element instanceof HTMLInputElement)) throw new Error(`${name} is not an input`);
    return element;
}

// The picker opens when the owner puts the cursor in it; the focus has to come first, or the box would take what
// is typed for a stray value and wipe it.
async function openPicker(): Promise<HTMLElement[]> {
    fireEvent.focus(field("menu-recipe-add"));
    return screen.findAllByRole("option");
}

function typeInPicker(text: string): void {
    fireEvent.focus(field("menu-recipe-add"));
    fireEvent.change(field("menu-recipe-add"), { target: { value: text } });
}

function optionNamed(options: HTMLElement[], text: string): HTMLElement {
    const option = options.find(candidate => candidate.textContent === text);
    if (option === undefined) throw new Error(`no option reads ${text}`);
    return option;
}

beforeEach(() => {
    latest = EMPTY_RECIPE;
    mockFetchIngredients.mockResolvedValue(STORE);
});

describe("RecipeGrid: the card", () => {
    it("is a plain card titled Recipe, with nothing to fold", async () => {
        await renderGrid();

        const card = screen.getByTestId("menu-recipe");
        expect(within(card).getByRole("heading", { level: 2 }).textContent).toBe("Recipe");
        expect(screen.queryByTestId("menu-recipe-toggle")).toBeNull();
    });

    it("reads the ingredients once, when it mounts", async () => {
        await renderGrid();

        expect(mockFetchIngredients).toHaveBeenCalledTimes(1);
    });
});

describe("RecipeGrid: as the recipe screen's page", () => {
    it("has no title of its own, which the screen's top bar carries, and the same rows and picker", async () => {
        await renderGrid({ variant: "page" });

        expect(within(screen.getByTestId("menu-recipe")).queryByRole("heading")).toBeNull();
        expect(rowIds()).toEqual(["7", "8"]);
        expect(screen.getByTestId("menu-recipe-header").textContent).toBe("IngredientSML");
        expect(field("menu-recipe-add").placeholder).toBe("+ Add ingredient");
    });
});

describe("RecipeGrid: the rows", () => {
    it("shows one row per ingredient of the recipe, in the recipe's order, by name", async () => {
        await renderGrid();

        expect(rowIds()).toEqual(["7", "8"]);
        expect(within(row(7)).getByText("Mozzarella")).toBeTruthy();
        expect(within(row(8)).getByText("Pepperoni")).toBeTruthy();
    });

    it("shows the customer's label under the name when it says something else, and not when it repeats the name", async () => {
        const labelled = addRecipeRow(addRecipeRow(EMPTY_RECIPE, OLIVES), makeIngredient({ id: 11, name: "Oregano", label: "Oregano" }));
        await renderGrid({ initial: labelled });

        expect(within(row(9)).getByText("Black olives")).toBeTruthy();
        expect(within(row(11)).getAllByText("Oregano")).toHaveLength(1);
    });

    it("shows a cell per size holding the committed amount, named for assistive technology", async () => {
        await renderGrid();

        expect(amount(7, "S").value).toBe("90");
        expect(amount(7, "M").value).toBe("120");
        expect(amount(8, "L").value).toBe("75");
        expect(screen.getByRole("textbox", { name: "Mozzarella, S" })).toBe(amount(7, "S"));
        expect(screen.getByRole("textbox", { name: "Pepperoni, L" })).toBe(amount(8, "L"));
    });

    // MUI 7.3.4's small-input 1px top padding put the grams 4px above the middle of the underline field.
    it("pads every amount cell 4px from the top, valid or not, as the underline field's own padding", async () => {
        await renderGrid({ showErrors: true, initial: setRecipeAmount(STORED_PIZZA, 7, "S", "abc") });

        for (const key of PIZZA_KEYS) {
            expect(smallInputPaddingTop(amount(7, key))).toBe("4px");
            expect(smallInputPaddingTop(amount(8, key))).toBe("4px");
        }
    });

    it("leaves a cell empty, with a dash as its hint, for a size the ingredient does not use", async () => {
        const partial: RecipeDraft = setRecipeAmount(addRecipeRow(EMPTY_RECIPE, MOZZARELLA), 7, "M", "120");
        await renderGrid({ initial: partial });

        expect(amount(7, "S").value).toBe("");
        expect(amount(7, "S").placeholder).toBe("—");
        expect(amount(7, "M").value).toBe("120");
    });

    it("writes the unit beside the amounts: g, ml or pcs", async () => {
        const oil = makeIngredient({ id: 12, name: "Olive oil", unit: "ML" });
        const mixed = addRecipeRow(addRecipeRow(addRecipeRow(EMPTY_RECIPE, MOZZARELLA), OLIVES), oil);
        await renderGrid({ initial: mixed, sizeKeys: ["S"] });

        expect(within(row(7)).getByText("g")).toBeTruthy();
        expect(within(row(9)).getByText("pcs")).toBeTruthy();
        expect(within(row(12)).getByText("ml")).toBeTruthy();
        expect(within(row(7)).queryByText("ml")).toBeNull();
    });

    it("names the size columns in the header, in the order of the cells under them", async () => {
        await renderGrid();

        expect(screen.getByTestId("menu-recipe-header").textContent).toBe("IngredientSML");
        expect(within(row(7)).getAllByRole("textbox").map(cell => cell.getAttribute("data-testid"))).toEqual([
            "menu-recipe-amount-7-S",
            "menu-recipe-amount-7-M",
            "menu-recipe-amount-7-L",
        ]);
    });

    it("keeps the header in view under the top bar while the rows scroll", async () => {
        await renderGrid();

        expect(getComputedStyle(screen.getByTestId("menu-recipe-header")).position).toBe("sticky");
    });

    it("marks an ingredient customers can remove and one they do not see, and no other", async () => {
        await renderGrid({ initial: setRecipeShown(addRecipeRow(STORED_PIZZA, BASIL), 10, false) });

        expect(screen.queryByTestId("menu-recipe-mark-7")).toBeNull();
        expect(screen.getByTestId("menu-recipe-mark-8").textContent).toBe("can be removed");
        expect(screen.getByTestId("menu-recipe-mark-10").textContent).toBe("hidden");
    });

    it("names the controls of an ingredient that has a customer label by its own name, which is what the owner knows it by", async () => {
        await renderGrid({ initial: addRecipeRow(EMPTY_RECIPE, OLIVES) });

        expect(screen.getByRole("textbox", { name: "Olives, S" })).toBe(amount(9, "S"));
        fireEvent.click(screen.getByRole("button", { name: "Options for Olives" }));
        expect(screen.getByRole("dialog", { name: "Options for Olives" })).toBeTruthy();
        expect(switchNamed("Show Olives to customers")).toBe(field("menu-recipe-shown-9"));
        expect(switchNamed("Customer may remove Olives")).toBe(field("menu-recipe-removable-9"));
    });

    it("names the one column of a one-size item", async () => {
        const single = setRecipeAmount(addRecipeRow(EMPTY_RECIPE, MOZZARELLA), 7, "single", "120");
        await renderGrid({ category: "Brick Pizzas", sizeKeys: ["single"], initial: single });

        expect(within(screen.getByTestId("menu-recipe-header")).getByText("One size")).toBeTruthy();
        expect(amount(7, "single").value).toBe("120");
        expect(screen.getByRole("textbox", { name: "Mozzarella, One size" })).toBe(amount(7, "single"));
    });

    it("redraws a row that did not change when the item's sizes do, as when a new item changes category", async () => {
        // A row with no amount yet is the very same object after the change, so only the sizes can tell it to redraw.
        const idle = addRecipeRow(EMPTY_RECIPE, MOZZARELLA);
        const view = render(<Harness initial={idle} />);
        await waitFor(() => expect(storeStatus()).toBe("ready"));
        expect(amount(7, "M").value).toBe("");

        view.rerender(<Harness initial={idle} category="Brick Pizzas" sizeKeys={["single"]} />);

        expect(screen.queryByTestId("menu-recipe-amount-7-S")).toBeNull();
        expect(screen.queryByTestId("menu-recipe-amount-7-M")).toBeNull();
        expect(amount(7, "single").value).toBe("");
    });

    it("shows a recipe with no ingredient as the header and the picker alone", async () => {
        await renderGrid({ initial: EMPTY_RECIPE });

        expect(rowIds()).toEqual([]);
        expect(screen.getByTestId("menu-recipe-header")).toBeTruthy();
        expect(screen.getByTestId("menu-recipe-add")).toBeTruthy();
    });
});

describe("RecipeGrid: amounts", () => {
    it("reports an amount only when the cell is left, as typed", async () => {
        await renderGrid();

        fireEvent.change(amount(7, "S"), { target: { value: "95" } });
        expect(latest.rows[0].amounts.S).toBe("90");
        fireEvent.blur(amount(7, "S"));

        expect(latest.rows[0].amounts.S).toBe("95");
        expect(amount(7, "S").value).toBe("95");
    });

    it("hands a comma to the draft as typed, which reads it as the decimal point", async () => {
        await renderGrid();

        commitAmount(7, "L", "160,5");

        expect(latest.rows[0].amounts.L).toBe("160,5");
    });

    it("takes a size out of the ingredient's use when its cell is emptied", async () => {
        await renderGrid();

        commitAmount(8, "M", "");

        expect(latest.rows[1].amounts).toEqual({ S: "40", L: "75" });
        expect(amount(8, "M").value).toBe("");
    });

    it("changes only the cell that was edited", async () => {
        await renderGrid();

        commitAmount(7, "S", "95");

        expect(amount(7, "M").value).toBe("120");
        expect(amount(8, "S").value).toBe("40");
    });

    it("locks every cell while the editor is saving or the item is archived", async () => {
        await renderGrid({ disabled: true });

        expect(amount(7, "S").disabled).toBe(true);
        expect(amount(8, "L").disabled).toBe(true);
    });
});

describe("RecipeGrid: the switches of a category whose customers see the ingredients", () => {
    it("has a pair of switches behind each row's button, named for the ingredient and set as the row is", async () => {
        await renderGrid();
        expect(screen.queryAllByRole("switch")).toHaveLength(0);

        openMenu(7);
        expect(screen.getByTestId("menu-recipe-menu-7").textContent).toBe("Customer may removeShown to customerRemove ingredient");
        expect(switchNamed("Show Mozzarella to customers").checked).toBe(true);
        expect(switchNamed("Customer may remove Mozzarella").checked).toBe(false);
        closeMenu(7);
        await waitFor(() => expect(screen.queryByTestId("menu-recipe-menu-7")).toBeNull());

        openMenu(8);
        expect(switchNamed("Customer may remove Pepperoni").checked).toBe(true);
    });

    it("lets the customer remove an ingredient when its switch is turned on", async () => {
        await renderGrid();

        openMenu(7);
        toggle("menu-recipe-removable-7");

        expect(latest.rows[0].deletable).toBe(true);
        expect(screen.getByTestId("menu-recipe-mark-7").textContent).toBe("can be removed");
    });

    it("turns Customer may remove off, and locks it, when the ingredient is hidden", async () => {
        await renderGrid();
        openMenu(8);
        expect(field("menu-recipe-removable-8").checked).toBe(true);

        toggle("menu-recipe-shown-8");

        expect(latest.rows[1]).toMatchObject({ showToCustomer: false, deletable: false });
        expect(field("menu-recipe-shown-8").checked).toBe(false);
        expect(field("menu-recipe-removable-8").checked).toBe(false);
        expect(field("menu-recipe-removable-8").disabled).toBe(true);
    });

    it("unlocks Customer may remove again when the ingredient is shown, but leaves it off", async () => {
        await renderGrid();
        openMenu(8);
        toggle("menu-recipe-shown-8");

        toggle("menu-recipe-shown-8");

        expect(field("menu-recipe-removable-8").disabled).toBe(false);
        expect(field("menu-recipe-removable-8").checked).toBe(false);
    });

    it("locks both switches while the editor is saving or the item is archived", async () => {
        await renderGrid({ disabled: true });

        openMenu(8);
        expect(field("menu-recipe-shown-8").disabled).toBe(true);
        expect(field("menu-recipe-removable-8").disabled).toBe(true);
    });

    it("says no hint about missing switches, since none are missing", async () => {
        await renderGrid();

        expect(screen.queryByTestId("menu-recipe-info")).toBeNull();
    });
});

describe("RecipeGrid: the categories whose customers never see removal options", () => {
    const SIDES = setRecipeAmount(addRecipeRow(EMPTY_RECIPE, MOZZARELLA), 7, "single", "120");

    it("has no mark and no switch, and explains why once", async () => {
        await renderGrid({ category: "Sides", sizeKeys: ["single"], initial: setRecipeRemovable(SIDES, 7, true) });

        expect(screen.queryByTestId("menu-recipe-mark-7")).toBeNull();
        expect(screen.getByTestId("menu-recipe-header").textContent).toBe("IngredientOne size");
        expect(screen.getAllByTestId("menu-recipe-info")).toHaveLength(1);
        fireEvent.mouseOver(within(screen.getByTestId("menu-recipe-info")).getByRole("img", { name: "About Recipe" }));
        expect((await screen.findByRole("tooltip")).textContent).toBe(
            "Customers add these in one tap and never see removal options, so there are no switches here."
        );
    });

    it.each(["Sides", "Sauces", "Beverages"] as const)("does the same for %s", async category => {
        await renderGrid({ category, sizeKeys: ["single"], initial: SIDES });

        openMenu(7);
        expect(screen.queryAllByRole("switch")).toHaveLength(0);
        expect(screen.getByTestId("menu-recipe-info")).toBeTruthy();
    });

    it("still has the amount cells and the remove button", async () => {
        await renderGrid({ category: "Sides", sizeKeys: ["single"], initial: SIDES });

        expect(amount(7, "single").value).toBe("120");
        openMenu(7);
        expect(screen.getByTestId("menu-recipe-menu-7").textContent).toBe("Remove ingredient");
    });

    it.each(["Pizzas", "Brick Pizzas", "Baguette Pizzas", "Ramadan"] as const)("shows the switches for %s", async category => {
        await renderGrid({ category, sizeKeys: ["single"], initial: SIDES });

        openMenu(7);
        expect(screen.getAllByRole("switch")).toHaveLength(2);
        expect(screen.queryByTestId("menu-recipe-info")).toBeNull();
    });

    it("explains a custom category without removal in its own words, not the one-tap wording", async () => {
        await renderGrid({ category: "Bowls", sizeKeys: ["single"], initial: SIDES });

        fireEvent.mouseOver(within(screen.getByTestId("menu-recipe-info")).getByRole("img", { name: "About Recipe" }));
        expect((await screen.findByRole("tooltip")).textContent).toBe(
            "Customers cannot remove ingredients from items in this category, so there are no switches here."
        );
    });
});

describe("RecipeGrid: a category without a recipe", () => {
    it("shows the note and nothing else: no header, no rows, no picker", async () => {
        render(<Harness category="Combo Deals" sizeKeys={["S", "M", "L"]} />);
        await act(async () => undefined);

        expect(await hintTextOf("menu-recipe-info")).toBe(
            "Combo deals have no recipe: their cost comes from the items the customer picks."
        );
        expect(screen.queryByTestId("menu-recipe-header")).toBeNull();
        expect(screen.queryByTestId("menu-recipe-add")).toBeNull();
        expect(rowIds()).toEqual([]);
    });

    it("does not read the ingredients, which nothing on the card uses", async () => {
        render(<Harness category="Combo Deals" sizeKeys={["S", "M", "L"]} />);
        await act(async () => undefined);

        expect(mockFetchIngredients).not.toHaveBeenCalled();
    });
});

describe("RecipeGrid: removing an ingredient", () => {
    it("takes the row and its menu out", async () => {
        await renderGrid();

        openMenu(8);
        fireEvent.click(screen.getByRole("button", { name: "Remove ingredient" }));

        expect(screen.queryByTestId("menu-recipe-menu-8")).toBeNull();
        expect(rowIds()).toEqual(["7"]);
        expect(latest.rows.map(entry => entry.componentId)).toEqual([7]);
    });

    it("puts the ingredient back among the ones the picker offers", async () => {
        await renderGrid();
        openMenu(8);
        fireEvent.click(screen.getByTestId("menu-recipe-remove-8"));

        const options = await openPicker();

        expect(options.map(option => option.textContent)).toContain("Pepperoni");
    });

    it("locks the button while the editor is saving or the item is archived", async () => {
        await renderGrid({ disabled: true });

        openMenu(7);
        expect(screen.getByTestId("menu-recipe-remove-7").hasAttribute("disabled")).toBe(true);
    });
});

describe("RecipeGrid: adding an ingredient", () => {
    it("offers the ingredients that are not in the recipe yet, in the store's order, with the customer's label after a dot", async () => {
        await renderGrid();

        const options = await openPicker();

        expect(options.map(option => option.textContent)).toEqual(["Basil", "Olives · Black olives"]);
    });

    it("writes an ingredient whose customer label repeats its name once, with no dot", async () => {
        mockFetchIngredients.mockResolvedValue([...STORE, makeIngredient({ id: 11, name: "Oregano", label: "Oregano" })]);
        await renderGrid();

        const options = await openPicker();

        expect(options.map(option => option.textContent)).toEqual(["Basil", "Olives · Black olives", "Oregano"]);
    });

    it("adds the chosen ingredient as a row with its defaults and no amounts, and no longer offers it", async () => {
        await renderGrid();
        const options = await openPicker();

        fireEvent.click(optionNamed(options, "Olives · Black olives"));

        expect(rowIds()).toEqual(["7", "8", "9"]);
        expect(latest.rows[2]).toMatchObject({ componentId: 9, deletable: true, showToCustomer: true, amounts: {} });
        expect(amount(9, "S").value).toBe("");
        fireEvent.blur(field("menu-recipe-add"));
        const remaining = await openPicker();
        expect(remaining.map(option => option.textContent)).toEqual(["Basil"]);
    });

    it("empties the box after an ingredient is chosen", async () => {
        await renderGrid();
        typeInPicker("bas");
        const options = await screen.findAllByRole("option");
        expect(field("menu-recipe-add").value).toBe("bas");

        fireEvent.click(optionNamed(options, "Basil"));

        expect(field("menu-recipe-add").value).toBe("");
    });

    it("narrows the list to the matching ingredients as the owner types, whatever the case", async () => {
        await renderGrid();

        typeInPicker("OLI");

        const options = await screen.findAllByRole("option");
        expect(options.map(option => option.textContent)).toEqual(["Olives · Black olives", "Create “OLI”…"]);
    });

    it("finds an ingredient by its customer label", async () => {
        await renderGrid();

        typeInPicker("black");

        const options = await screen.findAllByRole("option");
        expect(options.map(option => option.textContent)).toEqual(["Olives · Black olives", "Create “black”…"]);
    });

    it("says so when every ingredient there is, is already in the recipe", async () => {
        mockFetchIngredients.mockResolvedValue([MOZZARELLA, PEPPERONI]);
        await renderGrid();

        fireEvent.focus(field("menu-recipe-add"));

        expect(await screen.findByText("No ingredients left to add.")).toBeTruthy();
    });

    it("raises the list above the editor's sheets, where it would otherwise be hidden", async () => {
        await renderGrid();
        const options = await openPicker();
        // eslint-disable-next-line testing-library/no-node-access -- the popper root is the only element that carries the stacking level
        const popper = options[0].closest(".MuiAutocomplete-popper");
        if (!(popper instanceof HTMLElement)) throw new Error("the list is not inside its popper");

        expect(Number(getComputedStyle(popper).zIndex)).toBe(SHEET_Z_INDEX + 10);
    });

    it("locks the picker while the editor is saving or the item is archived", async () => {
        await renderGrid({ disabled: true });

        expect(field("menu-recipe-add").disabled).toBe(true);
    });
});

describe("RecipeGrid: creating an ingredient on the spot", () => {
    it("offers to create the name typed when no ingredient has it", async () => {
        await renderGrid();

        typeInPicker("Truffle oil");

        const create = await screen.findByRole("option", { name: "Create “Truffle oil”…" });
        expect(create).toBeTruthy();
    });

    it("asks for the name as the server would store it: cleaned of the spaces around and inside", async () => {
        const onCreate = jest.fn<void, [string]>();
        await renderGrid({ onCreate });

        typeInPicker("   Truffle    oil ");
        fireEvent.click(await screen.findByRole("option", { name: "Create “Truffle oil”…" }));

        expect(onCreate).toHaveBeenCalledTimes(1);
        expect(onCreate).toHaveBeenCalledWith("Truffle oil");
    });

    it("adds no row by itself: the row joins once the ingredient has been made", async () => {
        const onCreate = jest.fn<void, [string]>();
        await renderGrid({ onCreate });

        typeInPicker("Truffle oil");
        fireEvent.click(await screen.findByRole("option", { name: "Create “Truffle oil”…" }));

        expect(rowIds()).toEqual(["7", "8"]);
        expect(latest.rows).toHaveLength(2);
    });

    it("empties the box once the creation was asked for", async () => {
        await renderGrid({ onCreate: jest.fn<void, [string]>() });

        typeInPicker("Truffle oil");
        fireEvent.click(await screen.findByRole("option", { name: "Create “Truffle oil”…" }));

        expect(field("menu-recipe-add").value).toBe("");
    });

    it("lists the create option after the ingredients that match, not instead of them", async () => {
        await renderGrid();

        typeInPicker("oli");

        const options = await screen.findAllByRole("option");
        expect(options.map(option => option.textContent)).toEqual(["Olives · Black olives", "Create “oli”…"]);
    });

    it.each([["mozzarella"], ["MOZZARELLA"], ["  Mozzarella  "], ["Pepperoni"], ["basil"]])(
        "does not offer to create %s, which an ingredient already has, even one already in the recipe",
        async typed => {
            await renderGrid();

            typeInPicker(typed);
            await act(async () => undefined);

            expect(screen.queryByRole("option", { name: /^Create/ })).toBeNull();
        }
    );

    it("offers nothing to create for an empty box", async () => {
        await renderGrid();

        const options = await openPicker();

        expect(options.some(option => (option.textContent ?? "").startsWith("Create"))).toBe(false);
    });

    it("offers it again for a name that merely starts like an ingredient's", async () => {
        await renderGrid();

        typeInPicker("Mozzarella di bufala");

        expect(await screen.findByRole("option", { name: "Create “Mozzarella di bufala”…" })).toBeTruthy();
    });
});

describe("RecipeGrid: the ingredient list failing to load", () => {
    it("says so beside the picker and reads again on Retry", async () => {
        mockFetchIngredients.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        render(<Harness />);

        const alert = await screen.findByTestId("menu-recipe-ingredients-error");
        expect(alert.textContent).toContain("Could not load the ingredients: Request failed (HTTP 500)");
        fireEvent.click(screen.getByTestId("menu-recipe-ingredients-retry"));

        await waitFor(() => expect(screen.queryByTestId("menu-recipe-ingredients-error")).toBeNull());
        expect(mockFetchIngredients).toHaveBeenCalledTimes(2);
        expect((await openPicker()).map(option => option.textContent)).toEqual(["Basil", "Olives · Black olives"]);
    });
});

describe("RecipeGrid: a row's problem", () => {
    // Mozzarella has no amount anywhere; Pepperoni has a zero in S and a figure with too many decimals in M.
    const BROKEN: RecipeDraft = setRecipeAmount(
        setRecipeAmount(setRecipeAmount(addRecipeRow(addRecipeRow(EMPTY_RECIPE, MOZZARELLA), PEPPERONI), 8, "S", "0"), 8, "M", "1.23456"),
        8,
        "L",
        "75"
    );

    it("is kept quiet until Save was pressed", async () => {
        await renderGrid({ initial: BROKEN, showErrors: false });

        expect(screen.queryByTestId("menu-recipe-row-error-7")).toBeNull();
        expect(screen.queryByTestId("menu-recipe-row-error-8")).toBeNull();
        expect(amount(8, "S").getAttribute("aria-invalid")).toBeNull();
    });

    it("says that a row with no amount at all needs one, or to be removed", async () => {
        await renderGrid({ initial: BROKEN, showErrors: true });

        expect(screen.getByTestId("menu-recipe-row-error-7").textContent).toBe("Enter an amount for at least one size, or remove the ingredient.");
    });

    it("says what is wrong with each bad figure, once per kind, and marks only those cells", async () => {
        await renderGrid({ initial: BROKEN, showErrors: true });

        expect(screen.getByTestId("menu-recipe-row-error-8").textContent).toBe("Must be more than 0. Use at most 4 decimals.");
        expect(amount(8, "S").getAttribute("aria-invalid")).toBe("true");
        expect(amount(8, "M").getAttribute("aria-invalid")).toBe("true");
        expect(amount(8, "L").getAttribute("aria-invalid")).toBeNull();
    });

    it("marks every cell of a row that has no amount", async () => {
        await renderGrid({ initial: BROKEN, showErrors: true });

        for (const key of PIZZA_KEYS) expect(amount(7, key).getAttribute("aria-invalid")).toBe("true");
    });

    it("names the other kinds of bad figure", async () => {
        const text = setRecipeAmount(setRecipeAmount(addRecipeRow(EMPTY_RECIPE, MOZZARELLA), 7, "S", "lots"), 7, "M", "-2");
        await renderGrid({ initial: text, showErrors: true });

        expect(screen.getByTestId("menu-recipe-row-error-7").textContent).toBe("Enter a number, such as 3.5. Cannot be below 0.");
    });

    it("clears as soon as the figure is mended", async () => {
        await renderGrid({ initial: BROKEN, showErrors: true });

        commitAmount(7, "S", "90");
        commitAmount(8, "S", "40");
        commitAmount(8, "M", "55");

        expect(screen.queryByTestId("menu-recipe-row-error-7")).toBeNull();
        expect(screen.queryByTestId("menu-recipe-row-error-8")).toBeNull();
        expect(amount(8, "S").getAttribute("aria-invalid")).toBeNull();
    });

    it("says nothing about rows that are fine", async () => {
        await renderGrid({ showErrors: true });

        expect(screen.queryByTestId(/^menu-recipe-row-error-/)).toBeNull();
    });
});

describe("the order of the ingredients", () => {
    it("moves an ingredient with the arrow keys of its handle, and keeps its amounts", async () => {
        await renderGrid();
        const before = latest.rows.map(row => row.componentId);
        const first = latest.rows[0];

        fireEvent.keyDown(screen.getByTestId(`menu-recipe-handle-${before[0]}`), { key: "ArrowDown" });

        await waitFor(() => expect(latest.rows.map(row => row.componentId)).toEqual([before[1], before[0], ...before.slice(2)]));
        expect(latest.rows[1]).toBe(first);
    });

    it("locks the handles while the form is locked", async () => {
        await renderGrid({ disabled: true });

        expect((screen.getByTestId(`menu-recipe-handle-${latest.rows[0].componentId}`) as HTMLButtonElement).disabled).toBe(true);
    });
});
