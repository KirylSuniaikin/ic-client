import { describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import { PurchaseTableRow } from "./PurchaseTableRow";
import type { PurchaseLineRow } from "../types";
import type { ProductTO } from "../../inventory/types";

const noop = () => {};

function makeProduct(overrides: Partial<ProductTO> = {}): ProductTO {
    return {
        id: 1,
        name: "Flour",
        targetPrice: 2,
        price: 2,
        isInventory: true,
        isPurchasable: true,
        isBundle: false,
        topVendor: "",
        ...overrides,
    };
}

// Date and vendor deliberately absent: both moved up to the invoice header.
function makeRow(overrides: Partial<PurchaseLineRow> = {}): PurchaseLineRow {
    return {
        id: "r-0",
        productId: 1,
        price: 2,
        quantity: 5,
        finalPrice: 10,
        ...overrides,
    };
}

function renderRow(row: PurchaseLineRow, product: ProductTO | null, searchHit = false) {
    return render(
        <table>
            <tbody>
                <PurchaseTableRow
                    row={row}
                    invoiceId="inv-a"
                    products={product ? [product] : []}
                    product={product}
                    searchHit={searchHit}
                    onUpdateRow={noop}
                    onCommitNumeric={noop}
                    onApplyProduct={noop}
                    onDelete={noop}
                />
            </tbody>
        </table>
    );
}

// Pill tones in DOM order: quantity, total price, unit price, target price.
function tones(container: HTMLElement): (string | null)[] {
    return Array.from(container.querySelectorAll("[data-tone]")).map((el) => el.getAttribute("data-tone"));
}

function cellText(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

describe("PurchaseTableRow price columns", () => {
    it("shows the product's target price separately from the paid unit price", () => {
        // Paid 12.500 for 5 units => 2.500 per unit, against a 2.000 target.
        renderRow(makeRow({ price: 2.5, quantity: 5, finalPrice: 12.5 }), makeProduct({ targetPrice: 2 }));

        expect(cellText("unit-price-cell")).toBe("2.500");
        expect(cellText("target-price-cell")).toBe("2.000");
    });

    it("renders a dash in the target price cell when no product is selected", () => {
        renderRow(makeRow({ productId: null, price: null, quantity: null, finalPrice: null }), null);

        expect(cellText("target-price-cell")).toBe("—");
        expect(cellText("unit-price-cell")).toBe("—");
    });

    it("reddens only the unit price when it exceeds the target", () => {
        const { container } = renderRow(
            makeRow({ price: 2.5, quantity: 5, finalPrice: 12.5 }),
            makeProduct({ targetPrice: 2 })
        );

        // Total price must stay neutral so the red points at exactly one number.
        expect(tones(container)).toEqual(["neutral", "neutral", "error", "neutral"]);
    });

    it("keeps every cell neutral when the unit price is within the target", () => {
        const { container } = renderRow(
            makeRow({ price: 1.5, quantity: 5, finalPrice: 7.5 }),
            makeProduct({ targetPrice: 2 })
        );

        expect(tones(container)).toEqual(["neutral", "neutral", "neutral", "neutral"]);
    });
});

describe("PurchaseTableRow columns", () => {
    it("renders no date or vendor cell, since both belong to the invoice now", () => {
        const { container } = renderRow(makeRow(), makeProduct());

        // Product, amount, total, unit, target, delete.
        expect(container.querySelectorAll("td")).toHaveLength(6);
        expect(screen.queryByPlaceholderText("Select Vendor")).toBeNull();
        expect(
            Array.from(container.querySelectorAll("input")).filter((i) =>
                /^\d{2}\.\d{2}\.\d{4}$/.test((i as HTMLInputElement).value)
            )
        ).toHaveLength(0);
    });
});

describe("PurchaseTableRow warnings", () => {
    const tr = (container: HTMLElement): HTMLElement => container.querySelector("tr") as HTMLElement;

    it("stays plain, with only the unit price red, up to 10% above the target", () => {
        const { container } = renderRow(makeRow({ price: 2.2, quantity: 5, finalPrice: 11 }), makeProduct({ targetPrice: 2 }));

        expect(tr(container).getAttribute("data-warning")).toBeNull();
        expect(screen.queryByTestId("price-pill")).toBeNull();
        expect(tones(container)).toEqual(["neutral", "neutral", "error", "neutral"]);
    });

    it("turns yellow with a pill when the unit price is many times the target", () => {
        const { container } = renderRow(makeRow({ price: 6, quantity: 1, finalPrice: 6 }), makeProduct({ targetPrice: 0.5 }));

        expect(tr(container).getAttribute("data-warning")).toBe("true");
        expect(screen.getByTestId("price-pill").textContent).toBe("12× target");
    });

    it("turns yellow when the unit price is far below the target, without reddening it", () => {
        const { container } = renderRow(makeRow({ price: 0.15, quantity: 24, finalPrice: 3.6 }), makeProduct({ targetPrice: 0.6 }));

        expect(screen.getByTestId("price-pill").textContent).toBe("75% below target");
        expect(tones(container)).toEqual(["neutral", "neutral", "neutral", "neutral"]);
    });

    it("compares with the last price paid for a product with no target, and does not redden the price", () => {
        const { container } = renderRow(
            makeRow({ price: 1, quantity: 1, finalPrice: 1 }),
            makeProduct({ targetPrice: 0, price: 0.8 }),
        );

        expect(screen.getByTestId("price-pill").textContent).toBe("25% above last price 0.800");
        expect(tones(container)).toEqual(["neutral", "neutral", "neutral", "neutral"]);
    });

    it("shows how a carton became pieces in the receipt caption, with one number in the amount cell", () => {
        const { container } = renderRow(
            makeRow({
                price: 0.1, quantity: 200, finalPrice: 19.91, printedName: "KRAFT FLUTE HOTDOG BOX 208X75X70MM 200P",
                pack: { unit: "CTN", printedQuantity: 1, size: 200, remembered: false },
            }),
            makeProduct({ targetPrice: 0.1 }),
        );

        expect(within(screen.getByTestId("receipt-caption")).getByTestId("pack-pill").textContent).toBe("1 ctn × 200");
        expect(tr(container).getAttribute("data-warning")).toBeNull();
        expect(screen.getByDisplayValue("200.000")).toBeTruthy();
    });

    it("is yellow with a pill while the invoice's packets have no size", () => {
        const { container } = renderRow(
            makeRow({
                price: 1.699, quantity: 3, finalPrice: 5.098, printedName: "BLACK POWDER FREE VINYL GLOVES-S/M/L",
                pack: { unit: "PKT", printedQuantity: 3, size: null, remembered: false },
            }),
            makeProduct({ targetPrice: 1.7 }),
        );

        expect(screen.getByTestId("pack-pill").textContent).toBe("Pack size not on the invoice");
        expect(tr(container).getAttribute("data-warning")).toBe("true");
    });

    it("shows no pack pill on a line sold by the piece", () => {
        renderRow(makeRow({ printedName: "GLASS CLEANER 750ML 1X12PCS" }), makeProduct());

        expect(screen.getByTestId("receipt-caption")).toBeTruthy();
        expect(screen.queryByTestId("pack-pill")).toBeNull();
    });

    it("marks a line the search found", () => {
        const { container } = renderRow(makeRow(), makeProduct(), true);

        expect(tr(container).getAttribute("data-search-hit")).toBe("true");
    });
});
