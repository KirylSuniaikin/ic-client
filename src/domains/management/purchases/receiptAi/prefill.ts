import dayjs from "dayjs";
import Decimal from "decimal.js-light";
import type { ProductTO } from "../../inventory/types";
import { normalizeVendorName } from "../../_shared/utils/productName";
import type {
    ExtractedInvoiceTO,
    ExtractedLineTO,
    PurchaseInvoiceRow,
    PurchaseLineRow,
    VendorTO,
} from "../types";
import { matchProduct } from "./productMatcher";

const round3 = (d: Decimal): number => Number(d.toFixed(3));

/**
 * "It is one invoice": every line goes into a single invoice that takes the FIRST invoice's
 * vendor / date / number. Totals are summed when every part has one, otherwise left unknown.
 */
export function mergeExtractedInvoices(invoices: ExtractedInvoiceTO[]): ExtractedInvoiceTO {
    const [first] = invoices;
    const sum = (pick: (i: ExtractedInvoiceTO) => number | null): number | null =>
        invoices.every(i => pick(i) != null)
            ? round3(invoices.reduce((acc, i) => acc.add(pick(i) as number), new Decimal(0)))
            : null;
    return {
        ...first,
        subtotal: sum(i => i.subtotal),
        vatAmount: sum(i => i.vatAmount),
        total: sum(i => i.total),
        lines: invoices.flatMap(i => i.lines),
    };
}

/** quantity / unit price / line total, filling whichever one the receipt left out. */
export function resolveLineNumbers(l: ExtractedLineTO): Pick<PurchaseLineRow, "quantity" | "price" | "finalPrice"> {
    const quantity = l.quantity;
    let price = l.unitPrice;
    let finalPrice = l.lineTotal;
    if (finalPrice == null && quantity != null && price != null) {
        finalPrice = round3(new Decimal(quantity).mul(price));
    }
    if (price == null && quantity != null && quantity !== 0 && finalPrice != null) {
        price = Number(new Decimal(finalPrice).div(quantity).toFixed(3));
    }
    return { quantity, price, finalPrice };
}

/** Kept only for lines the server converted from packs, or flagged because it could not. */
function packOf(l: ExtractedLineTO): Pick<PurchaseLineRow, "pack"> {
    const counted = l.packSize != null || l.packSizeMissing === true;
    if (!counted || !l.unit || l.printedQuantity == null || l.printedQuantity <= 0) return {};
    return {
        pack: {
            unit: l.unit,
            printedQuantity: l.printedQuantity,
            size: l.packSize ?? null,
            remembered: l.packSizeRemembered === true,
        },
    };
}

function matchVendor(name: string | null, vendors: VendorTO[]): VendorTO | null {
    if (!name || name.trim() === "") return null;
    const key = normalizeVendorName(name);
    return vendors.find(v => normalizeVendorName(v.vendorName) === key) ?? null;
}

/**
 * Turns the extractor's output into rows for the existing purchase editor. Every row carries the
 * SAME photo blob as its pendingImage, so the editor's normal save path uploads and pins it to each.
 */
export function buildPrefilledInvoices(
    extracted: ExtractedInvoiceTO[],
    photo: Blob,
    products: ProductTO[],
    vendors: VendorTO[],
    newId: () => string = () => crypto.randomUUID(),
): PurchaseInvoiceRow[] {
    return extracted.map(inv => {
        // The server's pick (exact spelling from our list) wins; the client matcher is the fallback.
        const vendor = matchVendor(inv.matchedVendorName ?? null, vendors) ?? matchVendor(inv.vendorName, vendors);
        const extractedVendor = inv.vendorName?.trim() || null;
        return {
            id: newId(),
            serverId: null,
            invoiceDate: inv.invoiceDate ?? dayjs().format("YYYY-MM-DD"),
            vendorName: vendor?.vendorName ?? "",
            paid: false,
            hasImage: false,
            pendingImage: photo,
            removeImage: false,
            ai: { unmatchedVendorName: vendor ? null : extractedVendor, total: inv.total },
            lines: inv.lines.map((l): PurchaseLineRow => {
                const serverProduct = l.matchedProductId != null
                    ? products.find(p => p.id === l.matchedProductId) ?? null
                    : null;
                const product = serverProduct ?? matchProduct(l.name, products);
                return {
                    id: newId(),
                    productId: product?.id ?? null,
                    extractedName: product ? null : l.name,
                    printedName: l.name,
                    matchSource: serverProduct ? (l.matchSource ?? "ai") : null,
                    proposedProductId: product?.id ?? null,
                    finalPriceBeforeVat: l.lineTotalBeforeVat ?? null,
                    ...packOf(l),
                    ...resolveLineNumbers(l),
                };
            }),
        };
    });
}

export type TotalCheck = { matches: boolean; difference: number };

/** Compares the sum of an invoice's lines with the total printed on the receipt. */
export function checkTotal(lines: PurchaseLineRow[], receiptTotal: number | null): TotalCheck | null {
    if (receiptTotal == null) return null;
    const sum = lines.reduce((acc, l) => acc.add(l.finalPrice ?? 0), new Decimal(0));
    const diff = sum.sub(receiptTotal);
    return { matches: diff.abs().lessThan(0.01), difference: Number(diff.abs().toFixed(3)) };
}
