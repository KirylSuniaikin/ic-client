import { describe, it, expect } from "@jest/globals";
import type { ProductTO } from "../../inventory/types";
import type { ExtractedInvoiceTO, PurchaseLineRow, VendorTO } from "../types";
import { buildPrefilledInvoices, checkTotal, mergeExtractedInvoices, resolveLineNumbers } from "./prefill";

const product = (id: number, name: string): ProductTO => ({
    id, name, targetPrice: 1, price: 1, isInventory: true, isPurchasable: true, isBundle: false, topVendor: null,
});
const products = [product(1, "Mozzarella"), product(2, "Flour")];
const vendors: VendorTO[] = [{ id: 1, vendorName: "Fine Foods" }];
const photo = new Blob(["x"], { type: "image/jpeg" });
let n = 0;
const newId = () => `id-${++n}`;

const invoice = (over: Partial<ExtractedInvoiceTO> = {}): ExtractedInvoiceTO => ({
    vendorName: "fine  foods", invoiceNumber: "A1", invoiceDate: "2026-07-01", currency: "BHD",
    subtotal: null, vatAmount: null, total: 12,
    lines: [
        { name: "MOZZARELLA 2kg", quantity: 2, unit: "kg", unitPrice: 5, lineTotal: 10 },
        { name: "Mystery item", quantity: 1, unit: null, unitPrice: null, lineTotal: 2 },
    ],
    ...over,
});

describe("resolveLineNumbers", () => {
    it("computes the total from qty * price when missing", () => {
        expect(resolveLineNumbers({ name: "a", quantity: 3, unit: null, unitPrice: 1.5, lineTotal: null }))
            .toEqual({ quantity: 3, price: 1.5, finalPrice: 4.5 });
    });
    it("computes the unit price from total / qty when missing", () => {
        expect(resolveLineNumbers({ name: "a", quantity: 4, unit: null, unitPrice: null, lineTotal: 10 }).price).toBe(2.5);
    });
    it("leaves unknowns null", () => {
        expect(resolveLineNumbers({ name: "a", quantity: null, unit: null, unitPrice: null, lineTotal: null }))
            .toEqual({ quantity: null, price: null, finalPrice: null });
    });
});

describe("buildPrefilledInvoices", () => {
    it("matches the vendor case/space-insensitively and uses the canonical name", () => {
        const [row] = buildPrefilledInvoices([invoice()], photo, products, vendors, newId);
        expect(row.vendorName).toBe("Fine Foods");
        expect(row.ai?.unmatchedVendorName).toBeNull();
    });
    it("keeps an unknown vendor as a hint and leaves the field empty", () => {
        const [row] = buildPrefilledInvoices([invoice({ vendorName: "Brand New Ltd" })], photo, products, vendors, newId);
        expect(row.vendorName).toBe("");
        expect(row.ai?.unmatchedVendorName).toBe("Brand New Ltd");
    });
    it("matches lines to products and leaves the rest unresolved with their extracted name", () => {
        const [row] = buildPrefilledInvoices([invoice()], photo, products, vendors, newId);
        const [matched, unmatched] = row.lines as PurchaseLineRow[];
        expect(matched).toMatchObject({ productId: 1, quantity: 2, price: 5, finalPrice: 10, extractedName: null });
        expect(unmatched).toMatchObject({ productId: null, extractedName: "Mystery item", finalPrice: 2 });
    });
    it("is unpaid, new, dated from the receipt and carries the same photo on every invoice", () => {
        const rows = buildPrefilledInvoices([invoice(), invoice({ invoiceDate: null })], photo, products, vendors, newId);
        expect(rows.every(r => r.pendingImage === photo && r.paid === false && r.serverId === null)).toBe(true);
        expect(rows[0].invoiceDate).toBe("2026-07-01");
        expect(rows[1].invoiceDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(new Set(rows.map(r => r.id)).size).toBe(2);
    });
});

describe("mergeExtractedInvoices", () => {
    it("concatenates lines under the first invoice's vendor and date", () => {
        const a = invoice({ vendorName: "A", invoiceDate: "2026-07-01", total: 5, lines: [{ name: "x", quantity: 1, unit: null, unitPrice: 5, lineTotal: 5 }] });
        const b = invoice({ vendorName: "B", invoiceDate: "2026-07-02", total: 7, lines: [{ name: "y", quantity: 1, unit: null, unitPrice: 7, lineTotal: 7 }] });
        const merged = mergeExtractedInvoices([a, b]);
        expect(merged.vendorName).toBe("A");
        expect(merged.invoiceDate).toBe("2026-07-01");
        expect(merged.lines.map(l => l.name)).toEqual(["x", "y"]);
        expect(merged.total).toBe(12);
    });
    it("leaves the total unknown when a part has none", () => {
        expect(mergeExtractedInvoices([invoice({ total: 5 }), invoice({ total: null })]).total).toBeNull();
    });
});

describe("checkTotal", () => {
    const lines = (...t: number[]): PurchaseLineRow[] => t.map((f, i) => ({ id: String(i), productId: 1, quantity: 1, price: f, finalPrice: f }));
    it("matches within a cent", () => {
        expect(checkTotal(lines(10, 2), 12)).toEqual({ matches: true, difference: 0 });
    });
    it("reports the difference", () => {
        expect(checkTotal(lines(10), 12)).toEqual({ matches: false, difference: 2 });
    });
    it("is null without a receipt total", () => {
        expect(checkTotal(lines(10), null)).toBeNull();
    });
});

describe("buildPrefilledInvoices with server matches", () => {
    const line = (over = {}) => ({ name: "ALMARAI FRESH MILK", quantity: 1, unit: null, unitPrice: 1, lineTotal: 1, ...over });
    const cat = [product(1, "Mozzarella"), product(2, "Milk")];

    it("uses the server's vendor over the client matcher", () => {
        const [row] = buildPrefilledInvoices([invoice({ vendorName: "Something Else", matchedVendorName: "Fine Foods" })], photo, cat, vendors, newId);
        expect(row.vendorName).toBe("Fine Foods");
        expect(row.ai?.unmatchedVendorName).toBeNull();
    });
    it("falls back to the client matcher when the server's vendor is not in the list", () => {
        const [row] = buildPrefilledInvoices([invoice({ vendorName: "fine foods", matchedVendorName: "Nope Ltd" })], photo, cat, vendors, newId);
        expect(row.vendorName).toBe("Fine Foods");
    });
    it("prefills an alias match and keeps the printed name", () => {
        const [row] = buildPrefilledInvoices([invoice({ lines: [line({ matchedProductId: 2, matchSource: "alias" })] })], photo, cat, vendors, newId);
        expect(row.lines[0]).toMatchObject({ productId: 2, matchSource: "alias", proposedProductId: 2, printedName: "ALMARAI FRESH MILK", extractedName: null });
    });
    it("marks an AI match", () => {
        const [row] = buildPrefilledInvoices([invoice({ lines: [line({ matchedProductId: 2, matchSource: "ai" })] })], photo, cat, vendors, newId);
        expect(row.lines[0]).toMatchObject({ productId: 2, matchSource: "ai" });
    });
    it("treats an id missing from the catalog as no match, then tries the client matcher", () => {
        const [row] = buildPrefilledInvoices([invoice({ lines: [line({ name: "Zzz unknown", matchedProductId: 999, matchSource: "ai" })] })], photo, cat, vendors, newId);
        expect(row.lines[0]).toMatchObject({ productId: null, matchSource: null, extractedName: "Zzz unknown" });
    });
});
