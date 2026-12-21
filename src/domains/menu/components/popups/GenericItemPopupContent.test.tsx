import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";

// GenericItemPopupContent renders its copy (note label, Add button) via useTranslation("menu") —
// initialize the real i18n instance so keys resolve to English, mirroring PizzaComboPopup.test.tsx.
import "../../../../shared/i18n";

import GenericItemPopupContent from "./GenericItemPopupContent";
import type { CartItem, Group, MenuItem, PublicMenuCategory } from "../../types";
import { clearMatchMedia, stubMatchMedia } from "../../../../shared/hooks/stubMatchMedia.testutil";

function makeBrickItem(overrides: Partial<MenuItem> = {}): MenuItem {
    return {
        id: 20,
        name: "Pepperoni Detroit Brick",
        category: "Brick Pizzas",
        size: "M",
        price: 5,
        available: true,
        is_best_seller: false,
        photo: "",
        description: "Pepperoni, mozzarella, marinara",
        recipe_components: [{ id: 7, name: "Red Onion", deletable: true }],
        ...overrides,
    };
}

const BRICK = makeBrickItem();
const GROUP: Group = { name: "Detroit Brick Pizzas", items: [BRICK] };

function renderPopup() {
    const onAddToCart = jest.fn<void, [CartItem[]]>();

    render(
        <GenericItemPopupContent
            open
            onClose={jest.fn()}
            group={GROUP}
            onAddToCart={onAddToCart}
            crossSellItems={[]}
        />
    );

    return { onAddToCart };
}

function clickAdd(): void {
    fireEvent.click(screen.getByRole("button", { name: /^Add ·/ }));
}

// GenericItemPopupContent's mount effect bootstraps the TikTok pixel SDK when window.ttq is
// absent, via document.getElementsByTagName("script")[0].parentNode — jsdom has no <script> tag
// in the test document, so that lookup throws. Pre-seeding window.ttq skips that branch.
beforeEach(() => {
    window.ttq = { track: jest.fn() };
});

describe("GenericItemPopupContent — Brick Pizza note bug fix (task RW)", () => {
    it("assigns a typed note to CartItem.note for a Brick Pizza (previously silently dropped)", async () => {
        const { onAddToCart } = renderPopup();

        fireEvent.change(await screen.findByLabelText("Add a note"), {
            target: { value: "extra crispy edges" },
        });
        clickAdd();

        expect(onAddToCart).toHaveBeenCalledTimes(1);
        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].note).toBe("extra crispy edges");
    });

    it("keeps the note out of the built description (removal tokens only)", async () => {
        const { onAddToCart } = renderPopup();

        fireEvent.change(await screen.findByLabelText("Add a note"), {
            target: { value: "extra crispy edges" },
        });
        fireEvent.click(screen.getByText("Red Onion"));
        clickAdd();

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].description).toBe("-(Red Onion)");
        expect(products[0].description).not.toContain("extra crispy edges");
    });

    it("defaults note to an empty string when nothing is typed", async () => {
        const { onAddToCart } = renderPopup();
        await screen.findByLabelText("Add a note");

        clickAdd();

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].note).toBe("");
        expect(products[0].description).toBe("");
    });

    it("does not assign a note for a non-Brick item (no note field is even rendered)", async () => {
        const nonBrick = makeBrickItem({ category: "Sides", recipe_components: undefined });
        const onAddToCart = jest.fn<void, [CartItem[]]>();

        render(
            <GenericItemPopupContent
                open
                onClose={jest.fn()}
                group={{ name: "Sides", items: [nonBrick] }}
                onAddToCart={onAddToCart}
                crossSellItems={[]}
            />
        );

        expect(screen.queryByLabelText("Add a note")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: /^Add ·/ }));

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].note).toBe("");
    });
});

// The PC dialog is the same component with a different shell, so the payload must not change with it.
describe("GenericItemPopupContent — PC layout", () => {
    beforeEach(() => {
        stubMatchMedia(true);
    });

    afterEach(() => {
        clearMatchMedia();
    });

    it("keeps the Brick Pizza note and removal payload inside the PC dialog", async () => {
        const { onAddToCart } = renderPopup();

        expect(await screen.findByTestId("item-popup-dialog")).toBeTruthy();
        fireEvent.change(screen.getByLabelText("Add a note"), {
            target: { value: "extra crispy edges" },
        });
        fireEvent.click(screen.getByText("Red Onion"));
        clickAdd();

        expect(onAddToCart).toHaveBeenCalledTimes(1);
        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].note).toBe("extra crispy edges");
        expect(products[0].description).toBe("-(Red Onion)");
        expect(products[0].customizations).toEqual([
            { action: "REMOVE", componentId: 7, quantity: 1, name: "Red Onion" },
        ]);
    });

    it("renders no note field for a non-Brick item and adds it with an empty note", async () => {
        const nonBrick = makeBrickItem({ category: "Sides", recipe_components: undefined });
        const onAddToCart = jest.fn<void, [CartItem[]]>();

        render(
            <GenericItemPopupContent
                open
                onClose={jest.fn()}
                group={{ name: "Sides", items: [nonBrick] }}
                onAddToCart={onAddToCart}
                crossSellItems={[]}
            />
        );

        expect(await screen.findByTestId("item-popup-dialog")).toBeTruthy();
        expect(screen.queryByLabelText("Add a note")).toBeNull();

        clickAdd();

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].note).toBe("");
    });
});

const WRAPS: PublicMenuCategory = {
    id: 9, name: "Wraps", name_ar: "لفائف", built_in: false, sizes: "SML", removable_shown: true,
};

function wrapRow(id: number, size: string, price: number, overrides: Partial<MenuItem> = {}): MenuItem {
    return makeBrickItem({
        id, name: "Chicken Wrap", category: "Wraps", size, price,
        recipe_components: [
            { id: 1, name: "Onion", deletable: true },
            { id: 2, name: "Garlic Sauce", deletable: true },
        ],
        ...overrides,
    });
}

function renderCustom(group: Group, category: PublicMenuCategory | null = WRAPS) {
    const onAddToCart = jest.fn<void, [CartItem[]]>();
    render(
        <GenericItemPopupContent
            open
            onClose={jest.fn()}
            group={group}
            onAddToCart={onAddToCart}
            crossSellItems={[]}
            category={category}
        />
    );
    return { onAddToCart };
}

function sizeButton(size: string): HTMLElement | null {
    return screen.queryByRole("button", { name: size });
}

function addButtonText(): string {
    return screen.getByRole("button", { name: /^Add ·/ }).textContent ?? "";
}

describe("GenericItemPopupContent — custom categories", () => {
    it("shows no size selector for a built-in category, even with several rows", () => {
        const sides: PublicMenuCategory = { ...WRAPS, id: 6, name: "Sides", built_in: true };
        renderCustom(
            { name: "Chicken Wrap", items: [wrapRow(1, "S", 2, { category: "Sides" }), wrapRow(2, "M", 3, { category: "Sides" })] },
            sides,
        );

        expect(sizeButton("S")).toBeNull();
        expect(sizeButton("M")).toBeNull();
        expect(screen.queryByText("Onion")).toBeNull();
    });

    it("shows no size selector for a custom group with one size", () => {
        renderCustom({ name: "Chicken Wrap", items: [wrapRow(1, "M", 3)] });

        expect(sizeButton("M")).toBeNull();
    });

    it("sells the one available size when the others are sold out, with no selector", () => {
        const { onAddToCart } = renderCustom({
            name: "Chicken Wrap",
            items: [wrapRow(1, "S", 2, { available: false }), wrapRow(2, "M", 3), wrapRow(3, "L", 4, { available: false })],
        });

        expect(sizeButton("M")).toBeNull();
        clickAdd();

        expect(onAddToCart.mock.calls[0][0][0]).toMatchObject({ id: 2, size: "M", amount: 3 });
    });

    it("opens on the first available size in S, M, L order when S is sold out, whatever the row order", () => {
        const { onAddToCart } = renderCustom({
            name: "Chicken Wrap",
            items: [wrapRow(3, "L", 4), wrapRow(2, "M", 3), wrapRow(1, "S", 2, { available: false })],
        });

        expect(sizeButton("M")?.getAttribute("aria-pressed")).toBe("true");
        expect(addButtonText()).toContain("3.00");
        clickAdd();

        expect(onAddToCart.mock.calls[0][0][0]).toMatchObject({ id: 2, size: "M", amount: 3 });
    });

    it("keeps the raised quantity and sends no new ViewContent on a size switch", () => {
        const track = jest.fn();
        window.ttq = { track };
        const { onAddToCart } = renderCustom({
            name: "Chicken Wrap", items: [wrapRow(1, "S", 2), wrapRow(2, "M", 3)],
        });
        expect(track).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "+" }));
        fireEvent.click(screen.getByRole("button", { name: "+" }));
        const medium = sizeButton("M");
        if (!medium) throw new Error("no M size button");
        fireEvent.click(medium);

        expect(addButtonText()).toContain("9.00");
        clickAdd();
        expect(onAddToCart.mock.calls[0][0][0]).toMatchObject({ id: 2, size: "M", quantity: 3, amount: 3 });
        expect(track).toHaveBeenCalledTimes(1);
    });

    it("opens on S, and a size switch moves the price and the cart line to that row", () => {
        const { onAddToCart } = renderCustom({
            name: "Chicken Wrap", items: [wrapRow(3, "L", 4), wrapRow(1, "S", 2), wrapRow(2, "M", 3)],
        });

        expect(sizeButton("S")?.getAttribute("aria-pressed")).toBe("true");
        expect(addButtonText()).toContain("2.00");

        const medium = sizeButton("M");
        if (!medium) throw new Error("no M size button");
        fireEvent.click(medium);

        expect(addButtonText()).toContain("3.00");
        clickAdd();
        expect(onAddToCart.mock.calls[0][0][0]).toMatchObject({ id: 2, size: "M", amount: 3, note: "" });
    });

    it("keeps a removal across a size switch only where the component exists", () => {
        const { onAddToCart } = renderCustom({
            name: "Chicken Wrap",
            items: [wrapRow(1, "S", 2), wrapRow(2, "M", 3, { recipe_components: [{ id: 1, name: "Onion", deletable: true }] })],
        });

        fireEvent.click(screen.getByText("Onion"));
        fireEvent.click(screen.getByText("Garlic Sauce"));
        const medium = sizeButton("M");
        if (!medium) throw new Error("no M size button");
        fireEvent.click(medium);
        clickAdd();

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].description).toBe("-(Onion)");
        expect(products[0].customizations).toEqual([
            { action: "REMOVE", componentId: 1, quantity: 1, name: "Onion" },
        ]);
    });

    it("sends no removal and shows no removal line or note when removal is off", () => {
        const { onAddToCart } = renderCustom(
            { name: "Chicken Wrap", items: [wrapRow(1, "S", 2), wrapRow(2, "M", 3)] },
            { ...WRAPS, removable_shown: false },
        );

        expect(screen.queryByText("Onion")).toBeNull();
        expect(screen.queryByLabelText("Add a note")).toBeNull();
        clickAdd();

        expect(onAddToCart.mock.calls[0][0][0]).toMatchObject({ description: "", customizations: [], note: "" });
    });

    it("shows the removal line but no note field for a custom item with removal on", () => {
        renderCustom({ name: "Chicken Wrap", items: [wrapRow(1, "S", 2)] });

        expect(screen.getByText("Onion")).toBeTruthy();
        expect(screen.queryByLabelText("Add a note")).toBeNull();
    });
});
