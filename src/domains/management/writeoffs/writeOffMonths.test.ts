import { describe, it, expect } from "@jest/globals";
import { listWriteOffMonths, monthDateRange } from "./writeOffMonths";

describe("listWriteOffMonths", () => {
    it("lists Nov 2025 to the current month, newest first, titled like reports", () => {
        const months = listWriteOffMonths(new Date(2026, 11, 2));

        expect(months).toHaveLength(14);
        expect(months[0]).toEqual({ yearMonth: "2026-12", title: "dec-26" });
        expect(months[1].title).toBe("nov-26");
        expect(months[13]).toEqual({ yearMonth: "2025-11", title: "nov-25" });
    });

    it("never goes before the first data month", () => {
        expect(listWriteOffMonths(new Date(2025, 5, 1))).toEqual([{ yearMonth: "2025-11", title: "nov-25" }]);
    });
});

describe("monthDateRange", () => {
    it("spans the first to the last day of the month", () => {
        expect(monthDateRange("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
        expect(monthDateRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
        expect(monthDateRange("2026-04")).toEqual({ from: "2026-04-01", to: "2026-04-30" });
    });
});
