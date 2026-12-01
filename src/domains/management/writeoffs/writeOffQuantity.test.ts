import { describe, expect, it } from "@jest/globals";
import { formatWriteOffQuantity, parseQuantity, quantityPatternFor } from "./writeOffQuantity";

describe("quantityPatternFor", () => {
    it.each(["GRAMS", "ML"] as const)("should_accept_only_whole_numbers_when_unit_is_%s", (unit) => {
        const pattern = quantityPatternFor(unit);

        expect(pattern.test("")).toBe(true);
        expect(pattern.test("311")).toBe(true);
        expect(pattern.test("0.3")).toBe(false);
        expect(pattern.test("1.")).toBe(false);
        expect(pattern.test("12345678")).toBe(false);
    });

    it("should_accept_up_to_three_decimals_when_unit_is_PIECES", () => {
        const pattern = quantityPatternFor("PIECES");

        expect(pattern.test("0.5")).toBe(true);
        expect(pattern.test("2.125")).toBe(true);
        expect(pattern.test("1.")).toBe(true);
        expect(pattern.test("2.1255")).toBe(false);
        expect(pattern.test("12345678")).toBe(false);
    });

    it("should_behave_like_PIECES_when_unit_is_null", () => {
        const pattern = quantityPatternFor(null);

        expect(pattern.test("0.5")).toBe(true);
        expect(pattern.test("2.125")).toBe(true);
        expect(pattern.test("2.1255")).toBe(false);
    });
});

describe("parseQuantity", () => {
    it.each(["", ".", "0", "0.000"])("should_return_null_when_input_is_%p", (raw) => {
        expect(parseQuantity(raw)).toBeNull();
    });

    it("should_return_the_number_when_positive", () => {
        expect(parseQuantity("311")).toBe(311);
        expect(parseQuantity("0.5")).toBe(0.5);
    });
});

describe("formatWriteOffQuantity", () => {
    it("should_append_the_unit", () => {
        expect(formatWriteOffQuantity(500, "GRAMS")).toBe("500 g");
        expect(formatWriteOffQuantity(2, "PIECES")).toBe("2 pcs");
        expect(formatWriteOffQuantity(880, "ML")).toBe("880 ml");
        expect(formatWriteOffQuantity(0.5, "PIECES")).toBe("0.5 pcs");
    });

    it("should_render_an_em_dash_when_quantity_is_null", () => {
        expect(formatWriteOffQuantity(null, "GRAMS")).toBe("—");
    });

    it("should_render_only_the_number_when_unit_is_null", () => {
        expect(formatWriteOffQuantity(3, null)).toBe("3");
    });
});
