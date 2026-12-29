import Decimal from "decimal.js-light";
import type { ProductTO } from "../inventory/types";
import type { LineAliasRequest, PurchaseLineRow } from "./types";
import { toDecimal } from "./mappers/purchaseMapper";
import { formatStockUnit } from "../../../shared/utils/unitFormat";

/** A unit price further than this from its reference, in either direction, is off the norm. */
export const PRICE_TOLERANCE = 0.1;

export const PACK_SIZE_MISSING_LABEL = "Pack size not on the invoice";

const isDecFinite = (d: Decimal): boolean => Number.isFinite(d.toNumber());

const positive = (v: number | null | undefined): Decimal | null => {
    const d = toDecimal(v ?? NaN);
    return isDecFinite(d) && d.greaterThan(0) ? d : null;
};

/** 12 -> "12", 2.50 -> "2.5": a figure for a pill, without trailing zeros. */
const trimmed = (d: Decimal, digits: number): string => String(Number(d.toFixed(digits)));

/** Unit price: the explicit one when set, otherwise derived from total / quantity. */
export function unitPriceOf(row: PurchaseLineRow): Decimal {
    const price = toDecimal(row.price);
    if (row.price != null && isDecFinite(price)) return price;

    const tot = toDecimal(row.finalPrice);
    const qty = toDecimal(row.quantity);
    return (isDecFinite(tot) && isDecFinite(qty) && !qty.isZero())
        ? tot.div(qty)
        : toDecimal(NaN);
}

export type PriceDeviation = {
    /** What the price was compared with: the product's target, or the last price paid. */
    basis: "target" | "last";
    reference: number;
    /** "12× target", "75% below target", "25% above last price 0.800". */
    label: string;
};

/**
 * Is a unit price off the norm? It is compared with the target price; a product with no target
 * is compared with the last price paid; with neither there is nothing to check. Within
 * PRICE_TOLERANCE either way is normal.
 */
export function checkUnitPrice(
    unitPrice: number | null | undefined,
    targetPrice: number | null | undefined,
    lastPrice: number | null | undefined,
): PriceDeviation | null {
    const unit = positive(unitPrice);
    if (unit === null) return null;
    const target = positive(targetPrice);
    const reference = target ?? positive(lastPrice);
    if (reference === null) return null;

    const ratio = unit.div(reference);
    if (ratio.sub(1).abs().lessThanOrEqualTo(PRICE_TOLERANCE)) return null;

    const basis = target !== null ? "target" : "last";
    const against = basis === "target" ? "target" : `last price ${reference.toFixed(3)}`;
    const times = Number(ratio.toFixed(1));
    const label = times >= 2
        ? `${times}× ${against}`
        : `${ratio.sub(1).abs().mul(100).toFixed(0)}% ${ratio.greaterThan(1) ? "above" : "below"} ${against}`;
    return { basis, reference: reference.toNumber(), label };
}

export type PackNote = { label: string; missing: boolean };

/**
 * The pill in a scanned line's receipt caption: "1 ctn × 200" for an amount worked out from packs,
 * or the warning when the invoice counted packs and gave no size. Follows the amount on screen,
 * so typing 300 into a line of 3 packets turns the warning into "3 pkt × 100".
 */
export function packNote(row: PurchaseLineRow): PackNote | null {
    const pack = row.pack;
    const quantity = positive(row.quantity);
    if (!pack || quantity === null) return null;
    const perPack = quantity.div(pack.printedQuantity);
    if (perPack.equals(1)) {
        return pack.size === null ? { label: PACK_SIZE_MISSING_LABEL, missing: true } : null;
    }
    // An amount that is not a round number of units per pack was typed for another reason.
    if (!perPack.equals(perPack.toDecimalPlaces(3))) return null;
    return {
        label: `${trimmed(new Decimal(pack.printedQuantity), 3)} ${pack.unit.toLowerCase()} × ${trimmed(perPack, 3)}`,
        missing: false,
    };
}

/**
 * "1 <invoice unit> = N" to remember for this vendor and printed name, when the user gave a line
 * the pack size the invoice left out, or replaced one remembered earlier. A size read from the
 * printed name is never overridden: an edit there is far more likely a different quantity.
 */
export function packToRemember(row: PurchaseLineRow): Pick<LineAliasRequest, "packUnit" | "packSize"> | null {
    const pack = row.pack;
    const quantity = positive(row.quantity);
    if (!pack || quantity === null || (pack.size !== null && !pack.remembered)) return null;
    const perPack = quantity.div(pack.printedQuantity);
    if (perPack.equals(pack.size ?? 1) || !perPack.equals(perPack.toDecimalPlaces(3))) return null;
    return { packUnit: pack.unit, packSize: perPack.toNumber() };
}

export type LineWarning = { deviation: PriceDeviation | null; packMissing: boolean };

/** Why a line is yellow, or null when it is not. */
export function lineWarning(row: PurchaseLineRow, product: ProductTO | null): LineWarning | null {
    const unit = unitPriceOf(row);
    const deviation = product === null || !isDecFinite(unit)
        ? null
        : checkUnitPrice(unit.toNumber(), product.targetPrice, product.price);
    const packMissing = packNote(row)?.missing === true;
    return deviation !== null || packMissing ? { deviation, packMissing } : null;
}

/** One line of the confirm-before-saving list. */
export type LineToConfirm = {
    id: string;
    /** "Dried parsley · 1 kg" */
    what: string;
    /** "6.000 / kg, target 0.500" */
    numbers: string;
};

export function describeLineToConfirm(row: PurchaseLineRow, product: ProductTO, warning: LineWarning): LineToConfirm {
    const unitLabel = formatStockUnit(product.unit);
    const amount = trimmed(toDecimal(row.quantity), 3);
    const unit = unitPriceOf(row);
    const reference = warning.deviation === null
        ? PACK_SIZE_MISSING_LABEL.toLowerCase()
        : `${warning.deviation.basis === "target" ? "target" : "last"} ${warning.deviation.reference.toFixed(3)}`;
    return {
        id: row.id,
        what: `${product.name} · ${amount} ${unitLabel}`,
        numbers: `${isDecFinite(unit) ? unit.toFixed(3) : "—"} / ${unitLabel}, ${reference}`,
    };
}

/** What a saved line looked like when the report was opened, to tell an untouched line from an edited one. */
export const lineSignature = (row: PurchaseLineRow): string =>
    `${row.productId}|${row.quantity}|${row.finalPrice}`;
