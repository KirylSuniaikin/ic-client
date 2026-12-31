import Decimal from "decimal.js-light";
import { InventoryRow, ProductTO } from "../types";
import { ProductStatRow } from "../../statistics/types";
import { toDecimal, p2, q3 } from "../../../../shared/utils/decimalUtils";
import type { MeasureUnit } from "../../../../shared/utils/unitFormat";

export { toDecimal, p2, q3 } from "../../../../shared/utils/decimalUtils";

export const mapProductToRow = (p: ProductTO): InventoryRow => {
    const price = q3(toDecimal(p.price));
    return {
        productId: p.id,
        name: p.name,
        price,
        isInventory: !!p.isInventory,
        kitchenQuantity: null,
        storageQuantity: null,
        finalPrice: q3(new Decimal(0)),
        unit: p.unit ?? null,
    };
};

export const withRecalc = (row: InventoryRow, kitchenQuantity: string, storageQuantity: string): InventoryRow => {
    const qty = q3(toDecimal(kitchenQuantity)).add(q3(toDecimal(storageQuantity)));
    const sum = p2(qty.mul(row.price));
    return {
        ...row,
        kitchenQuantity: q3(toDecimal(kitchenQuantity)),
        storageQuantity: q3(toDecimal(storageQuantity)),
        finalPrice: sum,
    };
};

export const rowToPayloadNumber = (r: InventoryRow): { id: number; kitchenQuantity: number; storageQuantity: number; finalPrice: number } => ({
    id: r.productId,
    kitchenQuantity: Number((r.kitchenQuantity ?? new Decimal(0)).toFixed(3)),
    storageQuantity: Number((r.storageQuantity ?? new Decimal(0)).toFixed(3)),
    finalPrice: Number(r.finalPrice.toFixed(4)),
});

export function normalizeReportPayload(payload: unknown): InventoryRow[] {
    const obj = payload as { inventoryProducts?: unknown[] } | null;
    const items = obj?.inventoryProducts ?? [];
    return (items as unknown[]).map((ip: unknown) => {
        const item = ip as { product?: Record<string, unknown>; kitchenQuantity?: unknown; storageQuantity?: unknown; finalPrice?: unknown; totalPrice?: unknown };
        const p = (item?.product ?? {}) as Record<string, unknown>;
        return {
            productId: Number(p['id']),
            name: String(p['name'] ?? ""),
            kitchenQuantity: toDecimal(item.kitchenQuantity),
            storageQuantity: toDecimal(item.storageQuantity),
            finalPrice: toDecimal(item.finalPrice ?? item.totalPrice ?? 0),
            price: toDecimal(p['price'] ?? 0),
            isInventory: Boolean(p['isInventory']),
            // `p` is an untyped raw payload (parsed from `unknown`); the cast mirrors the
            // wire contract (Product.unit is a nullable Unit enum serialized as a string).
            unit: (p['unit'] as MeasureUnit | null) ?? null,
        };
    });
}

/**
 * A saved report's rows plus an uncounted row for every inventory product the report has none for:
 * a product added to the catalog after the report was created would otherwise never be counted.
 */
export function withMissingInventoryProducts(rows: InventoryRow[], products: ProductTO[]): InventoryRow[] {
    const counted = new Set(rows.map(row => row.productId));
    const missing = products.filter(p => p.isInventory && !counted.has(p.id)).map(mapProductToRow);
    return missing.length === 0 ? rows : [...rows, ...missing];
}

export function productTOConverter(products: ProductTO[]): ProductStatRow[] {
    return products.map((product: ProductTO) => ({
        id: product.id,
        name: product.name,
        price: product.price ?? null,
        targetPrice: product.targetPrice,
        isInventory: !!product.isInventory,
        isPurchasable: !!product.isPurchasable,
        unit: product.unit ?? null,
        topVendor: product.topVendor ?? null,
    }));
}
