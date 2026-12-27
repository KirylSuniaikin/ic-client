import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { clearMatchMedia, stubViewportWidth } from "../../../../../shared/hooks/stubMatchMedia.testutil";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import type { UseModifierTargetsResult } from "../../hooks/useModifierTargets";
import { makeModifierTargets } from "../../modifierGroupFixtures.testutil";
import type { ModifierPricing, ModifierTargetIngredientTO } from "../../modifierGroupTypes";
import type { ItemSize } from "../../types";
import { newRecipeLine, optionErrors, emptyOptionDraft } from "../../utils/modifierOptionDraft";
import type { OptionGroupContext, OptionRecipeLineDraft } from "../../utils/modifierOptionDraft";
import { OptionRecipeField } from "./OptionRecipeField";

const MOZZARELLA = { id: 1, name: "Mozzarella", unit: "GRAMS" as const };
const CHEESE_LINE: OptionRecipeLineDraft = {
    ...newRecipeLine(MOZZARELLA, "PER_SIZE"),
    amounts: [{ size: "S", amount: "10" }, { size: "M", amount: "12.5" }, { size: "L", amount: "15" }],
};

function contextOf(pricing: ModifierPricing): OptionGroupContext {
    return { pricing, max: null, otherDefaults: 0, locked: { options: false, rule: false, pricing: true, archive: false }, kind: "CHOICE" };
}

function targetsOf(overrides: Partial<UseModifierTargetsResult> = {}): UseModifierTargetsResult {
    return {
        targets: makeModifierTargets(),
        status: "ready",
        error: null,
        ensureLoaded: jest.fn<void, []>(),
        reload: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
        ...overrides,
    };
}

interface Props {
    recipe?: OptionRecipeLineDraft[];
    pricing?: ModifierPricing;
    targets?: UseModifierTargetsResult;
    attempted?: boolean;
    disabled?: boolean;
}

function renderField({ recipe = [], pricing = "PER_SIZE", targets = targetsOf(), attempted = false, disabled = false }: Props = {}) {
    const onAdd = jest.fn<void, [ModifierTargetIngredientTO]>();
    const onAmount = jest.fn<void, [number, ItemSize, string]>();
    const onRemove = jest.fn<void, [number]>();
    const errors = optionErrors({ ...emptyOptionDraft(pricing), name: "x", recipe }, contextOf(pricing)).recipe;
    render(
        <OptionRecipeField
            recipe={recipe}
            errors={errors}
            pricing={pricing}
            targets={targets}
            attempted={attempted}
            disabled={disabled}
            onAdd={onAdd}
            onAmount={onAmount}
            onRemove={onRemove}
        />
    );
    return { onAdd, onAmount, onRemove, targets };
}

function input(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

afterEach(() => {
    clearMatchMedia();
});

describe("OptionRecipeField", () => {
    it("shows only the ingredient picker when there is no recipe", () => {
        renderField();

        expect(screen.getByTestId("menu-modifier-option-recipe").textContent).toBe("Add ingredientAdd ingredient");
    });

    it("shows a line with the ingredient, its unit and one amount per size", () => {
        renderField({ recipe: [CHEESE_LINE] });

        const line = screen.getByTestId("menu-modifier-option-recipe-line-1");
        expect(line.textContent).toContain("Mozzarella");
        expect(screen.getByLabelText("Mozzarella, amount for M (g)")).toBe(input("menu-modifier-option-recipe-amount-1-M"));
        expect(within(line).getAllByText("S (g)").length).toBeGreaterThan(0);
        expect(input("menu-modifier-option-recipe-amount-1-S").value).toBe("10");
        expect(input("menu-modifier-option-recipe-amount-1-M").value).toBe("12.5");
        expect(input("menu-modifier-option-recipe-amount-1-L").value).toBe("15");
    });

    it("shows a single amount for a ONE_PRICE group", () => {
        const line = { ...newRecipeLine(MOZZARELLA, "ONE_PRICE"), amounts: [{ size: null, amount: "3" }] };
        renderField({ recipe: [line], pricing: "ONE_PRICE" });

        expect(input("menu-modifier-option-recipe-amount-1-single").value).toBe("3");
        expect(screen.queryByTestId("menu-modifier-option-recipe-amount-1-S")).toBeNull();
    });

    it.each([
        ["GRAMS", "g"],
        ["PIECES", "pcs"],
        ["ML", "ml"],
    ] as const)("labels the single amount of a %s ingredient with %s, never as a price", (unit, shown) => {
        const line = { ...newRecipeLine({ id: 1, name: "Ranch sauce", unit }, "ONE_PRICE"), amounts: [{ size: null, amount: "20" }] };
        renderField({ recipe: [line], pricing: "ONE_PRICE" });

        const text = screen.getByTestId("menu-modifier-option-recipe-line-1").textContent ?? "";
        expect(text).toContain(`Amount (${shown})`);
        expect(text).not.toContain("Price");
        expect(screen.getByLabelText(`Ranch sauce: Amount (${shown})`)).toBeTruthy();
    });

    it("reports an edited amount with its size, and a removal", () => {
        const { onAmount, onRemove } = renderField({ recipe: [CHEESE_LINE] });

        fireEvent.change(input("menu-modifier-option-recipe-amount-1-M"), { target: { value: "20" } });
        fireEvent.click(screen.getByTestId("menu-modifier-option-recipe-remove-1"));

        expect(onAmount).toHaveBeenCalledWith(1, "M", "20");
        expect(onRemove).toHaveBeenCalledWith(1);
    });

    it("reads the ingredients when the picker is first opened, not before", () => {
        const { targets } = renderField({ targets: targetsOf({ targets: null, status: "idle" }) });
        expect(targets.ensureLoaded).not.toHaveBeenCalled();

        fireEvent.mouseDown(input("menu-modifier-option-recipe-add"));

        expect(targets.ensureLoaded).toHaveBeenCalled();
    });

    it("offers each ingredient once: the ones already in the recipe are not in the picker", () => {
        renderField({ recipe: [CHEESE_LINE] });

        fireEvent.mouseDown(input("menu-modifier-option-recipe-add"));

        expect(screen.queryByRole("option", { name: "Mozzarella" })).toBeNull();
        expect(screen.getByRole("option", { name: "Pepperoni" })).toBeTruthy();
    });

    it("adds the picked ingredient, in a popper above the sheet", () => {
        stubViewportWidth(1280);
        const { onAdd } = renderField();

        fireEvent.mouseDown(input("menu-modifier-option-recipe-add"));
        const popper = screen.getByRole("listbox").closest(".MuiAutocomplete-popper");
        fireEvent.click(screen.getByRole("option", { name: "Pepperoni" }));

        if (!(popper instanceof HTMLElement)) throw new Error("The ingredient popper is not rendered");
        expect(Number(getComputedStyle(popper).zIndex)).toBe(SHEET_Z_INDEX + 10);
        expect(onAdd).toHaveBeenCalledWith({ id: 2, name: "Pepperoni", unit: "GRAMS" });
    });

    it("shows a read failure with Retry", () => {
        const targets = targetsOf({ targets: null, status: "error", error: "Could not read" });
        renderField({ targets });

        expect(screen.getByTestId("menu-modifier-option-recipe-load-error").textContent).toContain("Could not read");
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(targets.reload).toHaveBeenCalled();
    });

    it("disables every control while the sheet is locked", () => {
        renderField({ recipe: [CHEESE_LINE], disabled: true });

        expect(input("menu-modifier-option-recipe-amount-1-S").disabled).toBe(true);
        expect(input("menu-modifier-option-recipe-add").disabled).toBe(true);
        const remove = screen.getByTestId("menu-modifier-option-recipe-remove-1");
        if (!(remove instanceof HTMLButtonElement)) throw new Error("The remove control is not a button");
        expect(remove.disabled).toBe(true);
    });

    it.each([
        ["0", "Enter an amount above 0, with up to 4 decimals."],
        ["-1", "Enter an amount above 0, with up to 4 decimals."],
        ["1.23456", "Enter an amount above 0, with up to 4 decimals."],
    ])("shows the amount message for %p as typed", amount => {
        const line = { ...CHEESE_LINE, amounts: CHEESE_LINE.amounts.map(entry => (entry.size === "M" ? { ...entry, amount } : entry)) };
        renderField({ recipe: [line] });

        expect(screen.getByTestId("menu-modifier-option-recipe-error-1").textContent).toBe("Enter an amount above 0, with up to 4 decimals.");
    });

    it("waits for the first Save before asking for a missing size amount", () => {
        const line = { ...CHEESE_LINE, amounts: [{ size: "S" as const, amount: "10" }, { size: "M" as const, amount: "" }, { size: "L" as const, amount: "15" }] };

        renderField({ recipe: [line], attempted: false });
        expect(screen.queryByTestId("menu-modifier-option-recipe-error-1")).toBeNull();
    });

    it("asks for every size's amount after Save was pressed", () => {
        const line = { ...CHEESE_LINE, amounts: [{ size: "S" as const, amount: "10" }, { size: "M" as const, amount: "" }, { size: "L" as const, amount: "15" }] };
        renderField({ recipe: [line], attempted: true });

        expect(screen.getByTestId("menu-modifier-option-recipe-error-1").textContent).toBe("Enter an amount for every size.");
    });

    it("flags a duplicate ingredient", () => {
        renderField({ recipe: [CHEESE_LINE, CHEESE_LINE] });

        expect(screen.getAllByText("This ingredient is already in the recipe.")).toHaveLength(1);
    });
});
