import { describe, it, expect } from "@jest/globals";
import { currentShiftMonthPrefix, currentShiftReportTitle } from "./shiftReportTitle";

describe("currentShiftMonthPrefix", () => {
    it("is the Bahrain month-year lead", () => {
        expect(currentShiftMonthPrefix(new Date("2026-11-30T21:00:00Z"))).toBe("dec-26-");
    });
});

describe("currentShiftReportTitle", () => {
    it("builds the lowercased month-year title", () => {
        expect(currentShiftReportTitle("Adliya", new Date("2026-12-19T10:00:00Z"))).toBe("dec-26-bh-adliya");
    });

    it("uses the Bahrain date: UTC 21:00 on the last day is already the 1st there", () => {
        expect(currentShiftReportTitle("HID", new Date("2026-11-30T21:00:00Z"))).toBe("dec-26-bh-hid");
    });

    it("stays in the old month just before Bahrain midnight", () => {
        expect(currentShiftReportTitle("HID", new Date("2026-11-30T20:59:00Z"))).toBe("nov-26-bh-hid");
    });

    it("keeps spaces in the branch name", () => {
        expect(currentShiftReportTitle("Old Town", new Date("2027-01-15T00:00:00Z"))).toBe("jan-27-bh-old town");
    });
});
