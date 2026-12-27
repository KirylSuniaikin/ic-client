import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import { PrepSheet } from "./PrepSheet";
import { IngredientStoreProvider } from "../../context/IngredientStoreContext";
import { fetchIngredients } from "../../../../../shared/api/menuAdmin";
import { fetchProducts } from "../../../../../shared/api/management";
import { fetchPrep } from "../../../../../shared/api/recipes";
import type { PrepTO } from "../../types";

jest.mock("../../../../../shared/api/menuAdmin");
jest.mock("../../../../../shared/api/management");
jest.mock("../../../../../shared/api/recipes");

// Counting stand-in for the amount cell: it renders exactly when its row does, so a count that moves for a row nobody
// touched is a row that re-rendered. Prefixed `mock*` for the hoisted factory.
const mockCellRenders: Record<string, number> = {};

jest.mock("../../../../../shared/components/DecimalCellInput", () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const react: typeof React = require("react");
    type MockCellProps = { value: string; onCommit: (raw: string) => void; inputProps?: { "data-testid"?: string } };
    return {
        DecimalCellInput: function MockDecimalCellInput({ value, onCommit, inputProps }: MockCellProps) {
            const id = inputProps?.["data-testid"] ?? "unknown";
            mockCellRenders[id] = (mockCellRenders[id] ?? 0) + 1;
            return react.createElement("input", {
                "data-testid": id,
                defaultValue: value,
                onBlur: (event: React.FocusEvent<HTMLInputElement>) => onCommit(event.target.value),
            });
        },
    };
});

const PREP: PrepTO = {
    id: 5,
    name: "Marinara",
    unit: "GRAMS",
    batchYield: 1000,
    lineCount: 3,
    unitCost: 0.002,
    costSource: "BATCH",
    batchCost: 3,
    warnings: [],
    lines: [1, 2, 3].map(id => ({ productId: id, componentId: null, name: `P${id}`, unit: "GRAMS" as const, amount: 10, lineCost: 1 })),
};

beforeEach(() => {
    for (const id of Object.keys(mockCellRenders)) delete mockCellRenders[id];
    jest.mocked(fetchPrep).mockResolvedValue(PREP);
    jest.mocked(fetchIngredients).mockResolvedValue([]);
    jest.mocked(fetchProducts).mockResolvedValue([]);
});

async function renderSheet(): Promise<void> {
    render(
        <IngredientStoreProvider>
            <PrepSheet open mode="edit" prepId={5} prepName="Marinara" onClose={() => undefined} onSaved={() => undefined} />
        </IngredientStoreProvider>
    );
    await screen.findByTestId("menu-prep-form");
    // Let the product and ingredient reads settle before counting.
    await screen.findByTestId("menu-prep-amount-p1");
    await new Promise(resolve => setTimeout(resolve, 0));
    for (const id of Object.keys(mockCellRenders)) delete mockCellRenders[id];
}

describe("PrepSheet line memoization", () => {
    it("renders the edited line and not the others when an amount is committed", async () => {
        await renderSheet();

        const cell = screen.getByTestId("menu-prep-amount-p2");
        fireEvent.change(cell, { target: { value: "25" } });
        fireEvent.blur(cell);

        expect(mockCellRenders["menu-prep-amount-p2"]).toBeGreaterThan(0);
        expect(mockCellRenders["menu-prep-amount-p1"] ?? 0).toBe(0);
        expect(mockCellRenders["menu-prep-amount-p3"] ?? 0).toBe(0);
    });

    it("renders no line when the name or the yield is typed", async () => {
        await renderSheet();

        fireEvent.click(screen.getByTestId("menu-prep-edit-name"));
        fireEvent.change(screen.getByTestId("menu-prep-name"), { target: { value: "Marinara 2" } });
        fireEvent.change(screen.getByTestId("menu-prep-yield"), { target: { value: "2000" } });

        expect(Object.values(mockCellRenders).reduce((sum, count) => sum + count, 0)).toBe(0);
    });

    it("renders no remaining line when one is removed", async () => {
        await renderSheet();

        fireEvent.click(screen.getByTestId("menu-prep-remove-p2"));

        expect(mockCellRenders["menu-prep-amount-p1"] ?? 0).toBe(0);
        expect(mockCellRenders["menu-prep-amount-p3"] ?? 0).toBe(0);
    });
});
