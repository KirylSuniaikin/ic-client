import { describe, it, expect } from "@jest/globals";
import type { OrderItem, OrderVersion } from "../../../order/types";
import { describeVersionChange, formatVersionTotal } from "./orderVersions";

function item(overrides: Partial<OrderItem> = {}): OrderItem {
    return { name: "Pepperoni", category: "Pizzas", size: "L", quantity: 1, amount: 3, description: "", ...overrides };
}

function version(overrides: Partial<OrderVersion> = {}): OrderVersion {
    return {
        id: 1, version_no: 1, created_at: "2026-12-29T19:42:36", edited_by: null, total: 9.4,
        payment_type: "Card", items: [item()], ...overrides,
    };
}

const COLA = item({ name: "Cola", category: "Beverages", size: "" });

describe("describeVersionChange", () => {
    it("names a removed line and the change of total", () => {
        const before = version({ items: [item(), COLA] });
        const after = version({ items: [item()], total: 8.6 });

        expect(describeVersionChange(before, after)).toBe("Removed 1x Cola · 9.40 → 8.60");
    });

    it("names an added line with its size and the units added", () => {
        const before = version({ items: [COLA], total: 0.8 });
        const after = version({ items: [COLA, item({ quantity: 2 })], total: 6.8 });

        expect(describeVersionChange(before, after)).toBe("Added 2x Pepperoni (L) · 0.80 → 6.80");
    });

    it("reports only the difference in quantity of a line that stayed", () => {
        const before = version({ items: [item({ quantity: 3 })] });
        const after = version({ items: [item({ quantity: 1 })] });

        expect(describeVersionChange(before, after)).toBe("Removed 2x Pepperoni (L)");
    });

    it("reads a changed size as the old line removed and the new one added", () => {
        const before = version({ items: [item()] });
        const after = version({ items: [item({ size: "M" })] });

        expect(describeVersionChange(before, after)).toBe("Removed 1x Pepperoni (L) · Added 1x Pepperoni (M)");
    });

    it("names a change of payment type", () => {
        expect(describeVersionChange(version(), version({ payment_type: "Cash" }))).toBe("Card → Cash");
    });

    it("is empty when the edit changed nothing a version stores", () => {
        expect(describeVersionChange(version(), version({ id: 2, version_no: 2 }))).toBe("");
    });
});

describe("formatVersionTotal", () => {
    it("prints two decimals", () => {
        expect(formatVersionTotal(8.6)).toBe("8.60");
    });

    it("prints a dash for an order stored without a total", () => {
        expect(formatVersionTotal(null)).toBe("—");
    });
});
