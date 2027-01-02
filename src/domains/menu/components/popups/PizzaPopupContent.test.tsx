import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import type { ComponentProps } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { clearMatchMedia, stubMatchMedia } from "../../../../shared/hooks/stubMatchMedia.testutil";
import { emotionRulesFor } from "../../../management/couriers/components/emotionRules.testutil";

// PizzaPopupContent renders its copy (note label, Add button) via useTranslation("menu") —
// initialize the real i18n instance so keys resolve to English, mirroring PizzaComboPopup.test.tsx.
import "../../../../shared/i18n";

// PizzaLoader (rendered while PizzaPopupContent is "loading") pulls in lottie-react, which needs
// a real <canvas> 2D context jsdom doesn't implement — same mock OrderStatusPage.test.tsx uses.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

import PizzaPopup from "./PizzaPopupContent";
import type { CartItem, ExtraIngr, Group, MenuItem } from "../../types";

type ExtraIngrFixture = ExtraIngr & { size: string; price: number };

function makeMenuItem(overrides: Partial<MenuItem> = {}): MenuItem {
    return {
        id: 1,
        name: "Pepperoni",
        category: "Pizzas",
        size: "M",
        price: 3,
        available: true,
        is_best_seller: false,
        photo: "",
        description: "Classic tomato and mozzarella",
        recipe_components: [],
        ...overrides,
    };
}

const PIZZA_M = makeMenuItem();
const GROUP: Group = { name: "Pizzas", items: [PIZZA_M] };

function makeExtra(overrides: Partial<ExtraIngrFixture> = {}): ExtraIngrFixture {
    return { id: 5, name: "Mushroom", size: "M", price: 0.5, ...overrides };
}

type PopupOverrides = Partial<Omit<ComponentProps<typeof PizzaPopup>, "onClose" | "onAddToCart" | "removeFromCart">>;

function renderPopup(extraIngredients: ExtraIngrFixture[] = [], overrides: PopupOverrides = {}) {
    const onAddToCart = jest.fn<void, [CartItem[]]>();
    const removeFromCart = jest.fn<void, [string, number, number]>();
    const onClose = jest.fn<void, []>();

    render(
        <PizzaPopup
            open
            onClose={onClose}
            group={GROUP}
            onAddToCart={onAddToCart}
            removeFromCart={removeFromCart}
            extraIngredients={extraIngredients as unknown as ExtraIngr[]}
            {...overrides}
        />
    );

    return { onAddToCart, onClose };
}

function clickAdd(): void {
    fireEvent.click(screen.getByRole("button", { name: /^Add ·/ }));
}

// PizzaPopupContent's mount effect bootstraps the TikTok pixel SDK when window.ttq is absent,
// via document.getElementsByTagName("script")[0].parentNode — jsdom has no <script> tag in the
// test document, so that lookup throws. Pre-seeding window.ttq (as production would have it
// after the real bootstrap runs once) skips that branch entirely, same as a real second mount.
beforeEach(() => {
    window.ttq = { track: jest.fn() };
});

describe("PizzaPopupContent — Margherita has no note field", () => {
    it("does not render the note field for Margherita", async () => {
        renderPopup([], { group: { name: "Pizzas", items: [makeMenuItem({ name: "Margherita" })] } });

        await screen.findByRole("button", { name: /^Add ·/ });
        expect(screen.queryByLabelText("Add a note")).toBeNull();
    });
});

describe("PizzaPopupContent — note is its own field, never folded into description", () => {
    it("puts a typed note on CartItem.note and keeps it out of the built description", async () => {
        const { onAddToCart } = renderPopup([makeExtra()]);

        fireEvent.change(await screen.findByLabelText("Add a note"), {
            target: { value: "cut in triangles please" },
        });
        fireEvent.click(screen.getByText("Mushroom"));
        clickAdd();

        expect(onAddToCart).toHaveBeenCalledTimes(1);
        const [products] = onAddToCart.mock.calls[0];
        const added = products[0];

        expect(added.note).toBe("cut in triangles please");
        expect(added.description).not.toContain("cut in triangles please");
    });

    it("builds the description from structural additions only (extras group), with no note text mixed in", async () => {
        const { onAddToCart } = renderPopup([makeExtra()]);

        fireEvent.change(await screen.findByLabelText("Add a note"), {
            target: { value: "no garlic please" },
        });
        fireEvent.click(screen.getByText("Mushroom"));
        clickAdd();

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].description).toBe("+(Mushroom)");
    });

    it("still assigns CartItem.note when the pizza has no extras at all", async () => {
        const { onAddToCart } = renderPopup();

        fireEvent.change(await screen.findByLabelText("Add a note"), {
            target: { value: "well done crust" },
        });
        clickAdd();

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].note).toBe("well done crust");
        expect(products[0].description).toBe("");
    });

    it("defaults note to an empty string when nothing is typed", async () => {
        const { onAddToCart } = renderPopup();
        await screen.findByLabelText("Add a note");

        clickAdd();

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].note).toBe("");
    });
});

// A cart line as it comes back into the popup for editing: its description is the built
// customization string, never the menu copy.
const EDIT_ITEM: CartItem = {
    id: 1,
    name: "Pepperoni",
    size: "M",
    category: "Pizzas",
    isThinDough: false,
    isGarlicCrust: false,
    extraIngredients: [],
    toppings: [],
    note: "",
    quantity: 1,
    description: "+(Mushroom)",
    amount: 3.5,
    discountAmount: 0,
    comboItems: [],
    photo: "",
};

describe("PC layout", () => {
    beforeEach(() => {
        stubMatchMedia(true);
    });

    afterEach(() => {
        clearMatchMedia();
    });

    it("renders one dialog with a single note field and Add button, and still builds the description", async () => {
        const { onAddToCart } = renderPopup([makeExtra()]);
        await screen.findByLabelText("Add a note");

        expect(screen.getByTestId("item-popup-dialog")).toBeTruthy();
        expect(screen.getAllByLabelText("Add a note")).toHaveLength(1);
        expect(screen.getAllByRole("button", { name: /^Add ·/ })).toHaveLength(1);

        fireEvent.click(screen.getByText("Mushroom"));
        clickAdd();

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].description).toBe("+(Mushroom)");
    });

    it("puts the description directly under the title, with no About block", async () => {
        renderPopup();
        await screen.findByLabelText("Add a note");

        const title = screen.getByRole("heading", { name: "Pepperoni" });
        expect(title.nextElementSibling).toBe(screen.getByText("Classic tomato and mozzarella"));
        expect(screen.queryByText("About")).toBeNull();
    });

    it("shows no description in edit mode", async () => {
        renderPopup([], { isEditMode: true, editItem: EDIT_ITEM });
        await screen.findByLabelText("Add a note");

        expect(screen.getByTestId("item-popup-dialog")).toBeTruthy();
        expect(screen.queryByText("+(Mushroom)")).toBeNull();
        expect(screen.queryByText("Classic tomato and mozzarella")).toBeNull();
    });

    it("closes the popup with the labelled close button", async () => {
        const { onClose } = renderPopup();
        await screen.findByLabelText("Add a note");

        fireEvent.click(screen.getByRole("button", { name: "Close" }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("wraps the extras row instead of scrolling it", async () => {
        renderPopup([makeExtra()]);
        await screen.findByLabelText("Add a note");

        const card = screen.getByText("Mushroom").parentElement;
        const row = card?.parentElement;
        if (row === null || row === undefined) throw new Error("Mushroom card has no row");

        expect(emotionRulesFor(row)).toContain("flex-wrap:wrap");
    });
});

describe("PizzaPopupContent — text-only mode (staff order edit)", () => {
    it("renders no pictures: no pizza photo, no garlic-crust/cherry cards' images, no extras or drizzle images", async () => {
        renderPopup([makeExtra({ photo: "/mushroom.png" } as Partial<ExtraIngrFixture>)], {
            hidePhoto: true,
            group: { name: "Pizzas", items: [makeMenuItem({ photo: "/margherita.png" })] },
            toppings: [{ id: 900, name: "Garlic", photo: "/garlic.png", price: 0.75, available: true }] as never,
        });

        expect(await screen.findByText("Mushroom")).toBeTruthy();
        expect(document.body.querySelectorAll("img")).toHaveLength(0);
    });

    it("makes Add as tall as the size switch beside it, as the combo popups do", async () => {
        renderPopup([makeExtra()], { hidePhoto: true });

        const add = await screen.findByRole("button", { name: /^Add/ });
        expect(emotionRulesFor(add)).toContain("min-height:60px");
    });

    it("lays the text cards out in a grid whose columns stretch to the row's end", async () => {
        renderPopup([makeExtra({ photo: "/mushroom.png" } as Partial<ExtraIngrFixture>)], {
            hidePhoto: true,
            group: { name: "Pizzas", items: [makeMenuItem({ photo: "/margherita.png" })] },
        });

        const card = (await screen.findByText("Mushroom")).parentElement as HTMLElement;
        const row = card.parentElement as HTMLElement;
        expect(emotionRulesFor(row)).toContain("grid-template-columns:repeat(auto-fill, minmax(120px, 1fr))");
        expect(emotionRulesFor(card)).not.toContain("width:140px");
    });
});

describe("PizzaPopupContent — extra ingredient price label", () => {
    it("shows FREE instead of +0 for an extra priced 0, e.g. Crispy Crust", async () => {
        renderPopup([makeExtra({ id: 9, name: "Crispy Crust", price: 0 })]);

        const card = (await screen.findByText("Crispy Crust")).parentElement as HTMLElement;
        expect(card.textContent).toContain("FREE");
        expect(card.textContent).not.toContain("+0");
    });

    it("keeps the +price label for a paid extra", async () => {
        renderPopup([makeExtra()]);

        const card = (await screen.findByText("Mushroom")).parentElement as HTMLElement;
        expect(card.textContent).toContain("+0.5");
        expect(card.textContent).not.toContain("FREE");
    });

    it("adds a free extra as a normal ADD customization without changing the price", async () => {
        const { onAddToCart } = renderPopup([makeExtra({ id: 9, name: "Crispy Crust", price: 0 })]);

        fireEvent.click(await screen.findByText("Crispy Crust"));
        clickAdd();

        const [products] = onAddToCart.mock.calls[0];
        expect(products[0].amount).toBe(3);
        expect(products[0].customizations).toEqual([
            { action: "ADD", extraIngrId: 9, quantity: 1, name: "Crispy Crust" },
        ]);
    });
});

describe("PizzaPopupContent — NEW extras", () => {
    it("lists a NEW extra before the others and badges it", async () => {
        renderPopup([
            makeExtra(),
            makeExtra({ id: 9, name: "Crispy Crust", price: 0, is_new: true }),
        ]);

        await screen.findByText("Crispy Crust");
        const names = screen.getAllByText(/^(Mushroom|Crispy Crust)$/).map(el => el.textContent);
        expect(names).toEqual(["Crispy Crust", "Mushroom"]);
        const badges = screen.getAllByTestId("new-badge");
        expect(badges).toHaveLength(1);
        expect(screen.getByText("Crispy Crust").parentElement?.contains(badges[0])).toBe(true);
    });
});

describe("PizzaPopupContent — garlic crust is made on traditional dough only", () => {
    it("turns a thin pizza back to traditional and blocks Thin when garlic crust is picked", async () => {
        const { onAddToCart } = renderPopup([], { isSDoughAvailable: true });

        fireEvent.click(await screen.findByRole("button", { name: "Thin" }));
        fireEvent.click(screen.getByText("Garlic Crust"));

        expect(screen.getByRole("button", { name: "Thin" })).toHaveProperty("disabled", true);
        expect(screen.getByRole("button", { name: "Traditional" }).getAttribute("aria-pressed")).toBe("true");

        clickAdd();
        const added = onAddToCart.mock.calls[0][0][0];
        expect(added.isGarlicCrust).toBe(true);
        expect(added.isThinDough).toBe(false);
        expect(added.description).not.toContain("Thin");
    });

    it("lets Thin be picked again once garlic crust is taken off", async () => {
        const { onAddToCart } = renderPopup([], { isSDoughAvailable: true });

        fireEvent.click(await screen.findByText("Garlic Crust"));
        fireEvent.click(screen.getByText("Garlic Crust"));
        fireEvent.click(screen.getByRole("button", { name: "Thin" }));

        clickAdd();
        const added = onAddToCart.mock.calls[0][0][0];
        expect(added.isGarlicCrust).toBe(false);
        expect(added.isThinDough).toBe(true);
    });
});
