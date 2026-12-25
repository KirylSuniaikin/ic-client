import {describe, it, expect} from "@jest/globals";
import {NOTICE_KEY_PATTERN, noticeIdentity, reportNotices} from "./noticeIdentity";

describe("noticeIdentity", () => {
    it("takes the notice's first number as its count", () => {
        expect(noticeIdentity("60 write-off lines in this period could not be costed.").count).toBe(60);
        expect(noticeIdentity("1,097 write-off lines came from the Spoilage sheet import.").count).toBe(1097);
        expect(noticeIdentity("3 of 40 ingredients sold this period have no cost.").count).toBe(3);
    });

    it("counts 0 for a notice that does not open with a number", () => {
        expect(noticeIdentity("Revenue here includes orders recorded before branches existed (pre Oct 2025).").count)
            .toBe(0);
        expect(noticeIdentity("Some months cover only part of the business.").count).toBe(0);
    });

    it("keeps the same key while the number and its singular or plural wording change", () => {
        const one = noticeIdentity("1 month has revenue on a channel with no app fee entered, which overstates profit.");
        const two = noticeIdentity("2 months have revenue on a channel with no app fee entered, which overstates profit.");
        expect(one.key).toBe(two.key);
        expect(noticeIdentity("1 category is unclassified, holding 4.500 BHD").key)
            .toBe(noticeIdentity("12 categories are unclassified, holding 300.250 BHD").key);
        expect(noticeIdentity("1 write-off line in this period could not be costed").key)
            .toBe(noticeIdentity("60 write-off lines in this period could not be costed").key);
    });

    it("tells different notices apart and gives a path-safe key", () => {
        const uncosted = noticeIdentity("60 write-off lines in this period could not be costed, so the totals are understated.");
        const imported = noticeIdentity("1097 write-off lines in this period came from the Spoilage sheet import.");
        expect(uncosted.key).not.toBe(imported.key);
        expect(uncosted.key).toMatch(/^[a-z-]+$/);
    });
});

describe("fallback keys", () => {
    it("always match the server's key pattern, however long or odd the text", () => {
        const texts = [
            "60 write-off lines in this period could not be costed.",
            "Some months cover only part of the business — see the branches named on each.",
            "12345",
            "",
            "Supercalifragilisticexpialidocious ".repeat(8),
        ];
        for (const text of texts) expect(noticeIdentity(text).key).toMatch(NOTICE_KEY_PATTERN);
    });
});

describe("reportNotices", () => {
    const notices = ["60 write-off lines could not be costed.", "Revenue includes orders before branches."];

    it("uses the server's keys and counts when the report sends them", () => {
        const noticeDetails = [
            {key: "write-offs-uncosted", count: 60, text: notices[0]},
            {key: "pre-branch-revenue", count: 0, text: notices[1]},
        ];
        expect(reportNotices({notices, noticeDetails})).toEqual(noticeDetails);
    });

    it("derives them from the text for a server that predates them", () => {
        expect(reportNotices({notices})).toEqual([
            {...noticeIdentity(notices[0]), text: notices[0]},
            {...noticeIdentity(notices[1]), text: notices[1]},
        ]);
    });
});
