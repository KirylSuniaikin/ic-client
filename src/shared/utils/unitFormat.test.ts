import { describe, it, expect } from "@jest/globals";
import { formatStockAmount, formatStockUnit, formatUnit, toStockAmount, toStockUnitCost } from "./unitFormat";

describe("formatUnit", () => {
    it("formats GRAMS as g", () => {
        const result = formatUnit("GRAMS");

        expect(result).toBe("g");
    });

    it("formats PIECES as pcs", () => {
        const result = formatUnit("PIECES");

        expect(result).toBe("pcs");
    });

    it("formats ML as ml", () => {
        const result = formatUnit("ML");

        expect(result).toBe("ml");
    });

    it("passes through an unknown non-null string unchanged", () => {
        const result = formatUnit("KG");

        expect(result).toBe("KG");
    });

    it("renders an em dash for null", () => {
        const result = formatUnit(null);

        expect(result).toBe("—");
    });

    it("renders an em dash for undefined", () => {
        const result = formatUnit(undefined);

        expect(result).toBe("—");
    });
});

describe("formatStockUnit", () => {
    it("formats GRAMS as kg: stock is counted per kilogram", () => {
        expect(formatStockUnit("GRAMS")).toBe("kg");
    });

    it("formats ML as L: stock is counted per litre", () => {
        expect(formatStockUnit("ML")).toBe("L");
    });

    it("formats PIECES as pcs", () => {
        expect(formatStockUnit("PIECES")).toBe("pcs");
    });

    it("renders an em dash for a product with no unit", () => {
        expect(formatStockUnit(null)).toBe("—");
    });
});

describe("stock-unit conversion", () => {
    it("shows a gram amount in kilograms", () => {
        expect(toStockAmount(250, "GRAMS")).toBe(0.25);
        expect(formatStockAmount(250, "GRAMS")).toBe("0.250 kg");
    });

    it("shows a millilitre amount in litres", () => {
        expect(formatStockAmount(1500, "ML", 2)).toBe("1.50 L");
    });

    it("leaves pieces untouched", () => {
        expect(toStockAmount(3, "PIECES")).toBe(3);
        expect(formatStockAmount(3, "PIECES")).toBe("3 pcs");
    });

    it("turns a per-gram cost into a per-kilogram cost and leaves per-piece costs alone", () => {
        expect(toStockUnitCost(0.0035, "GRAMS")).toBeCloseTo(3.5);
        expect(toStockUnitCost(0.2, "PIECES")).toBe(0.2);
    });
});
