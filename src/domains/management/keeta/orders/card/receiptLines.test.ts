import { describe, it, expect } from "@jest/globals";
import { parseReceipt } from "./receiptLines";

describe("parseReceipt", () => {
    it("drops the printer codes and keeps size, weight and reverse video", () => {
        const lines = parseReceipt("\x1B@\x1Ba\x00\x1B!\x38\n\n\nIC PIZZA\n\n\n\x1B!\x081x Pepperoni\n   \x1DB\x01NO Onion\x1DB\x00\n\n\n");

        expect(lines).toEqual([
            { segments: [{ text: "IC PIZZA", inverted: false }], large: true, bold: true },
            { segments: [], large: true, bold: true },
            { segments: [{ text: "1x Pepperoni", inverted: false }], large: false, bold: true },
            { segments: [{ text: "   ", inverted: false }, { text: "NO Onion", inverted: true }], large: false, bold: true },
        ]);
    });

    it("gives no lines for an empty ticket", () => {
        expect(parseReceipt("")).toEqual([]);
        expect(parseReceipt("\n\n")).toEqual([]);
    });
});
