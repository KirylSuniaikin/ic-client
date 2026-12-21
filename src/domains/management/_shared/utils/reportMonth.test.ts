import { describe, it, expect } from "@jest/globals";
import { currentInventoryMonth, currentReportMonth, isReportOfMonth } from "./reportMonth";

describe("currentReportMonth", () => {
    it("turns over at Bahrain midnight, not UTC midnight", () => {
        expect(currentReportMonth(new Date("2026-11-30T20:59:00Z"))).toEqual({ titlePrefix: "nov-26-", label: "November 2026" });
        expect(currentReportMonth(new Date("2026-11-30T21:00:00Z"))).toEqual({ titlePrefix: "dec-26-", label: "December 2026" });
    });
});

describe("currentInventoryMonth", () => {
    it.each([
        ["the 1st, from Bahrain midnight", "2026-11-30T21:00:00Z", "nov-26-", "November 2026"],
        ["the last minute of the 3rd", "2026-12-03T20:59:00Z", "nov-26-", "November 2026"],
        ["the 4th, from Bahrain midnight", "2026-12-03T21:00:00Z", "dec-26-", "December 2026"],
        ["the last minute of the month", "2026-12-31T20:59:00Z", "dec-26-", "December 2026"],
        ["1 January", "2026-12-31T21:00:00Z", "dec-26-", "December 2026"],
        ["the last minute of 3 January", "2027-01-03T20:59:00Z", "dec-26-", "December 2026"],
        ["4 January", "2027-01-03T21:00:00Z", "jan-27-", "January 2027"],
    ])("files a count taken on %s under the right month", (_when, now, titlePrefix, label) => {
        expect(currentInventoryMonth(new Date(now))).toEqual({ titlePrefix, label });
    });
});

describe("isReportOfMonth", () => {
    const december = currentReportMonth(new Date("2026-12-21T10:00:00Z"));

    it("matches the title's month and year", () => {
        expect(isReportOfMonth("dec-26-bh-al-hidd-andrew", december)).toBe(true);
        expect(isReportOfMonth("Dec-26-BH-Al Hidd", december)).toBe(true);
        expect(isReportOfMonth("dec-25-bh-al-hidd", december)).toBe(false);
        expect(isReportOfMonth("nov-26-bh-al-hidd", december)).toBe(false);
    });
});
