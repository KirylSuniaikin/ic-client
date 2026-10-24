import { describe, it, expect } from "@jest/globals";
import { keetaNumber } from "./keetaNumber";

describe("keetaNumber", () => {
    it("is the last four digits of Keeta's order id behind a #", () => {
        expect(keetaNumber("756823555551234")).toBe("#1234");
    });

    it("keeps the leading zeros of the last four digits", () => {
        expect(keetaNumber("756823555550042")).toBe("#0042");
    });

    it("reads the last four digits of an id too long for a JavaScript number to hold exactly", () => {
        expect(keetaNumber("9007199254740993")).toBe("#0993");
    });

    it("keeps an id of four characters or fewer whole", () => {
        expect(keetaNumber("42")).toBe("#42");
        expect(keetaNumber("0042")).toBe("#0042");
    });
});
