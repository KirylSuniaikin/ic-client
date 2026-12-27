import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import { makeModifierTargets } from "../../modifierGroupFixtures.testutil";
import type { UseModifierTargetsResult } from "../../hooks/useModifierTargets";
import type { ModifierTargetItemTO, ModifierTargetsTO } from "../../modifierGroupTypes";
import { setPhone } from "../../../purchases/components/testMedia";
import { ItemsPicker } from "./ItemsPicker";

const COMBO_ITEM: ModifierTargetItemTO = {
    itemGroupId: 30,
    name: "Family Combo",
    nameAr: "كومبو العائلة",
    category: "Combo Deals",
    sizes: [null],
    groupCount: 0,
    overridden: true,
};
const LONG_ITEM: ModifierTargetItemTO = {
    itemGroupId: 40,
    name: "The extremely long English item name that has to wrap on a phone without pushing the badge off the screen",
    nameAr: "اسم صنف طويل جدا باللغة العربية يجب أن يلتف على الهاتف دون أن يدفع الشارة خارج الشاشة",
    category: "Drinks",
    sizes: [null],
    groupCount: 2,
    overridden: false,
};

function targetsOf(loaded: ModifierTargetsTO | null, overrides: Partial<UseModifierTargetsResult> = {}): UseModifierTargetsResult {
    return {
        targets: loaded,
        status: loaded === null ? "loading" : "ready",
        error: null,
        ensureLoaded: jest.fn<void, []>(),
        reload: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
        ...overrides,
    };
}

function renderPicker(targets: UseModifierTargetsResult, onPick = jest.fn<void, [number]>()): { onPick: typeof onPick } {
    render(<ItemsPicker open targets={targets} onClose={jest.fn<void, []>()} onPick={onPick} />);
    return { onPick };
}

function rowIds(): string[] {
    return screen.queryAllByTestId(/^menu-modifier-items-row-/).map(row => row.getAttribute("data-testid")?.replace("menu-modifier-items-row-", "") ?? "");
}

function search(text: string): void {
    fireEvent.change(screen.getByTestId("menu-modifier-items-search"), { target: { value: text } });
}

const LOADED = makeModifierTargets({ items: [...makeModifierTargets().items, COMBO_ITEM, LONG_ITEM] });

afterEach(() => {
    setPhone(false);
});

describe("ItemsPicker", () => {
    it("lists the items grouped by category in target order, with the group count", () => {
        renderPicker(targetsOf(LOADED));

        expect(rowIds()).toEqual(["10", "11", "20", "40"]);
        expect(screen.getByTestId("menu-modifier-items-category-Pizzas").textContent).toContain("Pepperoni");
        expect(screen.getByTestId("menu-modifier-items-row-10").textContent).toContain("Groups: 5");
    });

    it("builds one block per category when a category has items apart from each other", () => {
        const base = makeModifierTargets().items;
        const pizza = base.find(item => item.category === "Pizzas");
        const drink = base.find(item => item.category === "Drinks");
        if (pizza === undefined || drink === undefined) throw new Error("fixture lacks a pizza or a drink");
        const lateDrink: ModifierTargetItemTO = { ...drink, itemGroupId: 91, name: "Late drink" };
        const latePizza: ModifierTargetItemTO = { ...pizza, itemGroupId: 92, name: "Late pizza" };
        renderPicker(targetsOf(makeModifierTargets({ items: [pizza, drink, latePizza, lateDrink] })));

        expect(screen.getAllByTestId("menu-modifier-items-category-Pizzas")).toHaveLength(1);
        expect(screen.getAllByTestId("menu-modifier-items-category-Drinks")).toHaveLength(1);
        expect(rowIds()).toEqual([String(pizza.itemGroupId), "92", String(drink.itemGroupId), "91"]);
    });

    it("marks only the customised items", () => {
        renderPicker(targetsOf(LOADED));

        expect(screen.getByTestId("menu-modifier-items-customised-11").textContent).toBe("Changed");
        expect(screen.queryByTestId("menu-modifier-items-customised-10")).toBeNull();
    });

    it("leaves out the items of Combo Deals, even a customised one", () => {
        renderPicker(targetsOf(LOADED));

        expect(screen.queryByTestId("menu-modifier-items-row-30")).toBeNull();
        expect(screen.queryByTestId("menu-modifier-items-category-Combo Deals")).toBeNull();
    });

    it.each([
        ["an English name, any case", "MARGH", ["11"]],
        ["an Arabic name", "كولا", ["20"]],
        ["a name shared by nobody", "zzz", []],
    ])("filters by %s", (_label, text, expected) => {
        renderPicker(targetsOf(LOADED));

        search(text);

        expect(rowIds()).toEqual(expected);
    });

    it("drops a category with no match, and shows the empty text without an error", () => {
        renderPicker(targetsOf(LOADED));

        search("cola");
        expect(screen.queryByTestId("menu-modifier-items-category-Pizzas")).toBeNull();
        expect(screen.getByTestId("menu-modifier-items-category-Drinks")).toBeTruthy();

        search("nothing like this");
        expect(screen.getByTestId("menu-modifier-items-empty").textContent).toBe("No items match.");
        expect(screen.queryByTestId("menu-modifier-items-error")).toBeNull();
    });

    it("hands the item group id of the picked row on", () => {
        const { onPick } = renderPicker(targetsOf(LOADED));

        fireEvent.click(screen.getByTestId("menu-modifier-items-row-11"));

        expect(onPick).toHaveBeenCalledWith(11);
    });

    it("shows a spinner while the targets are being read, and the error with Retry when they fail", () => {
        const view = render(<ItemsPicker open targets={targetsOf(null)} onClose={jest.fn<void, []>()} onPick={jest.fn<void, [number]>()} />);
        expect(screen.getByTestId("menu-modifier-items-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-modifier-items-empty")).toBeNull();

        const failing = targetsOf(null, { status: "error", error: "Request failed (HTTP 500)" });
        view.rerender(<ItemsPicker open targets={failing} onClose={jest.fn<void, []>()} onPick={jest.fn<void, [number]>()} />);
        expect(screen.getByTestId("menu-modifier-items-error").textContent).toContain("Could not load the items: Request failed (HTTP 500)");
        fireEvent.click(screen.getByTestId("menu-modifier-items-retry"));

        expect(failing.reload).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["a phone", true],
        ["a desktop", false],
    ])("wraps a long name on %s, without the Arabic one", (_label, phone) => {
        setPhone(phone);
        renderPicker(targetsOf(LOADED));

        const row = screen.getByTestId("menu-modifier-items-row-40");
        expect(row.textContent).toContain(LONG_ITEM.name);
        expect(getComputedStyle(screen.getByText(LONG_ITEM.name)).overflowWrap).toBe("anywhere");
        expect(row.textContent).not.toContain(LONG_ITEM.nameAr);
        expect(screen.getByTestId("menu-modifier-items-picker")).toBeTruthy();
    });
});
