import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import { makeItemModifiers, makeResolvedGroup, makeResolvedOption } from "../../modifierGroupFixtures.testutil";
import type { ResolvedGroupTO } from "../../modifierGroupTypes";
import { blankGroupOverride, itemGroupErrors, updateGroupOverride } from "../../utils/itemOverrideDraft";
import type { GroupOverrideDraft, ItemModifiersDraft } from "../../utils/itemOverrideDraft";
import { ItemGroupOverrideCard } from "./ItemGroupOverrideCard";

const LONG_NAME = "A very long group name that has to wrap on a phone and never push the card wider than the sheet it sits in";

interface Options {
    group?: ResolvedGroupTO;
    override?: GroupOverrideDraft | null;
    removable?: boolean;
}

function renderCard({ group = makeResolvedGroup({ groupId: 60, options: [makeResolvedOption({ optionId: 600, name: "Ranch" })] }), override = null, removable = false }: Options = {}) {
    const updates: ItemModifiersDraft[] = [];
    const onUpdate = jest.fn<void, [(draft: ItemModifiersDraft) => ItemModifiersDraft]>(change => void updates.push(change({ overrides: [], itemGroupIds: [] })));
    const onReset = jest.fn<void, [number]>();
    const onRemove = jest.fn<void, [number]>();
    render(
        <ItemGroupOverrideCard
            group={group}
            override={override}
            errors={itemGroupErrors(override ?? blankGroupOverride(group.groupId), { min: group.min, max: group.max })}
            inherited={{ min: group.min, max: group.max }}
            inheritedDefault={(_id, resolved) => resolved}
            item={makeItemModifiers()}
            attempted={false}
            removable={removable}
            disabled={false}
            handle={<span data-testid="the-handle" />}
            onUpdate={onUpdate}
            onReset={onReset}
            onRemove={onRemove}
        />
    );
    return { updates, onReset, onRemove };
}

describe("ItemGroupOverrideCard", () => {
    it("starts folded, with the switch and the handle, and unfolds to the min and max", () => {
        renderCard();

        expect(screen.getByTestId("item-group-visible-60")).toBeTruthy();
        expect(screen.getByTestId("the-handle")).toBeTruthy();
        expect(screen.queryByTestId("item-group-min-60")).toBeNull();
        fireEvent.click(screen.getByTestId("item-group-toggle-60"));

        expect((screen.getByTestId("item-group-min-60") as HTMLInputElement).placeholder).toBe("0");
        expect((screen.getByTestId("item-group-max-60") as HTMLInputElement).placeholder).toBe("∞");
    });

    it("dims a switched-off group and says so", () => {
        renderCard({ override: { ...blankGroupOverride(60), hidden: true } });

        expect(screen.getByTestId("item-group-off-60").textContent).toBe("Off for this item");
        expect((screen.getByTestId("item-group-visible-60") as HTMLInputElement).checked).toBe(false);
    });

    it("lays an OFF card out exactly like an ON one, only dimmed", () => {
        renderCard({ override: { ...blankGroupOverride(60), hidden: true } });
        const offToggle = getComputedStyle(screen.getByTestId("item-group-toggle-60"));
        const offCard = getComputedStyle(screen.getByTestId("item-group-60"));
        const offSnapshot = { justify: offToggle.justifyContent, align: offToggle.alignItems, gap: offToggle.gap, padding: offToggle.padding, cardPadding: offCard.padding, opacity: offCard.opacity };
        cleanup();
        renderCard();
        const onToggle = getComputedStyle(screen.getByTestId("item-group-toggle-60"));
        const onCard = getComputedStyle(screen.getByTestId("item-group-60"));

        expect(onToggle.justifyContent).toBe("flex-start");
        expect(offSnapshot.justify).toBe("flex-start");
        expect(offSnapshot.align).toBe(onToggle.alignItems);
        expect(offSnapshot.gap).toBe(onToggle.gap);
        expect(offSnapshot.padding).toBe(onToggle.padding);
        expect(offSnapshot.cardPadding).toBe(onCard.padding);
        expect(offSnapshot.opacity).toBe("0.65");
        expect(onCard.opacity).toBe("1");
    });

    it("reports a switch as an update of the group's override", () => {
        const { updates } = renderCard();

        fireEvent.click(screen.getByTestId("item-group-visible-60"));

        expect(updates[0].overrides).toEqual([{ ...blankGroupOverride(60), hidden: true }]);
    });

    it("shows Reset only on a customised group, and Remove only on a directly attached one", () => {
        const { onReset, onRemove } = renderCard({ override: updateGroupOverride({ overrides: [], itemGroupIds: [] }, 60, group => ({ ...group, min: "1" })).overrides[0], removable: true });
        fireEvent.click(screen.getByTestId("item-group-toggle-60"));

        fireEvent.click(screen.getByTestId("item-group-reset-60"));
        fireEvent.click(screen.getByTestId("item-group-remove-60"));

        expect(screen.getByTestId("item-group-customised-60")).toBeTruthy();
        expect(onReset).toHaveBeenCalledWith(60);
        expect(onRemove).toHaveBeenCalledWith(60);
    });

    it("has no Reset or Remove on a group that inherits everything", () => {
        renderCard();
        fireEvent.click(screen.getByTestId("item-group-toggle-60"));

        expect(screen.queryByTestId("item-group-reset-60")).toBeNull();
        expect(screen.queryByTestId("item-group-remove-60")).toBeNull();
    });

    it("lists the options of a REMOVE group read-only", () => {
        renderCard({
            group: makeResolvedGroup({ groupId: 5, kind: "REMOVE", options: [makeResolvedOption({ optionId: null, componentId: 9, name: "Cheese" })] }),
        });
        fireEvent.click(screen.getByTestId("item-group-toggle-5"));

        expect(screen.getByTestId("item-option-component-9").textContent).toContain("Cheese");
        expect(screen.queryByTestId("item-group-min-5")).toBeNull();
    });

    it("wraps long English and Arabic names instead of widening the card", () => {
        renderCard({ group: makeResolvedGroup({ groupId: 60, name: LONG_NAME, nameAr: "اسم مجموعة طويل جداً يجب أن يلتف على الهاتف ولا يوسع البطاقة أبداً", options: [] }) });

        const name = screen.getByText(LONG_NAME);

        expect(getComputedStyle(name).wordBreak).toBe("break-word");
        expect(screen.getByText(/اسم مجموعة طويل/).getAttribute("dir")).toBe("rtl");
    });
});
