import { describe, it, expect } from "@jest/globals";
import type { ProductTO } from "../inventory/types";
import type { PackInfo, PurchaseLineRow } from "./types";
import {
    checkUnitPrice,
    describeLineToConfirm,
    lineSignature,
    lineWarning,
    packNote,
    packToRemember,
} from "./lineChecks";

const product = (over: Partial<ProductTO> = {}): ProductTO => ({
    id: 1, name: "Dried parsley", targetPrice: 0.5, price: 0.5, isInventory: true, isPurchasable: true,
    isBundle: false, topVendor: null, unit: "GRAMS", ...over,
});

const row = (over: Partial<PurchaseLineRow> = {}): PurchaseLineRow => ({
    id: "l-1", productId: 1, quantity: 1, finalPrice: 6, price: 6, ...over,
});

const pack = (over: Partial<PackInfo> = {}): PackInfo => ({
    unit: "PKT", printedQuantity: 3, size: null, remembered: false, ...over,
});

describe("checkUnitPrice", () => {
    it("is normal up to 10% above or below the target", () => {
        expect(checkUnitPrice(2.85, 2.8, null)).toBeNull();
        expect(checkUnitPrice(1.1, 1, null)).toBeNull();
        expect(checkUnitPrice(0.9, 1, null)).toBeNull();
        expect(checkUnitPrice(1, 1, null)).toBeNull();
    });

    it("flags a price more than 10% above the target as a percentage", () => {
        expect(checkUnitPrice(1.101, 1, null)?.label).toBe("10% above target");
        expect(checkUnitPrice(1.25, 1, null)).toEqual({ basis: "target", reference: 1, label: "25% above target" });
    });

    it("flags a price more than 10% below the target as a percentage", () => {
        expect(checkUnitPrice(0.15, 0.6, null)?.label).toBe("75% below target");
        expect(checkUnitPrice(0.899, 1, null)?.label).toBe("10% below target");
    });

    it("says how many times the target from twice it up", () => {
        expect(checkUnitPrice(6, 0.5, null)?.label).toBe("12× target");
        expect(checkUnitPrice(2, 1, null)?.label).toBe("2× target");
        expect(checkUnitPrice(2.5, 1, null)?.label).toBe("2.5× target");
        expect(checkUnitPrice(1.9, 1, null)?.label).toBe("90% above target");
    });

    it("compares with the last price paid only when the product has no target", () => {
        expect(checkUnitPrice(1, null, 0.8)).toEqual({ basis: "last", reference: 0.8, label: "25% above last price 0.800" });
        expect(checkUnitPrice(1, 0, 0.8)?.basis).toBe("last");
        expect(checkUnitPrice(4, undefined, 0.8)?.label).toBe("5× last price 0.800");
        expect(checkUnitPrice(1, 1, 0.1)).toBeNull();
    });

    it("checks nothing without a target and a last price, or without a unit price", () => {
        expect(checkUnitPrice(5, null, null)).toBeNull();
        expect(checkUnitPrice(5, 0, 0)).toBeNull();
        expect(checkUnitPrice(null, 1, 1)).toBeNull();
        expect(checkUnitPrice(0, 1, 1)).toBeNull();
    });
});

describe("packNote", () => {
    it("is absent on a line that was not counted in packs", () => {
        expect(packNote(row())).toBeNull();
    });

    it("shows how the amount was worked out from cartons", () => {
        expect(packNote(row({ quantity: 200, pack: pack({ unit: "CTN", printedQuantity: 1, size: 200 }) })))
            .toEqual({ label: "1 ctn × 200", missing: false });
        expect(packNote(row({ quantity: 12, pack: pack({ unit: "BDL", printedQuantity: 2, size: 6 }) })))
            .toEqual({ label: "2 bdl × 6", missing: false });
    });

    it("warns while packets with no size on the invoice still carry the printed quantity", () => {
        expect(packNote(row({ quantity: 3, pack: pack() })))
            .toEqual({ label: "Pack size not on the invoice", missing: true });
    });

    it("turns the warning into the pack size once the amount is entered", () => {
        expect(packNote(row({ quantity: 300, pack: pack() }))).toEqual({ label: "3 pkt × 100", missing: false });
    });

    it("says nothing when the amount is not a round number of units per pack", () => {
        expect(packNote(row({ quantity: 10, pack: pack({ printedQuantity: 3 }) }))).toBeNull();
    });
});

describe("packToRemember", () => {
    it("remembers the pack size typed into a line whose invoice gave none", () => {
        expect(packToRemember(row({ quantity: 300, pack: pack() }))).toEqual({ packUnit: "PKT", packSize: 100 });
    });

    it("remembers nothing while the amount is still the printed quantity", () => {
        expect(packToRemember(row({ quantity: 3, pack: pack() }))).toBeNull();
    });

    it("never overrides a size printed in the name", () => {
        expect(packToRemember(row({ quantity: 400, pack: pack({ unit: "CTN", printedQuantity: 1, size: 200 }) }))).toBeNull();
    });

    it("replaces a remembered size that was corrected again", () => {
        const remembered = pack({ size: 100, remembered: true });
        expect(packToRemember(row({ quantity: 150, pack: remembered }))).toEqual({ packUnit: "PKT", packSize: 50 });
        expect(packToRemember(row({ quantity: 300, pack: remembered }))).toBeNull();
    });

    it("remembers nothing for a typed line", () => {
        expect(packToRemember(row())).toBeNull();
    });
});

describe("lineWarning", () => {
    it("is null for a line priced at its target", () => {
        expect(lineWarning(row({ quantity: 2, finalPrice: 1, price: 0.5 }), product())).toBeNull();
    });

    it("carries the deviation of a line far from its target", () => {
        expect(lineWarning(row(), product())).toEqual({
            deviation: { basis: "target", reference: 0.5, label: "12× target" },
            packMissing: false,
        });
    });

    it("derives the unit price from total and amount when it is not set", () => {
        expect(lineWarning(row({ price: null, quantity: 24, finalPrice: 3.6 }), product({ targetPrice: 0.6 }))?.deviation?.label)
            .toBe("75% below target");
    });

    it("flags a line whose pack size is missing even when there is nothing to compare the price with", () => {
        expect(lineWarning(row({ quantity: 3, pack: pack() }), product({ targetPrice: 0, price: null })))
            .toEqual({ deviation: null, packMissing: true });
    });

    it("checks nothing on a line with no product", () => {
        expect(lineWarning(row({ productId: null }), null)).toBeNull();
    });
});

describe("describeLineToConfirm", () => {
    it("lists a product bought by weight in kg against its target", () => {
        const r = row();
        expect(describeLineToConfirm(r, product(), lineWarning(r, product())!)).toEqual({
            id: "l-1", what: "Dried parsley · 1 kg", numbers: "6.000 / kg, target 0.500",
        });
    });

    it("lists a product bought by the piece in pcs against its last price", () => {
        const p = product({ name: "Oregano jar", unit: "PIECES", targetPrice: 0, price: 0.8 });
        const r = row({ quantity: 24, finalPrice: 24, price: 1 });
        expect(describeLineToConfirm(r, p, lineWarning(r, p)!)).toEqual({
            id: "l-1", what: "Oregano jar · 24 pcs", numbers: "1.000 / pcs, last 0.800",
        });
    });

    it("says why a line with a normal price is listed", () => {
        const p = product({ name: "Vinyl gloves", unit: "PIECES", targetPrice: 1.7 });
        const r = row({ quantity: 3, finalPrice: 5.098, price: 1.699, pack: pack() });
        expect(describeLineToConfirm(r, p, lineWarning(r, p)!).numbers).toBe("1.699 / pcs, pack size not on the invoice");
    });
});

describe("lineSignature", () => {
    it("changes with the product, the amount or the total, and with nothing else", () => {
        const base = row();
        expect(lineSignature({ ...base, printedName: "x", price: 9 })).toBe(lineSignature(base));
        expect(lineSignature({ ...base, quantity: 2 })).not.toBe(lineSignature(base));
        expect(lineSignature({ ...base, finalPrice: 7 })).not.toBe(lineSignature(base));
        expect(lineSignature({ ...base, productId: 2 })).not.toBe(lineSignature(base));
    });
});
