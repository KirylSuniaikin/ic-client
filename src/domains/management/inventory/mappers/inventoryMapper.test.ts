import { describe, it, expect } from "@jest/globals";
import Decimal from "decimal.js-light";
import {
    mapProductToRow,
    withRecalc,
    rowToPayloadNumber,
    normalizeReportPayload,
    productTOConverter,
    withMissingInventoryProducts,
} from "./inventoryMapper";
import type { ProductTO, InventoryRow } from "../types";

const baseProduct: ProductTO = {
    id: 1,
    name: "Mozzarella",
    price: 12.5,
    targetPrice: 10,
    isInventory: true,
    isPurchasable: true,
    isBundle: false,
    topVendor: "VendorA",
};

describe("mapProductToRow", () => {
    it("maps product id to productId", () => {
        const result = mapProductToRow(baseProduct);

        expect(result.productId).toBe(1);
    });

    it("maps product name", () => {
        const result = mapProductToRow(baseProduct);

        expect(result.name).toBe("Mozzarella");
    });

    it("maps product price as a Decimal rounded to 3 dp", () => {
        const result = mapProductToRow(baseProduct);

        expect(result.price.toNumber()).toBeCloseTo(12.5);
    });

    it("sets kitchenQuantity to null (never-touched cell, not a stored zero)", () => {
        const result = mapProductToRow(baseProduct);

        expect(result.kitchenQuantity).toBeNull();
    });

    it("sets storageQuantity to null (never-touched cell, not a stored zero)", () => {
        const result = mapProductToRow(baseProduct);

        expect(result.storageQuantity).toBeNull();
    });

    it("sets finalPrice to Decimal(0)", () => {
        const result = mapProductToRow(baseProduct);

        expect(result.finalPrice.toNumber()).toBe(0);
    });

    it("maps isInventory flag correctly when true", () => {
        const result = mapProductToRow(baseProduct);

        expect(result.isInventory).toBe(true);
    });

    it("maps isInventory flag correctly when falsy (undefined-ish)", () => {
        const product: ProductTO = { ...baseProduct, isInventory: false };

        const result = mapProductToRow(product);

        expect(result.isInventory).toBe(false);
    });

    it("carries the product's unit through to the row", () => {
        const product: ProductTO = { ...baseProduct, unit: "GRAMS" };

        const result = mapProductToRow(product);

        expect(result.unit).toBe("GRAMS");
    });

    it("defaults unit to null when the product has no unit", () => {
        const result = mapProductToRow(baseProduct);

        expect(result.unit).toBeNull();
    });
});

describe("withRecalc", () => {
    const baseRow: InventoryRow = {
        productId: 1,
        name: "Mozzarella",
        price: new Decimal("5"),
        kitchenQuantity: new Decimal("0"),
        storageQuantity: new Decimal("0"),
        finalPrice: new Decimal("0"),
        isInventory: true,
        unit: null,
    };

    it("sets kitchenQuantity from the string argument", () => {
        const result = withRecalc(baseRow, "2", "0");

        expect(result.kitchenQuantity.toFixed(3)).toBe("2.000");
    });

    it("sets storageQuantity from the string argument", () => {
        const result = withRecalc(baseRow, "0", "3");

        expect(result.storageQuantity.toFixed(3)).toBe("3.000");
    });

    it("calculates finalPrice as (kitchen + storage) * price, rounded to 2 dp", () => {
        // (2 + 3) * 5 = 25.00
        const result = withRecalc(baseRow, "2", "3");

        expect(result.finalPrice.toFixed(2)).toBe("25.00");
    });

    it("handles decimal quantities — (1.5 + 0.5) * 4 = 8.00", () => {
        const row: InventoryRow = { ...baseRow, price: new Decimal("4") };

        const result = withRecalc(row, "1.5", "0.5");

        expect(result.finalPrice.toFixed(2)).toBe("8.00");
    });

    it("does not mutate the original row", () => {
        withRecalc(baseRow, "10", "5");

        expect(baseRow.kitchenQuantity.toNumber()).toBe(0);
        expect(baseRow.storageQuantity.toNumber()).toBe(0);
    });

    it("preserves the row's unit", () => {
        const row: InventoryRow = { ...baseRow, unit: "PIECES" };

        const result = withRecalc(row, "2", "0");

        expect(result.unit).toBe("PIECES");
    });
});

describe("rowToPayloadNumber", () => {
    const row: InventoryRow = {
        productId: 7,
        name: "Cheese",
        price: new Decimal("3"),
        kitchenQuantity: new Decimal("1.1234"),
        storageQuantity: new Decimal("2.5678"),
        finalPrice: new Decimal("11.1234"),
        isInventory: true,
        unit: null,
    };

    it("maps productId to id", () => {
        const result = rowToPayloadNumber(row);

        expect(result.id).toBe(7);
    });

    it("serialises kitchenQuantity as number with 3 decimal places", () => {
        const result = rowToPayloadNumber(row);

        expect(result.kitchenQuantity).toBe(1.123);
    });

    it("serialises storageQuantity as number with 3 decimal places", () => {
        const result = rowToPayloadNumber(row);

        expect(result.storageQuantity).toBe(2.568);
    });

    it("serialises finalPrice as number with 4 decimal places", () => {
        const result = rowToPayloadNumber(row);

        expect(result.finalPrice).toBe(11.1234);
    });

    it("serialises a null kitchenQuantity as 0 (never-touched cell)", () => {
        const nullRow: InventoryRow = { ...row, kitchenQuantity: null };

        const result = rowToPayloadNumber(nullRow);

        expect(result.kitchenQuantity).toBe(0);
    });

    it("serialises a null storageQuantity as 0 (never-touched cell)", () => {
        const nullRow: InventoryRow = { ...row, storageQuantity: null };

        const result = rowToPayloadNumber(nullRow);

        expect(result.storageQuantity).toBe(0);
    });

    it("returns exactly {id, kitchenQuantity, storageQuantity, finalPrice} — unit must never leak into the save payload", () => {
        const rowWithUnit: InventoryRow = { ...row, unit: "GRAMS" };

        const result = rowToPayloadNumber(rowWithUnit);

        expect(Object.keys(result).sort()).toEqual(
            ["finalPrice", "id", "kitchenQuantity", "storageQuantity"].sort()
        );
        expect(result).not.toHaveProperty("unit");
    });
});

describe("normalizeReportPayload", () => {
    it("returns an empty array for null input", () => {
        const result = normalizeReportPayload(null);

        expect(result).toHaveLength(0);
    });

    it("returns an empty array when inventoryProducts is absent", () => {
        const result = normalizeReportPayload({});

        expect(result).toHaveLength(0);
    });

    it("returns an empty array for an empty inventoryProducts array", () => {
        const result = normalizeReportPayload({ inventoryProducts: [] });

        expect(result).toHaveLength(0);
    });

    it("maps each inventory product to an InventoryRow", () => {
        const payload = {
            inventoryProducts: [
                {
                    product: { id: 3, name: "Basil", price: 2.5, isInventory: true },
                    kitchenQuantity: 1,
                    storageQuantity: 2,
                    finalPrice: 7.5,
                },
            ],
        };

        const result = normalizeReportPayload(payload);

        expect(result).toHaveLength(1);
        expect(result[0].productId).toBe(3);
        expect(result[0].name).toBe("Basil");
    });

    it("uses totalPrice as finalPrice fallback when finalPrice is absent", () => {
        const payload = {
            inventoryProducts: [
                {
                    product: { id: 5, name: "Oregano", price: 1, isInventory: false },
                    kitchenQuantity: 0,
                    storageQuantity: 0,
                    totalPrice: 9.99,
                },
            ],
        };

        const result = normalizeReportPayload(payload);

        expect(result[0].finalPrice.toNumber()).toBeCloseTo(9.99);
    });

    it("maps isInventory from the nested product", () => {
        const payload = {
            inventoryProducts: [
                {
                    product: { id: 9, name: "Tomato", price: 1, isInventory: false },
                    kitchenQuantity: 0,
                    storageQuantity: 0,
                    finalPrice: 0,
                },
            ],
        };

        const result = normalizeReportPayload(payload);

        expect(result[0].isInventory).toBe(false);
    });

    it("reads unit from the nested product", () => {
        const payload = {
            inventoryProducts: [
                {
                    product: { id: 11, name: "Flour", price: 1, isInventory: true, unit: "GRAMS" },
                    kitchenQuantity: 0,
                    storageQuantity: 0,
                    finalPrice: 0,
                },
            ],
        };

        const result = normalizeReportPayload(payload);

        expect(result[0].unit).toBe("GRAMS");
    });

    it("defaults unit to null when the nested product has no unit", () => {
        const payload = {
            inventoryProducts: [
                {
                    product: { id: 12, name: "Salt", price: 1, isInventory: true },
                    kitchenQuantity: 0,
                    storageQuantity: 0,
                    finalPrice: 0,
                },
            ],
        };

        const result = normalizeReportPayload(payload);

        expect(result[0].unit).toBeNull();
    });
});

describe("productTOConverter", () => {
    it("returns an empty array for empty input", () => {
        const result = productTOConverter([]);

        expect(result).toHaveLength(0);
    });

    it("maps id, name, price and targetPrice for each product", () => {
        const products: ProductTO[] = [
            { ...baseProduct, id: 10, name: "Pepperoni", price: 8, targetPrice: 6 },
        ];

        const result = productTOConverter(products);

        expect(result[0].id).toBe(10);
        expect(result[0].name).toBe("Pepperoni");
        expect(result[0].price).toBe(8);
        expect(result[0].targetPrice).toBe(6);
    });

    it("maps the four inline-editable settings for the Pricing table", () => {
        const products: ProductTO[] = [
            { ...baseProduct, isInventory: false, isPurchasable: true, unit: "ML", topVendor: "Acme" },
        ];

        const [row] = productTOConverter(products);

        expect(row.isInventory).toBe(false);
        expect(row.isPurchasable).toBe(true);
        expect(row.unit).toBe("ML");
        expect(row.topVendor).toBe("Acme");
    });

    it("maps a missing unit, top vendor and price to null rather than undefined", () => {
        const products: ProductTO[] = [
            { ...baseProduct, unit: undefined, topVendor: null, price: null },
        ];

        const [row] = productTOConverter(products);

        expect(row.unit).toBeNull();
        expect(row.topVendor).toBeNull();
        expect(row.price).toBeNull();
    });

    it("converts multiple products preserving order", () => {
        const products: ProductTO[] = [
            { ...baseProduct, id: 1, name: "A" },
            { ...baseProduct, id: 2, name: "B" },
        ];

        const result = productTOConverter(products);

        expect(result[0].name).toBe("A");
        expect(result[1].name).toBe("B");
    });
});

describe("withMissingInventoryProducts", () => {
    const counted: InventoryRow = { ...mapProductToRow(baseProduct), kitchenQuantity: new Decimal(2) };

    it("appends an uncounted row for an inventory product the report lacks, and keeps counted rows as they are", () => {
        const rows = withMissingInventoryProducts([counted], [
            baseProduct,
            { ...baseProduct, id: 2, name: "Truffle oil" },
            { ...baseProduct, id: 3, name: "Napkins", isInventory: false },
        ]);

        expect(rows.map(row => row.name)).toEqual(["Mozzarella", "Truffle oil"]);
        expect(rows[0]).toBe(counted);
        expect(rows[1].kitchenQuantity).toBeNull();
        expect(rows[1].storageQuantity).toBeNull();
    });

    it("returns the same rows when nothing is missing", () => {
        const rows = [counted];
        expect(withMissingInventoryProducts(rows, [baseProduct])).toBe(rows);
    });
});
