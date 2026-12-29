import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PricingCostCardsSection from "./PricingCostCardsSection";
import type { ComponentCost, CostCardLine, MenuItemCostCard } from "../types";
import type { ProductTO } from "../../inventory/types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts.
jest.mock("../../../../shared/api/management");

import {
    getComponentCosts, getMenuCostCards, updateComponentCost, updateProductTargetPrice
} from "../../../../shared/api/management";

const mockCostCards = jest.mocked(getMenuCostCards);
const mockComponents = jest.mocked(getComponentCosts);
const mockUpdateComponentCost = jest.mocked(updateComponentCost);
const mockUpdateTargetPrice = jest.mocked(updateProductTargetPrice);

// Cards are collapsed by default, and CollapsibleCard unmounts hidden content, so a test that
// asserts on a card's contents has to open it first.
async function openCard(title: string): Promise<void> {
    await userEvent.click(await screen.findByRole("button", { name: `Expand ${title}` }));
}

function costInput(name: string): HTMLInputElement {
    const input = screen.getByLabelText(`Cost for ${name}`);
    if (!(input instanceof HTMLInputElement)) throw new Error(`Cost for ${name} is not an input`);
    return input;
}

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };

function deferred<T>(): Deferred<T> {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(res => {
        resolve = res;
    });
    return { promise, resolve };
}

describe("PricingCostCardsSection", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockCostCards.mockResolvedValue({
            cards: [], menuItemsWithoutRecipe: [],
            costing: { componentsUsed: 0, componentsResolved: 0, coveragePercent: 100, warnings: [] },
        });
        mockComponents.mockResolvedValue([]);
    });

    describe("batch recipes", () => {
        // Doughs and sauces are not menu items, so they appear on no cost card -- and they are
        // where a good deal of the cost actually is.
        const dough: ComponentCost = {
            id: 9, name: "Dough", unit: "GRAMS", productId: null, productName: null,
            productPrice: null, cost: null, batchYield: 4854, resolvedUnitCost: 0.000117,
            costSource: "BATCH",
            ingredients: [
                {
                    id: 1, ingredientProductId: 26, ingredientProductName: "Pizza Flour",
                    ingredientComponentId: null, ingredientComponentName: null,
                    amount: 3000, lineCost: 0.39,
                    unit: "GRAMS", unitCost: 0.00013, targetProductId: 26, targetUnitCost: 0.00012,
                },
            ],
        };
        const mozzarella: ComponentCost = {
            id: 10, name: "Mozarella", unit: "GRAMS", productId: 7, productName: "Mozarella",
            productPrice: 3, cost: null, batchYield: null, resolvedUnitCost: 0.003,
            costSource: "PRODUCT", ingredients: [],
        };

        const openBatches = async (): Promise<void> => {
            await openCard("🍕 Menu cost cards");
            await userEvent.click(await screen.findByRole("button", {name: "Batch recipes"}));
        };

        it("lists a component that is made from something", async () => {
            mockComponents.mockResolvedValue([dough, mozzarella]);

            render(<PricingCostCardsSection/>);
            await openBatches();

            expect(await screen.findByText("Dough")).toBeTruthy();
        });

        it("leaves out a component that is just a purchased price", async () => {
            // Mozzarella is bought, not made. Listing it under "recipes" would say it has one.
            mockComponents.mockResolvedValue([dough, mozzarella]);

            render(<PricingCostCardsSection/>);
            await openBatches();

            expect(screen.queryByText("Mozarella")).toBeNull();
        });

        it("shows the yield and the cost per kg rather than a per-gram figure", async () => {
            // 0.000117 per gram is unreadable; 0.117 per kg is the number the owner works in.
            mockComponents.mockResolvedValue([dough]);

            render(<PricingCostCardsSection/>);
            await openBatches();

            expect(await screen.findByText(/yields 4\.854 kg/)).toBeTruthy();
            expect(await screen.findByText(/0\.117 per kg/)).toBeTruthy();
        });

        it("says so plainly when nothing has a batch recipe yet", async () => {
            mockComponents.mockResolvedValue([mozzarella]);

            render(<PricingCostCardsSection/>);
            await openBatches();

            expect(await screen.findByText(/No batch recipes yet/)).toBeTruthy();
        });
    });

    describe("ingredient costs", () => {
        it("says nothing at all when every ingredient is costed", async () => {
            render(<PricingCostCardsSection/>);

            // Wait for both cost-card fetches to settle before asserting the badge is absent --
            // otherwise this would trivially pass before useCostCards() has had a chance to
            // compute uncostedCount from the (empty, in this suite's default mocks) data.
            await waitFor(() => expect(mockCostCards).toHaveBeenCalledTimes(1));
            await waitFor(() => expect(mockComponents).toHaveBeenCalledTimes(1));

            expect(screen.queryByText(/ingredients with no cost/)).toBeNull();
        });

        it("warns with the count when ingredients have no cost", async () => {
            mockComponents.mockResolvedValue([
                {
                    id: 5, name: "Oregano", unit: "GRAMS", productId: null, productName: null,
                    productPrice: null, cost: null, batchYield: null, ingredients: [],
                    resolvedUnitCost: 0, costSource: "MISSING",
                },
            ]);

            render(<PricingCostCardsSection/>);

            // Rides as a badge on the Menu cost cards header now, not a card of its own above
            // the report.
            expect(await screen.findByText(/1 ingredients with no cost/)).toBeTruthy();
        });
    });

    // Saving a cost from here must still trigger the Business Stats refresh — but only when the
    // caller (StatisticsComponent) handed one down, which it only does for OWNER. See
    // task-spec.md §4 item 12 and §6 step 4 of the Frontend algorithm.
    describe("saving a cost", () => {
        const oregano: ComponentCost = {
            id: 5, name: "Oregano", unit: "GRAMS", productId: null, productName: null,
            productPrice: null, cost: null, batchYield: null, ingredients: [],
            resolvedUnitCost: 0, costSource: "MISSING",
        };
        const basil: ComponentCost = { ...oregano, id: 6, name: "Basil" };

        const openDrawer = async (): Promise<void> => {
            const badge = await screen.findByText(/1 ingredients with no cost/);
            await userEvent.click(badge);
        };

        it("calls onCostSaved after the cost update resolves, when a callback was passed (OWNER)", async () => {
            mockComponents.mockResolvedValue([oregano]);
            mockUpdateComponentCost.mockResolvedValue({
                ...oregano, cost: 5, costSource: "MANUAL", resolvedUnitCost: 0.005,
            });
            const onCostSaved = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);

            render(<PricingCostCardsSection onCostSaved={onCostSaved}/>);
            await openDrawer();

            await userEvent.type(await screen.findByLabelText("Cost for Oregano"), "5{Enter}");

            await waitFor(() => expect(mockUpdateComponentCost)
                .toHaveBeenCalledWith(5, {cost: 5, clearCost: false}));
            await waitFor(() => expect(onCostSaved).toHaveBeenCalledTimes(1));
        });

        it("releases the field once the cost is saved, without waiting for onCostSaved", async () => {
            // onCostSaved recomputes the whole Business Stats report; the drawer used to hold the
            // field (and the typed draft) until that finished.
            mockComponents.mockResolvedValue([oregano]);
            mockUpdateComponentCost.mockResolvedValue({
                ...oregano, cost: 5, costSource: "MANUAL", resolvedUnitCost: 0.005,
            });
            const onCostSaved = jest.fn<Promise<void>, []>().mockReturnValue(new Promise<void>(() => undefined));

            render(<PricingCostCardsSection onCostSaved={onCostSaved}/>);
            await openDrawer();
            await userEvent.type(await screen.findByLabelText("Cost for Oregano"), "5{Enter}");

            await waitFor(() => expect(onCostSaved).toHaveBeenCalledTimes(1));
            await waitFor(() => expect(costInput("Oregano").disabled).toBe(false));
        });

        it("saves once when Enter is pressed and the field is touched again while the save is in flight", async () => {
            // Enter used to save AND leave the field focused with the draft still in it, so the
            // blur that followed sent the same cost a second time.
            mockComponents.mockResolvedValue([oregano]);
            const save = deferred<ComponentCost>();
            mockUpdateComponentCost.mockReturnValue(save.promise);

            render(<PricingCostCardsSection/>);
            await openDrawer();
            await userEvent.type(await screen.findByLabelText("Cost for Oregano"), "5{Enter}");
            userEvent.click(costInput("Oregano"));
            userEvent.tab();

            expect(costInput("Oregano").value).toBe("5");
            await act(async () => save.resolve({ ...oregano, cost: 5, costSource: "MANUAL", resolvedUnitCost: 0.005 }));

            await waitFor(() => expect(costInput("Oregano").disabled).toBe(false));
            expect(mockUpdateComponentCost).toHaveBeenCalledTimes(1);
            expect(mockUpdateComponentCost).toHaveBeenCalledWith(5, {cost: 5, clearCost: false});
        });

        it("sends nothing when the field is left with the stored cost in it", async () => {
            // Basil only keeps the "no cost" badge, the way into the drawer, on screen.
            mockComponents.mockResolvedValue([{ ...oregano, cost: 5, costSource: "MANUAL" }, basil]);

            render(<PricingCostCardsSection/>);
            await openDrawer();
            userEvent.click(await screen.findByLabelText("Cost for Oregano"));
            userEvent.tab();
            userEvent.clear(costInput("Oregano"));
            await userEvent.type(costInput("Oregano"), "5.000{Enter}");

            expect(mockUpdateComponentCost).not.toHaveBeenCalled();
            expect(costInput("Oregano").value).toBe("5");
        });

        it("reads a comma as the decimal point", async () => {
            mockComponents.mockResolvedValue([oregano]);
            mockUpdateComponentCost.mockResolvedValue({
                ...oregano, cost: 12.5, costSource: "MANUAL", resolvedUnitCost: 0.0125,
            });

            render(<PricingCostCardsSection/>);
            await openDrawer();
            await userEvent.type(await screen.findByLabelText("Cost for Oregano"), "12,5{Enter}");

            await waitFor(() => expect(mockUpdateComponentCost)
                .toHaveBeenCalledWith(5, {cost: 12.5, clearCost: false}));
        });

        it("keeps what was typed and says so when the input is not a number, instead of dropping it", async () => {
            mockComponents.mockResolvedValue([oregano]);

            render(<PricingCostCardsSection/>);
            await openDrawer();
            await userEvent.type(await screen.findByLabelText("Cost for Oregano"), "abc{Enter}");

            expect(await screen.findByText("Not saved: the cost is not a number.")).toBeTruthy();
            expect(costInput("Oregano").value).toBe("abc");
            expect(mockUpdateComponentCost).not.toHaveBeenCalled();
        });

        it("refuses a negative cost", async () => {
            mockComponents.mockResolvedValue([oregano]);

            render(<PricingCostCardsSection/>);
            await openDrawer();
            await userEvent.type(await screen.findByLabelText("Cost for Oregano"), "-3{Enter}");

            expect(await screen.findByText("Not saved: the cost cannot be negative.")).toBeTruthy();
            expect(mockUpdateComponentCost).not.toHaveBeenCalled();
        });

        it("keeps the typed cost and says why when the server refuses it", async () => {
            // The hook used to swallow the failure, so the drawer dropped the draft and showed the
            // old cost again as if it had been saved.
            mockComponents.mockResolvedValue([oregano]);
            mockUpdateComponentCost.mockRejectedValue(new Error("the server had a problem — try again in a minute"));
            const onCostSaved = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);

            render(<PricingCostCardsSection onCostSaved={onCostSaved}/>);
            await openDrawer();
            await userEvent.type(await screen.findByLabelText("Cost for Oregano"), "5{Enter}");

            expect(await screen.findByText("Not saved: the server had a problem — try again in a minute")).toBeTruthy();
            expect(costInput("Oregano").value).toBe("5");
            expect(costInput("Oregano").disabled).toBe(false);
            expect(onCostSaved).not.toHaveBeenCalled();
        });

        it("saves and refreshes locally without error when no onCostSaved was passed (MANAGER/SUPER_MANAGER)", async () => {
            // StatisticsComponent hands down undefined for these roles so the OWNER-only report
            // endpoint is never hit. The save itself must still complete and the drawer must still
            // reflect the new cost.
            mockComponents.mockResolvedValue([oregano]);
            mockUpdateComponentCost.mockResolvedValue({
                ...oregano, cost: 5, costSource: "MANUAL", resolvedUnitCost: 0.005,
            });

            render(<PricingCostCardsSection/>);
            await openDrawer();

            await userEvent.type(await screen.findByLabelText("Cost for Oregano"), "5{Enter}");

            await waitFor(() => expect(mockUpdateComponentCost)
                .toHaveBeenCalledWith(5, {cost: 5, clearCost: false}));
            // setComponentCost refetches both cost-card sources on a successful save (mount fetch
            // + this refetch = 2 calls each), proving the save flow ran to completion locally
            // with no callback to await.
            await waitFor(() => expect(mockComponents).toHaveBeenCalledTimes(2));
            expect(mockCostCards).toHaveBeenCalledTimes(2);
        });
    });
});

describe("PricingCostCardsSection — Expand all / Collapse all", () => {
    const card = (menuItemId: number, name: string, category: string): MenuItemCostCard => ({
        menuItemId, category, name, size: null, salePrice: 3, lines: [],
        totalCost: 1, grossProfit: 2, foodCostPercent: 33.3, complete: true,
    });
    const summary = (name: string): HTMLElement => screen.getByRole("button", { name: new RegExp(`^${name}`) });

    beforeEach(() => {
        jest.clearAllMocks();
        mockCostCards.mockResolvedValue({
            cards: [card(1, "Margherita", "Pizza"), card(2, "Pepperoni", "Pizza"), card(3, "Fries", "Sides")],
            menuItemsWithoutRecipe: [],
            costing: { componentsUsed: 0, componentsResolved: 0, coveragePercent: 100, warnings: [] },
        });
        mockComponents.mockResolvedValue([]);
    });

    it("opens every item card and then closes them all again", async () => {
        render(<PricingCostCardsSection/>);
        await openCard("🍕 Menu cost cards");
        await screen.findByText("Margherita");
        ["Margherita", "Pepperoni", "Fries"].forEach(n => expect(summary(n).getAttribute("aria-expanded")).toBe("false"));

        await userEvent.click(screen.getByRole("button", { name: "Expand all" }));
        ["Margherita", "Pepperoni", "Fries"].forEach(n => expect(summary(n).getAttribute("aria-expanded")).toBe("true"));

        await userEvent.click(screen.getByRole("button", { name: "Collapse all" }));
        ["Margherita", "Pepperoni", "Fries"].forEach(n => expect(summary(n).getAttribute("aria-expanded")).toBe("false"));
    });

    it("only touches the cards the search leaves on screen", async () => {
        render(<PricingCostCardsSection/>);
        await openCard("🍕 Menu cost cards");
        await screen.findByText("Margherita");

        await userEvent.type(screen.getByPlaceholderText("Search"), "Fries");
        await userEvent.click(screen.getByRole("button", { name: "Expand all" }));
        expect(summary("Fries").getAttribute("aria-expanded")).toBe("true");
        await userEvent.clear(screen.getByPlaceholderText("Search"));

        expect(summary("Margherita").getAttribute("aria-expanded")).toBe("false");
        // Not every shown card is open any more, so the button offers to open the rest.
        expect(screen.getByRole("button", { name: "Expand all" })).toBeTruthy();
    });

    it("still opens and closes a single card by its own header", async () => {
        render(<PricingCostCardsSection/>);
        await openCard("🍕 Menu cost cards");
        await screen.findByText("Pepperoni");

        await userEvent.click(summary("Pepperoni"));
        expect(summary("Pepperoni").getAttribute("aria-expanded")).toBe("true");
        expect(summary("Margherita").getAttribute("aria-expanded")).toBe("false");
    });
});

describe("PricingCostCardsSection — red marks and target prices", () => {
    const COSTING = { componentsUsed: 0, componentsResolved: 0, coveragePercent: 100, warnings: [] };

    const line = (overrides: Partial<CostCardLine>): CostCardLine => ({
        componentId: 1, componentName: "Dough M", unit: "PIECES", amount: 1, unitCost: 0.11,
        costSource: "BATCH", lineCost: 0.11, targetProductId: null, targetUnitCost: null,
        ...overrides,
    });
    const dough = line({});
    // Bought at 3.100 a kilo against a target of 2.800.
    const mozzarella = line({
        componentId: 2, componentName: "Mozzarella", unit: "GRAMS", amount: 140, unitCost: 0.0031,
        costSource: "PRODUCT", lineCost: 0.434, targetProductId: 7, targetUnitCost: 0.0028,
    });
    // Bought at exactly its target.
    const box = line({
        componentId: 3, componentName: "Pizza box", unit: "PIECES", amount: 1, unitCost: 0.07,
        costSource: "PRODUCT", lineCost: 0.07, targetProductId: 8, targetUnitCost: 0.07,
    });
    // Linked to a product nobody has given a target yet.
    const basil = line({
        componentId: 4, componentName: "Basil", unit: "GRAMS", amount: 2, unitCost: 0.01,
        costSource: "PRODUCT", lineCost: 0.02, targetProductId: 9, targetUnitCost: null,
    });

    const card = (menuItemId: number, name: string, foodCostPercent: number | null, lines: CostCardLine[] = []): MenuItemCostCard => ({
        menuItemId, category: "Pizza", name, size: "M", salePrice: 2.2, lines,
        totalCost: 0.718, grossProfit: 1.482, foodCostPercent, complete: true,
    });

    const savedProduct: ProductTO = {
        id: 7, name: "Mozzarella", price: 3.1, targetPrice: 3.2, isInventory: true, isBundle: false,
        isPurchasable: true, topVendor: null, unit: "GRAMS",
    };

    const holdCards = (...cards: MenuItemCostCard[]): void => {
        mockCostCards.mockResolvedValue({ cards, menuItemsWithoutRecipe: [], costing: COSTING });
    };

    const openSection = async (): Promise<void> => {
        await openCard("🍕 Menu cost cards");
    };

    const openItem = async (name: string): Promise<void> => {
        await userEvent.click(await screen.findByRole("button", { name: new RegExp(`^${name}`) }));
    };

    const targetInput = (name: string): HTMLInputElement => {
        const input = screen.getByLabelText(`Target price for ${name}`);
        if (!(input instanceof HTMLInputElement)) throw new Error(`Target price for ${name} is not an input`);
        return input;
    };

    beforeEach(() => {
        jest.clearAllMocks();
        mockComponents.mockResolvedValue([]);
    });

    describe("a card above 30% food cost", () => {
        it("is marked while it is still closed, with the chip and the figure", async () => {
            holdCards(card(1, "Margherita", 32.6));

            render(<PricingCostCardsSection/>);
            await openSection();

            const margherita = await screen.findByTestId("cost-card-1");
            expect(margherita.getAttribute("data-over-limit")).toBe("true");
            expect(within(margherita).getByText("Food cost above 30%")).toBeTruthy();
            expect(screen.getByTestId("cost-card-1-summary").textContent).toBe("0.718 cost · 32.6% food cost");
            expect(screen.getByRole("button", { name: /^Margherita/ }).getAttribute("aria-expanded")).toBe("false");
        });

        it("is not marked at exactly 30%", async () => {
            holdCards(card(1, "Margherita", 30));

            render(<PricingCostCardsSection/>);
            await openSection();

            const margherita = await screen.findByTestId("cost-card-1");
            expect(margherita.getAttribute("data-over-limit")).toBeNull();
            expect(screen.queryByText("Food cost above 30%")).toBeNull();
        });

        it("is not marked below 30%, or when there is no food cost figure", async () => {
            holdCards(card(1, "Pepperoni", 26.6), card(2, "Free sample", null));

            render(<PricingCostCardsSection/>);
            await openSection();

            expect((await screen.findByTestId("cost-card-1")).getAttribute("data-over-limit")).toBeNull();
            expect(screen.getByTestId("cost-card-2").getAttribute("data-over-limit")).toBeNull();
            expect(screen.queryByText("Food cost above 30%")).toBeNull();
        });

        it("is not marked by a high Keeta food cost: only our own price counts", async () => {
            // The server sends the Keeta figures on the same card; they are not what the rule reads.
            const withKeeta = { ...card(1, "Pepperoni", 26.6), keetaPrice: 1, keetaGrossProfit: 0.282, keetaFoodCostPercent: 71.8 };
            holdCards(withKeeta);

            render(<PricingCostCardsSection/>);
            await openSection();

            expect((await screen.findByTestId("cost-card-1")).getAttribute("data-over-limit")).toBeNull();
        });
    });

    describe("the target column", () => {
        it("prints the target in the same stock unit as the unit cost", async () => {
            holdCards(card(1, "Margherita", 32.6, [dough, mozzarella, box]));

            render(<PricingCostCardsSection/>);
            await openSection();
            await openItem("Margherita");

            expect(screen.getByText("Target (BD)")).toBeTruthy();
            const cheese = within(screen.getByTestId("cost-line-1-2"));
            expect(cheese.getByText("3.100 / kg")).toBeTruthy();
            expect(cheese.getByText(/2\.800 \/ kg/)).toBeTruthy();
            expect(within(screen.getByTestId("cost-line-1-3")).getByText(/0\.070 \/ pcs/, { selector: "span" })).toBeTruthy();
        });

        it("marks an ingredient bought above its target, and not one bought at it", async () => {
            holdCards(card(1, "Margherita", 32.6, [dough, mozzarella, box]));

            render(<PricingCostCardsSection/>);
            await openSection();
            await openItem("Margherita");

            expect(screen.getByTestId("cost-line-1-2").getAttribute("data-above-target")).toBe("true");
            expect(screen.getByTestId("cost-line-1-3").getAttribute("data-above-target")).toBeNull();
            expect(screen.getByTestId("cost-line-1-1").getAttribute("data-above-target")).toBeNull();
        });

        it("shows a dash and no pencil for a batch, which has no target of its own", async () => {
            holdCards(card(1, "Margherita", 32.6, [dough, mozzarella]));

            render(<PricingCostCardsSection/>);
            await openSection();
            await openItem("Margherita");

            expect(within(screen.getByTestId("cost-line-1-1")).getByText("—")).toBeTruthy();
            expect(screen.queryByRole("button", { name: "Edit target price for Dough M" })).toBeNull();
            expect(screen.getByRole("button", { name: "Edit target price for Mozzarella" })).toBeTruthy();
        });

        it("offers the pencil on a product with no target yet, so one can be set", async () => {
            holdCards(card(1, "Margherita", 32.6, [basil]));

            render(<PricingCostCardsSection/>);
            await openSection();
            await openItem("Margherita");

            expect(screen.getByTestId("cost-line-1-4").getAttribute("data-above-target")).toBeNull();
            await userEvent.click(screen.getByRole("button", { name: "Edit target price for Basil" }));
            expect(targetInput("Basil").value).toBe("");
        });
    });

    describe("editing a target", () => {
        it("saves the target per kilogram and clears the mark once the cards reload", async () => {
            holdCards(card(1, "Margherita", 32.6, [mozzarella]));
            mockUpdateTargetPrice.mockResolvedValue(savedProduct);

            render(<PricingCostCardsSection/>);
            await openSection();
            await openItem("Margherita");
            await userEvent.click(screen.getByRole("button", { name: "Edit target price for Mozzarella" }));
            expect(targetInput("Mozzarella").value).toBe("2.8");
            holdCards(card(1, "Margherita", 32.6, [{ ...mozzarella, targetUnitCost: 0.0032 }]));
            userEvent.clear(targetInput("Mozzarella"));
            await userEvent.type(targetInput("Mozzarella"), "3,2{Enter}");

            await waitFor(() => expect(mockUpdateTargetPrice).toHaveBeenCalledWith(7, 3.2));
            await waitFor(() => expect(screen.getByTestId("cost-line-1-2").getAttribute("data-above-target")).toBeNull());
            expect(within(screen.getByTestId("cost-line-1-2")).getByText(/3\.200 \/ kg/)).toBeTruthy();
            await waitFor(() => expect(screen.queryByLabelText("Target price for Mozzarella")).toBeNull());
            // The card the manager was reading stays open through the reload.
            expect(screen.getByRole("button", { name: /^Margherita/ }).getAttribute("aria-expanded")).toBe("true");
        });

        it("saves from the Save button and hands the saved product to the caller", async () => {
            holdCards(card(1, "Margherita", 32.6, [mozzarella]));
            mockUpdateTargetPrice.mockResolvedValue(savedProduct);
            const onTargetPriceSaved = jest.fn<void, [ProductTO]>();

            render(<PricingCostCardsSection onTargetPriceSaved={onTargetPriceSaved}/>);
            await openSection();
            await openItem("Margherita");
            await userEvent.click(screen.getByRole("button", { name: "Edit target price for Mozzarella" }));
            userEvent.clear(targetInput("Mozzarella"));
            await userEvent.type(targetInput("Mozzarella"), "3.2");
            await userEvent.click(screen.getByRole("button", { name: "Save" }));

            await waitFor(() => expect(onTargetPriceSaved).toHaveBeenCalledWith(savedProduct));
            expect(mockUpdateTargetPrice).toHaveBeenCalledTimes(1);
        });

        it("sends nothing when the field is left with the stored target in it", async () => {
            holdCards(card(1, "Margherita", 32.6, [mozzarella]));

            render(<PricingCostCardsSection/>);
            await openSection();
            await openItem("Margherita");
            await userEvent.click(screen.getByRole("button", { name: "Edit target price for Mozzarella" }));
            userEvent.clear(targetInput("Mozzarella"));
            await userEvent.type(targetInput("Mozzarella"), "2.800{Enter}");

            await waitFor(() => expect(screen.queryByLabelText("Target price for Mozzarella")).toBeNull());
            expect(mockUpdateTargetPrice).not.toHaveBeenCalled();
        });

        it.each([
            ["abc", "Not saved: the target price is not a number."],
            ["-1", "Not saved: the target price cannot be negative."],
            ["", "Not saved: enter a target price."],
        ])("refuses %p and keeps the field open", async (typed, message) => {
            holdCards(card(1, "Margherita", 32.6, [mozzarella]));

            render(<PricingCostCardsSection/>);
            await openSection();
            await openItem("Margherita");
            await userEvent.click(screen.getByRole("button", { name: "Edit target price for Mozzarella" }));
            userEvent.clear(targetInput("Mozzarella"));
            await userEvent.type(targetInput("Mozzarella"), `${typed}{Enter}`);

            expect(await screen.findByText(message)).toBeTruthy();
            expect(mockUpdateTargetPrice).not.toHaveBeenCalled();
        });

        it("keeps what was typed and says why when the server refuses it", async () => {
            holdCards(card(1, "Margherita", 32.6, [mozzarella]));
            mockUpdateTargetPrice.mockRejectedValue(new Error("you don't have permission to change this"));
            const onTargetPriceSaved = jest.fn<void, [ProductTO]>();

            render(<PricingCostCardsSection onTargetPriceSaved={onTargetPriceSaved}/>);
            await openSection();
            await openItem("Margherita");
            await userEvent.click(screen.getByRole("button", { name: "Edit target price for Mozzarella" }));
            userEvent.clear(targetInput("Mozzarella"));
            await userEvent.type(targetInput("Mozzarella"), "3.2{Enter}");

            expect(await screen.findByText("Not saved: you don't have permission to change this")).toBeTruthy();
            expect(targetInput("Mozzarella").value).toBe("3.2");
            expect(onTargetPriceSaved).not.toHaveBeenCalled();
            expect(screen.getByTestId("cost-line-1-2").getAttribute("data-above-target")).toBe("true");
        });
    });

    describe("batch recipes", () => {
        const dough9: ComponentCost = {
            id: 9, name: "Dough", unit: "GRAMS", productId: null, productName: null,
            productPrice: null, cost: null, batchYield: 4854, resolvedUnitCost: 0.000117,
            costSource: "BATCH",
            ingredients: [
                {
                    id: 1, ingredientProductId: 26, ingredientProductName: "Pizza Flour",
                    ingredientComponentId: null, ingredientComponentName: null,
                    amount: 3000, lineCost: 1.35,
                    unit: "GRAMS", unitCost: 0.00045, targetProductId: 26, targetUnitCost: 0.0004,
                },
                {
                    id: 2, ingredientProductId: null, ingredientProductName: null,
                    ingredientComponentId: 12, ingredientComponentName: "Starter",
                    amount: 200, lineCost: 0.02,
                    unit: "GRAMS", unitCost: 0.0001, targetProductId: null, targetUnitCost: null,
                },
            ],
        };

        const openDough = async (): Promise<void> => {
            await openSection();
            await userEvent.click(await screen.findByRole("button", { name: "Batch recipes" }));
            await openItem("Dough");
        };

        it("marks a product line bought above its target and prints both figures per kilogram", async () => {
            holdCards();
            mockComponents.mockResolvedValue([dough9]);

            render(<PricingCostCardsSection/>);
            await openDough();

            const flour = screen.getByTestId("batch-line-9-1");
            expect(flour.getAttribute("data-above-target")).toBe("true");
            expect(within(flour).getByText("0.450 / kg")).toBeTruthy();
            expect(within(flour).getByText(/0\.400 \/ kg/)).toBeTruthy();
        });

        it("gives a line that is itself a batch a dash and no pencil", async () => {
            holdCards();
            mockComponents.mockResolvedValue([dough9]);

            render(<PricingCostCardsSection/>);
            await openDough();

            const starter = screen.getByTestId("batch-line-9-2");
            expect(starter.getAttribute("data-above-target")).toBeNull();
            expect(within(starter).getByText("—")).toBeTruthy();
            expect(screen.queryByRole("button", { name: "Edit target price for Starter" })).toBeNull();
        });

        it("saves a target from a batch line through the same product endpoint", async () => {
            holdCards();
            mockComponents.mockResolvedValue([dough9]);
            mockUpdateTargetPrice.mockResolvedValue({ ...savedProduct, id: 26, name: "Pizza Flour", targetPrice: 0.5 });

            render(<PricingCostCardsSection/>);
            await openDough();
            await userEvent.click(screen.getByRole("button", { name: "Edit target price for Pizza Flour" }));
            userEvent.clear(targetInput("Pizza Flour"));
            await userEvent.type(targetInput("Pizza Flour"), "0.5{Enter}");

            await waitFor(() => expect(mockUpdateTargetPrice).toHaveBeenCalledWith(26, 0.5));
        });
    });
});
