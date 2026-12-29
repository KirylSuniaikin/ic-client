import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React, { useEffect } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../../shared/i18n";

import { CostLine, CostPanel, CostProblems, CostStrip } from "./CostPanel";
import { IngredientStoreProvider, useIngredientStore } from "../../context/IngredientStoreContext";
import type { UseCostPreviewResult } from "../../hooks/useCostPreview";
import { fetchIngredients } from "../../../../../shared/api/menuAdmin";
import type { CostLineTO, CostPreviewResponse, CostPreviewSizeTO, CostSummaryTO, CostWarningTO, ItemSize } from "../../types";
import type { SizeKey } from "../../utils/menuRules";
import { makeCostLine, makeCostSummary, makeIngredient } from "../../menuEditorFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

const mockFetchIngredients = jest.mocked(fetchIngredients);

interface CostSize {
    key: SizeKey;
    size: ItemSize;
}

const PIZZA: CostSize[] = [
    { key: "S", size: "S" },
    { key: "M", size: "M" },
    { key: "L", size: "L" },
];
const ONE_SIZE: CostSize[] = [{ key: "single", size: null }];

const MOZZARELLA_LINE = makeCostLine({ componentId: 7, componentName: "Mozzarella", amount: 120, unitCost: 0.0025, costSource: "PRODUCT", lineCost: 0.3 });
const PEPPERONI_LINE = makeCostLine({ componentId: 8, componentName: "Pepperoni", amount: 40, unitCost: 0.0135, costSource: "MANUAL", lineCost: 0.54 });

function entryOf(key: string, summary: Partial<CostSummaryTO> = {}, lines: CostLineTO[] = [MOZZARELLA_LINE, PEPPERONI_LINE]): CostPreviewSizeTO {
    return { key, lines, summary: makeCostSummary(summary) };
}

function previewOf(sizes: CostPreviewSizeTO[], overrides: Partial<UseCostPreviewResult> = {}): UseCostPreviewResult {
    const result: CostPreviewResponse = { sizes };
    return { result, loading: false, error: null, retry: jest.fn<void, []>(), ...overrides };
}

const NOTHING: UseCostPreviewResult = { result: null, loading: false, error: null, retry: () => undefined };

function warning(code: string, componentId: number | null, message = "The server's words"): CostWarningTO {
    return { code, componentId, message };
}

/** Reads the ingredient list into the store, as the recipe grid does beside the panel in the editor, and shows how far it got. */
function StoreLoader(): React.JSX.Element {
    const { ensureLoaded, status } = useIngredientStore();
    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);
    return <span data-testid="store-status" data-status={status} />;
}

interface PanelOptions {
    sizes?: CostSize[];
    hasRecipe?: boolean;
    loadStore?: boolean;
}

async function renderPanel(preview: UseCostPreviewResult, { sizes = PIZZA, hasRecipe = true, loadStore = true }: PanelOptions = {}) {
    const onOpenIngredient = jest.fn<void, [number]>();
    render(
        <IngredientStoreProvider>
            {loadStore && <StoreLoader />}
            <CostPanel sizes={sizes} hasRecipe={hasRecipe} preview={preview} onOpenIngredient={onOpenIngredient} />
        </IngredientStoreProvider>
    );
    if (loadStore) await waitFor(() => expect(attributeOf("store-status", "data-status")).toBe("ready"));
    return { onOpenIngredient };
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function has(testId: string): boolean {
    return screen.queryByTestId(testId) !== null;
}

/** An attribute of an element that is there; null when the element does not carry it. */
function attributeOf(testId: string, name: string): string | null {
    return screen.getByTestId(testId).getAttribute(name);
}

beforeEach(() => {
    mockFetchIngredients.mockResolvedValue([makeIngredient({ id: 7, name: "Mozzarella" }), makeIngredient({ id: 8, name: "Pepperoni" })]);
});

describe("CostPanel: the card", () => {
    it("is a plain card titled Cost, with nothing to fold", async () => {
        await renderPanel(previewOf([entryOf("S")]));

        const card = screen.getByTestId("menu-cost");
        expect(within(card).getByRole("heading", { level: 2 }).textContent).toBe("Cost");
        expect(has("menu-cost-toggle")).toBe(false);
    });

    it("says there is no recipe, and shows nothing else, for a category without one", async () => {
        await renderPanel(previewOf([entryOf("S")]), { hasRecipe: false });

        expect(textOf("menu-cost-no-recipe")).toBe("No recipe, so no cost to show.");
        expect(has("menu-cost-size-S")).toBe(false);
        expect(has("menu-cost-empty")).toBe(false);
        expect(has("menu-cost-loading")).toBe(false);
    });
});

describe("CostPanel: when there is nothing to show yet", () => {
    it("asks for ingredients when there is no request to cost", async () => {
        await renderPanel(NOTHING);

        expect(textOf("menu-cost-empty")).toBe("Add ingredients to see the cost.");
        expect(has("menu-cost-loading")).toBe(false);
        expect(has("menu-cost-size-S")).toBe(false);
    });

    it("shows a spinner while the first figures are worked out", async () => {
        await renderPanel({ ...NOTHING, loading: true });

        expect(has("menu-cost-loading")).toBe(true);
        expect(has("menu-cost-empty")).toBe(false);
    });

    it("shows the failure, not the invitation to add ingredients, when the first figures could not be worked out", async () => {
        await renderPanel({ ...NOTHING, error: "Request failed (HTTP 500)" });

        expect(textOf("menu-cost-error")).toContain("Could not work out the cost: Request failed (HTTP 500)");
        expect(has("menu-cost-empty")).toBe(false);
        expect(has("menu-cost-size-S")).toBe(false);
    });
});

describe("CostPanel: a size's figures", () => {
    it("shows the cost, our price, the margin and the food cost, then the same against the Keeta price", async () => {
        await renderPanel(previewOf([entryOf("S"), entryOf("M", { totalCost: 1.2, price: 4.5, margin: 3.3, foodCostPercent: 26.7, keetaPrice: 4.95, keetaMargin: 3.75, keetaFoodCostPercent: 24.2 })]));

        expect(textOf("menu-cost-S-total")).toBe("0.900");
        expect(textOf("menu-cost-S-price")).toBe("3.500");
        expect(textOf("menu-cost-S-margin")).toBe("2.600");
        expect(textOf("menu-cost-S-food-cost")).toBe("25.7%");
        expect(textOf("menu-cost-S-keeta-price")).toBe("3.900");
        expect(textOf("menu-cost-S-keeta-margin")).toBe("3.000");
        expect(textOf("menu-cost-S-keeta-food-cost")).toBe("23.1%");
        expect(textOf("menu-cost-M-total")).toBe("1.200");
        expect(textOf("menu-cost-M-keeta-food-cost")).toBe("24.2%");
    });

    it("names each figure and keeps them in order: the cost and our price, then the same against the Keeta price", async () => {
        await renderPanel(previewOf([entryOf("S")]));

        expect(textOf("menu-cost-size-S")).toBe(
            [
                "S",
                "Cost0.900",
                "Our price3.500",
                "Margin2.600",
                "Food cost25.7%",
                "Keeta price3.900",
                "Keeta margin3.000",
                "Keeta food cost23.1%",
                "Lines (2)",
            ].join("")
        );
    });

    it("keeps the labels of the figures the server did not give, each with its dash", async () => {
        await renderPanel(previewOf([entryOf("S", { keetaPrice: null, keetaMargin: null, keetaFoodCostPercent: null })]));

        expect(textOf("menu-cost-size-S")).toBe(
            ["S", "Cost0.900", "Our price3.500", "Margin2.600", "Food cost25.7%", "Keeta price—", "Keeta margin—", "Keeta food cost—", "Lines (2)"].join("")
        );
    });

    it("lists the size blocks in the order of the item, whatever order the answer came in", async () => {
        await renderPanel(previewOf([entryOf("L"), entryOf("S"), entryOf("M")]));

        expect(screen.getAllByTestId(/^menu-cost-size-/).map(block => block.getAttribute("data-testid"))).toEqual([
            "menu-cost-size-S",
            "menu-cost-size-M",
            "menu-cost-size-L",
        ]);
    });

    it("titles each size block by the size", async () => {
        await renderPanel(previewOf([entryOf("S"), entryOf("L")]));

        expect(within(screen.getByTestId("menu-cost-size-S")).getByText("S")).toBeTruthy();
        expect(within(screen.getByTestId("menu-cost-size-L")).getByText("L")).toBeTruthy();
    });

    it("titles a one-size item's block One size and files its figures under single", async () => {
        await renderPanel(previewOf([entryOf("single", { totalCost: 0.4 })]), { sizes: ONE_SIZE });

        expect(within(screen.getByTestId("menu-cost-size-single")).getByText("One size")).toBeTruthy();
        expect(textOf("menu-cost-single-total")).toBe("0.400");
    });

    it("shows a dash for every figure the server did not give, a missing Keeta price included, and never a zero", async () => {
        await renderPanel(
            previewOf([entryOf("S", { price: null, margin: null, foodCostPercent: null, keetaPrice: null, keetaMargin: null, keetaFoodCostPercent: null })])
        );

        for (const figure of ["price", "margin", "food-cost", "keeta-price", "keeta-margin", "keeta-food-cost"]) {
            expect(textOf(`menu-cost-S-${figure}`)).toBe("—");
        }
        expect(textOf("menu-cost-S-total")).toBe("0.900");
    });

    it("shows the Keeta figures as dashes and ours as figures when only the Keeta price is missing", async () => {
        await renderPanel(previewOf([entryOf("S", { keetaPrice: null, keetaMargin: null, keetaFoodCostPercent: null })]));

        expect(textOf("menu-cost-S-price")).toBe("3.500");
        expect(textOf("menu-cost-S-margin")).toBe("2.600");
        expect(textOf("menu-cost-S-keeta-price")).toBe("—");
        expect(textOf("menu-cost-S-keeta-margin")).toBe("—");
        expect(textOf("menu-cost-S-keeta-food-cost")).toBe("—");
    });

    it("says a size has no ingredients when the answer has nothing for it, and shows the others", async () => {
        await renderPanel(previewOf([entryOf("M")]));

        expect(textOf("menu-cost-size-S")).toContain("No ingredients in this size.");
        expect(textOf("menu-cost-size-L")).toContain("No ingredients in this size.");
        expect(has("menu-cost-S-total")).toBe(false);
        expect(has("menu-cost-M-total")).toBe(true);
    });

    it("shows only the sizes the item has, whatever else the answer holds", async () => {
        await renderPanel(previewOf([entryOf("S"), entryOf("M")]), { sizes: ONE_SIZE });

        expect(has("menu-cost-size-S")).toBe(false);
        expect(has("menu-cost-size-M")).toBe(false);
        expect(textOf("menu-cost-size-single")).toContain("No ingredients in this size.");
    });
});

describe("CostPanel: only a loss is red", () => {
    it("marks a negative margin, and only that", async () => {
        await renderPanel(previewOf([entryOf("S", { margin: -0.4, foodCostPercent: 111.4 })]));

        expect(attributeOf("menu-cost-S-margin", "data-negative")).toBe("true");
        expect(attributeOf("menu-cost-S-keeta-margin", "data-negative")).toBeNull();
        for (const figure of ["total", "price", "food-cost", "keeta-price", "keeta-food-cost"]) {
            expect(attributeOf(`menu-cost-S-${figure}`, "data-negative")).toBeNull();
        }
    });

    it("marks only the Keeta margin when it is the one that is a loss", async () => {
        await renderPanel(previewOf([entryOf("S", { margin: 0.6, keetaMargin: -0.1 })]));

        expect(attributeOf("menu-cost-S-margin", "data-negative")).toBeNull();
        expect(attributeOf("menu-cost-S-keeta-margin", "data-negative")).toBe("true");
    });

    it("marks neither a margin of exactly zero nor a high food cost: no other threshold is invented", async () => {
        await renderPanel(previewOf([entryOf("S", { margin: 0, keetaMargin: 0, foodCostPercent: 99, keetaFoodCostPercent: 99 })]));

        expect(attributeOf("menu-cost-S-margin", "data-negative")).toBeNull();
        expect(attributeOf("menu-cost-S-keeta-margin", "data-negative")).toBeNull();
        expect(attributeOf("menu-cost-S-food-cost", "data-negative")).toBeNull();
    });

    it("does not mark a margin that is missing", async () => {
        await renderPanel(previewOf([entryOf("S", { margin: null, keetaMargin: null })]));

        expect(attributeOf("menu-cost-S-margin", "data-negative")).toBeNull();
    });
});

describe("CostPanel: an incomplete cost", () => {
    it("flags a size whose cost is missing an ingredient, beside its total", async () => {
        await renderPanel(previewOf([entryOf("S", { complete: false }), entryOf("M", { complete: true })]));

        expect(textOf("menu-cost-S-incomplete")).toBe("Incomplete");
        expect(has("menu-cost-M-incomplete")).toBe(false);
        // The chip sits with the cost it qualifies, not with another figure.
        expect(textOf("menu-cost-size-S")).toContain("CostIncomplete0.900Our price3.500");
    });
});

describe("CostPanel: the lines behind a size's cost", () => {
    it("keeps them folded until asked, and counts them on the button", async () => {
        await renderPanel(previewOf([entryOf("S")]));

        expect(textOf("menu-cost-S-lines-toggle")).toBe("Lines (2)");
        expect(has("menu-cost-S-line-7")).toBe(false);
    });

    it("lists each ingredient with its amount and unit, what a unit costs, where that comes from and the line's cost", async () => {
        await renderPanel(previewOf([entryOf("S")]));

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));

        const mozzarella = within(screen.getByTestId("menu-cost-S-line-7"));
        expect(mozzarella.getByText("Mozzarella")).toBeTruthy();
        expect(mozzarella.getByText("0.300")).toBeTruthy();
        expect(mozzarella.getByText("120 g · 0.002500 BD per g")).toBeTruthy();
        expect(textOf("menu-cost-S-line-7-source")).toBe("Inventory product");
        const pepperoni = within(screen.getByTestId("menu-cost-S-line-8"));
        expect(pepperoni.getByText("40 g · 0.013500 BD per g")).toBeTruthy();
        expect(textOf("menu-cost-S-line-8-source")).toBe("Manual cost");
    });

    it("writes an amount without trailing zeros and a unit cost to six decimals", async () => {
        const line = makeCostLine({ componentId: 9, componentName: "Salt", unit: "GRAMS", amount: 0.5, unitCost: 0.0045, lineCost: 0.0023 });
        await renderPanel(previewOf([entryOf("S", {}, [line])]));

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));

        expect(within(screen.getByTestId("menu-cost-S-line-9")).getByText("0.5 g · 0.004500 BD per g")).toBeTruthy();
    });

    it("names the unit of a piece or a millilitre, and the raw unit of one the web does not know", async () => {
        const lines = [
            makeCostLine({ componentId: 1, componentName: "Olives", unit: "PIECES", amount: 6, unitCost: 0.05, lineCost: 0.3 }),
            makeCostLine({ componentId: 2, componentName: "Oil", unit: "ML", amount: 15, unitCost: 0.004, lineCost: 0.06 }),
            makeCostLine({ componentId: 3, componentName: "Mystery", unit: "KG", amount: 2, unitCost: 1.5, lineCost: 3 }),
        ];
        await renderPanel(previewOf([entryOf("S", {}, lines)]));

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));

        expect(within(screen.getByTestId("menu-cost-S-line-1")).getByText("6 pcs · 0.050000 BD per pcs")).toBeTruthy();
        expect(within(screen.getByTestId("menu-cost-S-line-2")).getByText("15 ml · 0.004000 BD per ml")).toBeTruthy();
        expect(within(screen.getByTestId("menu-cost-S-line-3")).getByText("2 KG · 1.500000 BD per KG")).toBeTruthy();
    });

    it("does not make up a unit for a line that has none", async () => {
        const line = makeCostLine({ componentId: 4, componentName: "Box", unit: null, amount: 1, unitCost: 0.2, lineCost: 0.2 });
        await renderPanel(previewOf([entryOf("S", {}, [line])]));

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));

        expect(within(screen.getByTestId("menu-cost-S-line-4")).getByText("1 · 0.200000 BD")).toBeTruthy();
    });

    it("marks a line whose cost could not be found, and shows an unknown source as it came", async () => {
        const lines = [
            makeCostLine({ componentId: 5, componentName: "Truffle", costSource: "MISSING", unitCost: 0, lineCost: 0 }),
            // A source the web has no word for arrives as the plain string the contract allows.
            { ...makeCostLine({ componentId: 6, componentName: "Gold leaf" }), costSource: "SPREADSHEET" as CostLineTO["costSource"] },
        ];
        await renderPanel(previewOf([entryOf("S", {}, lines)]));

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));

        expect(textOf("menu-cost-S-line-5-source")).toBe("No cost");
        expect(attributeOf("menu-cost-S-line-5-source", "data-missing")).toBe("true");
        expect(textOf("menu-cost-S-line-6-source")).toBe("SPREADSHEET");
        expect(attributeOf("menu-cost-S-line-6-source", "data-missing")).toBeNull();
    });

    it("folds again on a second press, and keeps each size's lines to itself", async () => {
        await renderPanel(previewOf([entryOf("S"), entryOf("M")]));

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));
        expect(has("menu-cost-S-line-7")).toBe(true);
        expect(has("menu-cost-M-line-7")).toBe(false);
        expect(attributeOf("menu-cost-S-lines-toggle", "aria-expanded")).toBe("true");

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));
        expect(has("menu-cost-S-line-7")).toBe(false);
    });
});

describe("CostPanel: the lines in Arabic", () => {
    afterEach(async () => {
        // Unmount first: a panel still mounted would re-render outside act() when the language goes back.
        cleanup();
        await i18n.changeLanguage("en");
    });

    it("writes the currency of a line with a unit and of one without in Arabic, never with the English abbreviation", async () => {
        await i18n.changeLanguage("ar");
        const lines = [
            makeCostLine({ componentId: 4, componentName: "Box", unit: null, amount: 1, unitCost: 0.2, lineCost: 0.2 }),
            makeCostLine({ componentId: 9, componentName: "Salt", unit: "GRAMS", amount: 0.5, unitCost: 0.0045, lineCost: 0.0023 }),
        ];
        await renderPanel(previewOf([entryOf("S", {}, lines)]));

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));

        expect(within(screen.getByTestId("menu-cost-S-line-4")).getByText("1 · 0.200000 د.ب")).toBeTruthy();
        expect(textOf("menu-cost-S-line-4")).not.toContain("BD");
        expect(textOf("menu-cost-S-line-9")).toContain("د.ب");
        expect(textOf("menu-cost-S-line-9")).not.toContain("BD");
    });
});

describe("CostPanel: warnings", () => {
    it("names a known fault in our words and the ingredient it is about, and offers to open that ingredient", async () => {
        const { onOpenIngredient } = await renderPanel(previewOf([entryOf("S", { complete: false, warnings: [warning("COMPONENT_COST_MISSING", 7, "No cost for component 7")] })]));

        expect(textOf("menu-cost-warning-0")).toContain("No cost: Mozzarella");
        expect(textOf("menu-cost-warning-0")).not.toContain("component 7");
        expect(textOf("menu-cost-warning-0-open")).toBe("Open ingredient");
        fireEvent.click(screen.getByTestId("menu-cost-warning-0-open"));

        expect(onOpenIngredient).toHaveBeenCalledTimes(1);
        expect(onOpenIngredient).toHaveBeenCalledWith(7);
    });

    it.each([["COMPONENT_COST_MISSING", "No cost"], ["PRODUCT_LINKED_WITHOUT_PRICE", "Product never bought"], ["UNIT_MISMATCH", "Unit mismatch"]])(
        "links %s to the ingredient's sheet",
        async (code, label) => {
            await renderPanel(previewOf([entryOf("S", { warnings: [warning(code, 8)] })]));

            expect(textOf("menu-cost-warning-0")).toContain(`${label}: Pepperoni`);
            expect(has("menu-cost-warning-0-open")).toBe(true);
        }
    );

    it.each([["BATCH_YIELD_MISSING", "Batch yield missing"], ["COST_CYCLE", "Batch recipe loops"], ["SUSPICIOUS_UNIT_COST", "Unit cost looks wrong"]])(
        "words %s in our words and offers no link, since it is not a fault of the ingredient's own sheet",
        async (code, label) => {
            await renderPanel(previewOf([entryOf("S", { warnings: [warning(code, 8)] })]));

            expect(textOf("menu-cost-warning-0")).toContain(`${label}: Pepperoni`);
            expect(has("menu-cost-warning-0-open")).toBe(false);
        }
    );

    it("shows the backend's message for a code the web does not know, with no link", async () => {
        await renderPanel(previewOf([entryOf("S", { warnings: [warning("FRESH_CODE", 7, "Something new went wrong")] })]));

        expect(textOf("menu-cost-warning-0")).toBe("Something new went wrong");
        expect(has("menu-cost-warning-0-open")).toBe(false);
    });

    it("names no ingredient and offers no link for a fault that is not about one", async () => {
        await renderPanel(previewOf([entryOf("S", { warnings: [warning("COMPONENT_COST_MISSING", null)] })]));

        expect(textOf("menu-cost-warning-0")).toBe("No cost");
        expect(has("menu-cost-warning-0-open")).toBe(false);
    });

    it("names no ingredient and offers no link for one the store does not hold: not read yet, or deleted", async () => {
        await renderPanel(previewOf([entryOf("S", { warnings: [warning("UNIT_MISMATCH", 99)] })]));

        expect(textOf("menu-cost-warning-0")).toBe("Unit mismatch");
        expect(has("menu-cost-warning-0-open")).toBe(false);
    });

    it("offers no link before the ingredients have been read", async () => {
        await renderPanel(previewOf([entryOf("S", { warnings: [warning("COMPONENT_COST_MISSING", 7)] })]), { loadStore: false });

        expect(textOf("menu-cost-warning-0")).toBe("No cost");
        expect(has("menu-cost-warning-0-open")).toBe(false);
    });

    it("shows a warning once, however many sizes raise it", async () => {
        const same = warning("COMPONENT_COST_MISSING", 7, "No cost for component 7");
        await renderPanel(
            previewOf([entryOf("S", { warnings: [same] }), entryOf("M", { warnings: [{ ...same }] }), entryOf("L", { warnings: [{ ...same }, warning("UNIT_MISMATCH", 8)] })])
        );

        expect(screen.getAllByTestId(/^menu-cost-warning-\d+$/)).toHaveLength(2);
        expect(textOf("menu-cost-warning-0")).toContain("No cost: Mozzarella");
        expect(textOf("menu-cost-warning-1")).toContain("Unit mismatch: Pepperoni");
    });

    it("keeps apart warnings that differ in the ingredient or the message", async () => {
        await renderPanel(
            previewOf([
                entryOf("S", { warnings: [warning("COMPONENT_COST_MISSING", 7), warning("COMPONENT_COST_MISSING", 8)] }),
                entryOf("M", { warnings: [warning("FRESH_CODE", null, "First"), warning("FRESH_CODE", null, "Second")] }),
            ])
        );

        expect(screen.getAllByTestId(/^menu-cost-warning-\d+$/)).toHaveLength(4);
    });

    it("shows none when there is nothing to warn about", async () => {
        await renderPanel(previewOf([entryOf("S")]));

        expect(has("menu-cost-warnings")).toBe(false);
    });
});

describe("CostPanel: a failure", () => {
    it("says what went wrong and offers Retry, keeping the last figures on screen", async () => {
        const preview = previewOf([entryOf("S")], { error: "Request failed (HTTP 502)" });
        await renderPanel(preview);

        expect(textOf("menu-cost-error")).toContain("Could not work out the cost: Request failed (HTTP 502)");
        expect(textOf("menu-cost-S-total")).toBe("0.900");
        fireEvent.click(screen.getByTestId("menu-cost-retry"));

        expect(preview.retry).toHaveBeenCalledTimes(1);
    });

    it("shows no error while all is well", async () => {
        await renderPanel(previewOf([entryOf("S")]));

        expect(has("menu-cost-error")).toBe(false);
    });
});

describe("CostPanel: while the next figures are worked out", () => {
    it("dims the figures it keeps on screen and says they are busy", async () => {
        await renderPanel(previewOf([entryOf("S")], { loading: true }));

        const busy = screen.getByTestId("menu-cost-S-total");
        // eslint-disable-next-line testing-library/no-node-access -- the busy region is the figures' wrapper, which has no test id of its own
        const region = busy.closest("[aria-busy]");
        if (!(region instanceof HTMLElement)) throw new Error("the figures are not in a busy region");
        expect(region.getAttribute("aria-busy")).toBe("true");
        expect(getComputedStyle(region).opacity).toBe("0.5");
        expect(has("menu-cost-loading")).toBe(false);
    });

    it("shows the figures at full strength once they are current", async () => {
        await renderPanel(previewOf([entryOf("S")], { loading: false }));

        // eslint-disable-next-line testing-library/no-node-access -- see above
        const region = screen.getByTestId("menu-cost-S-total").closest("[aria-busy]");
        if (!(region instanceof HTMLElement)) throw new Error("the figures are not in a busy region");
        expect(region.getAttribute("aria-busy")).toBe("false");
        expect(getComputedStyle(region).opacity).toBe("1");
    });
});

describe("CostPanel: a food cost above 30% is red", () => {
    it("marks our food cost above the limit", async () => {
        await renderPanel(previewOf([entryOf("S", { foodCostPercent: 32.6 })]));

        expect(attributeOf("menu-cost-S-food-cost", "data-over-limit")).toBe("true");
    });

    it("does not mark exactly 30%, a lower figure or a missing one", async () => {
        await renderPanel(
            previewOf([entryOf("S", { foodCostPercent: 30 }), entryOf("M", { foodCostPercent: 26.7 }), entryOf("L", { foodCostPercent: null })])
        );

        expect(attributeOf("menu-cost-S-food-cost", "data-over-limit")).toBeNull();
        expect(attributeOf("menu-cost-M-food-cost", "data-over-limit")).toBeNull();
        expect(attributeOf("menu-cost-L-food-cost", "data-over-limit")).toBeNull();
    });

    it("never marks the Keeta food cost, however high", async () => {
        await renderPanel(previewOf([entryOf("S", { foodCostPercent: 25, keetaFoodCostPercent: 71.8 })]));

        expect(attributeOf("menu-cost-S-keeta-food-cost", "data-over-limit")).toBeNull();
        expect(attributeOf("menu-cost-S-food-cost", "data-over-limit")).toBeNull();
    });
});

describe("CostPanel: an ingredient bought above its target is red", () => {
    it("marks the line whose unit cost is above the target, and leaves the others", async () => {
        const lines = [
            makeCostLine({ componentId: 7, componentName: "Mozzarella", unitCost: 0.0031, targetProductId: 70, targetUnitCost: 0.0028 }),
            makeCostLine({ componentId: 8, componentName: "Pepperoni", unitCost: 0.0135, targetProductId: 80, targetUnitCost: 0.0135 }),
            makeCostLine({ componentId: 9, componentName: "Tomato sauce", unitCost: 0.0009, costSource: "BATCH" }),
        ];
        await renderPanel(previewOf([entryOf("S", {}, lines)]));

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));

        expect(attributeOf("menu-cost-S-line-7", "data-above-target")).toBe("true");
        expect(attributeOf("menu-cost-S-line-8", "data-above-target")).toBeNull();
        expect(attributeOf("menu-cost-S-line-9", "data-above-target")).toBeNull();
    });

    it("keeps the line's wording as it was", async () => {
        const line = makeCostLine({ componentId: 7, componentName: "Mozzarella", amount: 140, unitCost: 0.0031, targetProductId: 70, targetUnitCost: 0.0028 });
        await renderPanel(previewOf([entryOf("S", {}, [line])]));

        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));

        expect(within(screen.getByTestId("menu-cost-S-line-7")).getByText("140 g · 0.003100 BD per g")).toBeTruthy();
    });
});

describe("CostStrip", () => {
    function renderStrip(preview: UseCostPreviewResult, sizes: CostSize[] = PIZZA): void {
        render(<CostStrip sizes={sizes} preview={preview} />);
    }

    it("shows the food cost of each size in one line", () => {
        renderStrip(
            previewOf([
                entryOf("S", { foodCostPercent: 28.4 }),
                entryOf("M", { foodCostPercent: 26.7 }),
                entryOf("L", { foodCostPercent: 29.1 }),
            ])
        );

        expect(textOf("menu-cost-strip-S")).toBe("S 28.4%");
        expect(textOf("menu-cost-strip-M")).toBe("M 26.7%");
        expect(textOf("menu-cost-strip-L")).toBe("L 29.1%");
        expect(screen.getByTestId("menu-cost-strip").textContent).toBe("S 28.4%M 26.7%L 29.1%");
    });

    it("shows a dash for a size with no figure, and for every size before there is an answer", () => {
        renderStrip(previewOf([entryOf("M", { foodCostPercent: null }), entryOf("L", { foodCostPercent: 29.1 })]));

        expect(textOf("menu-cost-strip-S")).toBe("S —");
        expect(textOf("menu-cost-strip-M")).toBe("M —");
        expect(textOf("menu-cost-strip-L")).toBe("L 29.1%");
    });

    it("shows dashes while nothing has been worked out", () => {
        renderStrip(NOTHING);

        expect(screen.getByTestId("menu-cost-strip").textContent).toBe("S —M —L —");
    });

    it("marks a size above 30%, and not one at or below it", () => {
        renderStrip(
            previewOf([
                entryOf("S", { foodCostPercent: 30 }),
                entryOf("M", { foodCostPercent: 30.1 }),
                entryOf("L", { foodCostPercent: null }),
            ])
        );

        expect(attributeOf("menu-cost-strip-S", "data-over-limit")).toBeNull();
        expect(attributeOf("menu-cost-strip-M", "data-over-limit")).toBe("true");
        expect(attributeOf("menu-cost-strip-L", "data-over-limit")).toBeNull();
    });

    it("names a one-size item's figure One size", () => {
        renderStrip(previewOf([entryOf("single", { foodCostPercent: 25 })]), ONE_SIZE);

        expect(textOf("menu-cost-strip-single")).toBe("One size 25.0%");
    });

    it("dims while the next figures are worked out, and says it is busy", () => {
        renderStrip(previewOf([entryOf("S")], { loading: true }));

        const strip = screen.getByTestId("menu-cost-strip");
        expect(strip.getAttribute("aria-busy")).toBe("true");
        expect(getComputedStyle(strip).opacity).toBe("0.5");
    });

    it("is at full strength once the figures are current", () => {
        renderStrip(previewOf([entryOf("S")]));

        const strip = screen.getByTestId("menu-cost-strip");
        expect(strip.getAttribute("aria-busy")).toBe("false");
        expect(getComputedStyle(strip).opacity).toBe("1");
    });
});

describe("CostLine", () => {
    function renderLine(preview: UseCostPreviewResult, sizes: CostSize[] = PIZZA): void {
        render(
            <CostLine sizes={sizes} preview={preview}>
                <button>Save</button>
            </CostLine>
        );
    }

    it("shows the cost of each size, a dash for one without, and the buttons beside it", () => {
        renderLine(previewOf([entryOf("S"), entryOf("M", { totalCost: 1.2 })]));

        expect(textOf("menu-cost-line")).toBe("Cost, BDS 0.900M 1.200L —");
        expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
        expect(has("menu-cost-line-flag")).toBe(false);
    });

    it("leaves the size's name off a one-size item", () => {
        renderLine(previewOf([entryOf("single", { totalCost: 0.4 })]), ONE_SIZE);

        expect(textOf("menu-cost-line-single")).toBe("0.400");
    });

    it("opens the figures and lines of every size, and folds them again", () => {
        renderLine(previewOf([entryOf("S", { margin: -0.4 })]));
        expect(has("menu-cost-size-S")).toBe(false);

        fireEvent.click(screen.getByTestId("menu-cost-line"));
        expect(attributeOf("menu-cost-line", "aria-expanded")).toBe("true");
        expect(attributeOf("menu-cost-S-margin", "data-negative")).toBe("true");
        expect(textOf("menu-cost-size-L")).toContain("No ingredients in this size.");
        fireEvent.click(screen.getByTestId("menu-cost-S-lines-toggle"));
        expect(has("menu-cost-S-line-7")).toBe(true);

        fireEvent.click(screen.getByTestId("menu-cost-line"));
        expect(has("menu-cost-size-S")).toBe(false);
    });

    it("asks for ingredients when opened with nothing to cost", () => {
        renderLine(NOTHING);

        fireEvent.click(screen.getByTestId("menu-cost-line"));

        expect(textOf("menu-cost-empty")).toBe("Add ingredients to see the cost.");
    });

    it.each([
        ["an incomplete cost", previewOf([entryOf("S", { complete: false })])],
        ["a warning", previewOf([entryOf("S", { warnings: [warning("UNIT_MISMATCH", 8)] })])],
        ["a failure", { ...NOTHING, error: "Request failed (HTTP 500)" }],
    ])("flags %s on the folded line", (_, preview) => {
        renderLine(preview);

        expect(has("menu-cost-line-flag")).toBe(true);
    });

    it("dims while the next figures are worked out, and says it is busy", () => {
        renderLine(previewOf([entryOf("S")], { loading: true }));

        expect(attributeOf("menu-cost-line", "aria-busy")).toBe("true");
        expect(getComputedStyle(screen.getByTestId("menu-cost-line")).opacity).toBe("0.5");
    });
});

describe("CostProblems", () => {
    it("shows the failure and the warnings, and nothing while all is well", () => {
        const failed = previewOf([entryOf("S", { warnings: [warning("UNIT_MISMATCH", 8)] })], { error: "Request failed (HTTP 502)" });
        const view = render(<IngredientStoreProvider><CostProblems preview={failed} /></IngredientStoreProvider>);
        expect(textOf("menu-cost-error")).toContain("HTTP 502");
        expect(textOf("menu-cost-warning-0")).toBe("Unit mismatch");

        view.rerender(<IngredientStoreProvider><CostProblems preview={previewOf([entryOf("S")])} /></IngredientStoreProvider>);
        expect(has("menu-cost-error")).toBe(false);
        expect(has("menu-cost-warnings")).toBe(false);
    });
});
