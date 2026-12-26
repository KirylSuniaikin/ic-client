import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import { makeItemModifiers, makeItemOverride, makeResolvedGroup, makeResolvedOption } from "../../modifierGroupFixtures.testutil";
import type { ItemModifiersTO, ResolvedGroupTO } from "../../modifierGroupTypes";
import { blankGroupOverride, blankOptionOverride, itemGroupErrors } from "../../utils/itemOverrideDraft";
import type { GroupOverrideDraft, ItemModifiersDraft } from "../../utils/itemOverrideDraft";
import { ItemGroupOverrideCard } from "./ItemGroupOverrideCard";

const LONG_NAME = "A very long group name that has to wrap on a phone and never push the card wider than the sheet it sits in";

interface Options {
    group?: ResolvedGroupTO;
    override?: GroupOverrideDraft | null;
    removable?: boolean;
    item?: ItemModifiersTO;
}

function renderCard({ group = makeResolvedGroup({ groupId: 60, options: [makeResolvedOption({ optionId: 600, name: "Ranch", price: 0.5 })] }), override = null, removable = false, item = makeItemModifiers() }: Options = {}) {
    const updates: ItemModifiersDraft[] = [];
    const onUpdate = jest.fn<void, [(draft: ItemModifiersDraft) => ItemModifiersDraft]>(change => void updates.push(change({ overrides: [], itemGroupIds: [] })));
    const onBack = jest.fn<void, []>();
    const onRemove = jest.fn<void, [number]>();
    render(
        <ItemGroupOverrideCard
            group={group}
            override={override}
            errors={itemGroupErrors(override ?? blankGroupOverride(group.groupId), { min: group.min, max: group.max })}
            inherited={{ min: group.min, max: group.max }}
            inheritedDefault={(_id, resolved) => resolved}
            item={item}
            size="S"
            attempted={false}
            removable={removable}
            disabled={false}
            backRef={null}
            onBack={onBack}
            onUpdate={onUpdate}
            onRemove={onRemove}
        />
    );
    return { updates, onBack, onRemove };
}

function overrideWith(change: Partial<GroupOverrideDraft>): GroupOverrideDraft {
    return { ...blankGroupOverride(60), ...change };
}

describe("ItemGroupOverrideCard", () => {
    it("shows the general rule as the grey figures of blank fields, and goes back", () => {
        const { onBack } = renderCard();

        expect((screen.getByTestId("item-group-min-60") as HTMLInputElement).placeholder).toBe("0");
        expect((screen.getByTestId("item-group-max-60") as HTMLInputElement).placeholder).toBe("∞");
        expect((screen.getByTestId("item-group-min-60") as HTMLInputElement).value).toBe("");
        fireEvent.click(screen.getByTestId("item-group-back"));

        expect(onBack).toHaveBeenCalledTimes(1);
    });

    it("marks nothing on a group that inherits everything", () => {
        renderCard();

        expect(screen.queryByText("Changed")).toBeNull();
        expect(screen.getByTestId("item-option-summary-600").textContent).toBe("0.500 BD");
    });

    it.each([
        ["a switched-off group", { hidden: true }, "item-group-off-60"],
        ["a typed most", { max: "2" }, "item-group-limits-changed-60"],
        ["a place of its own in the order", { priority: 5 }, "item-group-order-changed-60"],
        ["a hidden option", { options: [{ ...blankOptionOverride(600), hidden: true }] }, "item-option-changed-600"],
    ])("marks %s, and only that", (_label, change, testId) => {
        renderCard({ override: overrideWith(change) });

        expect(screen.getAllByText("Changed")).toHaveLength(1);
        expect(screen.getByTestId(testId).textContent).toContain("Changed");
    });

    it("shows the item's own price of an option in place of the general one", () => {
        const prices = [{ size: null, price: "0.8", keetaPrice: "", storedKeetaPrice: null, offered: true }];
        renderCard({ override: overrideWith({ options: [{ ...blankOptionOverride(600), prices }] }) });

        expect(screen.getByTestId("item-option-summary-600").textContent).toBe("0.800 BD");
    });

    it("shows no price once a stored one is undone, because the general price is not in the answer", () => {
        const stored = makeItemOverride({ groupId: 60, options: [{ optionId: 600, hidden: false, isDefault: null, prices: [{ size: null, price: 0.5, keetaPrice: null, offered: true }] }] });
        renderCard({ item: makeItemModifiers({ overrides: [stored] }) });

        expect(screen.getByTestId("item-option-summary-600").textContent).toBe("");
    });

    it("reports a switch as an update of the group's override", () => {
        const { updates } = renderCard();

        fireEvent.click(screen.getByTestId("item-group-visible-60"));

        expect(updates[0].overrides).toEqual([{ ...blankGroupOverride(60), hidden: true }]);
    });

    it("offers Remove only on a directly attached group", () => {
        const { onRemove } = renderCard({ removable: true });

        fireEvent.click(screen.getByTestId("item-group-remove-60"));

        expect(onRemove).toHaveBeenCalledWith(60);
        cleanup();
        renderCard();
        expect(screen.queryByTestId("item-group-remove-60")).toBeNull();
    });

    it("lists the options of a REMOVE group read-only", () => {
        renderCard({
            group: makeResolvedGroup({ groupId: 5, kind: "REMOVE", options: [makeResolvedOption({ optionId: null, componentId: 9, name: "Cheese" })] }),
        });

        expect(screen.getByTestId("item-option-component-9").textContent).toContain("Cheese");
        expect(screen.queryByTestId("item-group-min-5")).toBeNull();
    });

    it("wraps a long name and leaves out the Arabic one", () => {
        renderCard({ group: makeResolvedGroup({ groupId: 60, name: LONG_NAME, nameAr: "اسم مجموعة طويل", options: [] }) });

        expect(getComputedStyle(screen.getByText(LONG_NAME)).overflowWrap).toBe("anywhere");
        expect(screen.queryByText("اسم مجموعة طويل")).toBeNull();
    });
});
