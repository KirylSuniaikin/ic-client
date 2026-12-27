import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { makeGroup as makeKeetaGroup, makeProduct } from "../../../keeta/keetaCatalogFixtures.testutil";
import { makeGroup } from "../../menuEditorFixtures.testutil";
import type { UseItemKeetaProductsResult } from "../../hooks/useItemKeetaProducts";
import { ItemModifiersCard } from "./ItemModifiersCard";

const NO_PRODUCTS: UseItemKeetaProductsResult = { status: "idle", products: [], error: null, reload: jest.fn<void, []>() };

function renderCard(overrides: Partial<React.ComponentProps<typeof ItemModifiersCard>> = {}): {
    onEditGroups: ReturnType<typeof jest.fn<void, []>>;
    onEdit: ReturnType<typeof jest.fn<void, [unknown]>>;
} {
    const onEditGroups = jest.fn<void, []>();
    const onEdit = jest.fn<void, [unknown]>();
    render(
        <ItemModifiersCard
            group={makeGroup()}
            keetaProducts={NO_PRODUCTS}
            groups={[]}
            disabled={false}
            onEdit={onEdit}
            onEditGroups={onEditGroups}
            {...overrides}
        />,
    );
    return { onEditGroups, onEdit };
}

describe("ItemModifiersCard: the entry for our channels", () => {
    it("shows Our channels with an Edit modifier groups button that calls onEditGroups", () => {
        const { onEditGroups } = renderCard();

        expect(screen.getByTestId("menu-item-modifiers-ours").textContent).toContain("Our channels");
        fireEvent.click(screen.getByTestId("menu-item-modifiers-edit-groups"));

        expect(onEditGroups).toHaveBeenCalledTimes(1);
    });

    it("puts the row above the Keeta boxes", () => {
        renderCard({ keetaProducts: { ...NO_PRODUCTS, status: "ready", products: [makeProduct({ id: 41 })] } });

        const ours = screen.getByTestId("menu-item-modifiers-ours");
        const keeta = screen.getByTestId("menu-item-modifiers-size-41");
        expect(ours.compareDocumentPosition(keeta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows what a new item is given to choose its groups with, in place of the button", () => {
        renderCard({ group: null, onEditGroups: undefined, newItemGroups: <div data-testid="stub-new-groups" /> });

        expect(screen.queryByTestId("menu-item-modifiers-edit-groups")).toBeNull();
        expect(within(screen.getByTestId("menu-item-modifiers")).getByTestId("stub-new-groups")).toBeTruthy();
    });

    it("has no row at all without onEditGroups, which is how modifier groups switched off reads", () => {
        renderCard({ onEditGroups: undefined });

        expect(screen.queryByTestId("menu-item-modifiers-ours")).toBeNull();
        expect(screen.getByTestId("menu-item-modifiers-no-product")).toBeTruthy();
    });

    it("disables the button while the editor is locked", () => {
        renderCard({ disabled: true });

        expect(screen.getByTestId("menu-item-modifiers-edit-groups").hasAttribute("disabled")).toBe(true);
    });
});

describe("ItemModifiersCard: the Keeta part is unchanged", () => {
    it("lists a Keeta product's linked groups and opens its sheet from Edit", () => {
        const product = makeProduct({ id: 41, groups: [{ groupId: 5, code: "SAUCES", displayName: "Sauces", sequence: 1 }] });
        const { onEdit } = renderCard({
            keetaProducts: { ...NO_PRODUCTS, status: "ready", products: [product] },
            groups: [makeKeetaGroup({ id: 5 })],
        });

        expect(screen.getByTestId("menu-item-modifiers-group-41-5").textContent).toContain("Sauces");
        fireEvent.click(screen.getByTestId("menu-item-modifiers-edit-41"));

        expect(onEdit).toHaveBeenCalledWith(product);
    });

    it("still tells the owner there is no Keeta product yet", () => {
        renderCard();

        expect(screen.getByTestId("menu-item-modifiers-no-product")).toBeTruthy();
    });
});
