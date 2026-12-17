import { describe, it, expect } from "@jest/globals";
import { toWriteOffMonths } from "./writeOffMonths";

describe("toWriteOffMonths", () => {
    it("titles each month like a report and keeps the server's order", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11"]).map(m => m.title)).toEqual(["dec-26", "nov-26"]);
    });

    it("titles each month with the report name the server sent", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11"], null, { "2026-12": "dec-26-bh-al-hidd", "2026-11": "nov-26-bh-al-hidd" })
            .map(m => m.title)).toEqual(["dec-26-bh-al-hidd", "nov-26-bh-al-hidd"]);
    });

    it("falls back to the bare month for a month the server sent no name for", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11"], null, { "2026-12": "dec-26-bh-al-hidd" }).map(m => m.title))
            .toEqual(["dec-26-bh-al-hidd", "nov-26"]);
    });

    it("marks only the first (newest) month as the current one", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11", "2026-10"]).map(m => m.isCurrent)).toEqual([true, false, false]);
    });

    it("gives each month its total when the server sent totals, a missing month counting as 0", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11"], { "2026-11": 12.5 }).map(m => m.total)).toEqual([0, 12.5]);
    });

    it("gives no totals when the server sent none", () => {
        expect(toWriteOffMonths(["2026-12"]).map(m => m.total)).toEqual([null]);
    });

    it("returns nothing for no months", () => {
        expect(toWriteOffMonths([])).toEqual([]);
    });
});
