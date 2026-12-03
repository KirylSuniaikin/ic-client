import { describe, it, expect } from "@jest/globals";
import { toWriteOffMonths } from "./writeOffMonths";

describe("toWriteOffMonths", () => {
    it("titles each month like a report and keeps the server's order", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11"]).map(m => m.title)).toEqual(["dec-26", "nov-26"]);
    });

    it("marks only the first (newest) month as the current one", () => {
        expect(toWriteOffMonths(["2026-12", "2026-11", "2026-10"]).map(m => m.isCurrent)).toEqual([true, false, false]);
    });

    it("returns nothing for no months", () => {
        expect(toWriteOffMonths([])).toEqual([]);
    });
});
