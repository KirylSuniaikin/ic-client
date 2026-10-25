import { describe, it, expect } from "@jest/globals";
import { BRANCHES, BRANCH_ADLIYA_ID } from "../keetaFixtures.testutil";
import {
    KEETA_OUTCOMES,
    describeError,
    formatPeriods,
    formatStamp,
    knownCount,
    linkedBranchName,
    outcomeLabelKey,
    outcomeSeverity,
    secondsToClock,
    webhookEventLabelKey,
} from "./keetaFormat";

describe("secondsToClock", () => {
    it.each([
        [0, "00:00"],
        [32400, "09:00"],
        [84600, "23:30"],
        [86399, "23:59"],
        [86400, "24:00"],
    ])("writes %i seconds as %s", (seconds, expected) => {
        expect(secondsToClock(seconds)).toBe(expected);
    });
});

describe("formatPeriods", () => {
    it("joins a day's periods in order", () => {
        expect(formatPeriods([{ startTime: 36000, endTime: 50400 }, { startTime: 61200, endTime: 86400 }]))
            .toBe("10:00–14:00, 17:00–24:00");
    });

    it("reads Keeta's closed-day marker (the single period 0/0) as closed", () => {
        expect(formatPeriods([{ startTime: 0, endTime: 0 }])).toBeNull();
    });

    it("reads a day with no periods, or none given, as closed", () => {
        expect(formatPeriods([])).toBeNull();
        expect(formatPeriods(undefined)).toBeNull();
    });

    it("keeps a period that crosses midnight as Keeta wrote it", () => {
        expect(formatPeriods([{ startTime: 79200, endTime: 7200 }])).toBe("22:00–02:00");
    });
});

describe("formatStamp", () => {
    it("shows the server's Bahrain time as sent, without a zone shift", () => {
        expect(formatStamp("2026-10-23T08:44:12.345678")).toBe("2026-10-23 08:44");
    });

    it("returns null for an absent value and the raw text for an unrecognised one", () => {
        expect(formatStamp(null)).toBeNull();
        expect(formatStamp(undefined)).toBeNull();
        expect(formatStamp("")).toBeNull();
        expect(formatStamp("yesterday")).toBe("yesterday");
    });
});

describe("label keys", () => {
    it.each([1101, 1102, 1201, 1202, 1301, 1302, 1303])("gives event %i a label of its own", eventId => {
        expect(webhookEventLabelKey(eventId)).toBe(`events.${eventId}`);
    });

    it("renders any other event as the generic Event N", () => {
        expect(webhookEventLabelKey(9999)).toBe("events.unknown");
    });

    it("labels every known outcome and falls back for an unknown one", () => {
        for (const outcome of KEETA_OUTCOMES) {
            expect(outcomeLabelKey(outcome)).toBe(`outcomes.${outcome}`);
        }
        expect(outcomeLabelKey("SOMETHING_NEW")).toBe("outcomes.UNKNOWN");
    });
});

describe("outcomeSeverity", () => {
    it.each(["SUBMITTED", "PUSHED", "DRY_RUN", "UPLOADED"])("reads %s as success", outcome => {
        expect(outcomeSeverity(outcome)).toBe("success");
    });

    it.each(["DISABLED", "NO_ACTIVE_TOKEN", "BUSY", "SHOP_NOT_MAPPED", "NO_SHOP"])("reads %s as a state to fix", outcome => {
        expect(outcomeSeverity(outcome)).toBe("warning");
    });

    it.each(["KEETA_REJECTED", "KEETA_UNREACHABLE", "INVALID", "CLOSED_WEEK", "SOMETHING_NEW"])("reads %s as an error", outcome => {
        expect(outcomeSeverity(outcome)).toBe("error");
    });
});

describe("describeError", () => {
    it("uses an Error's own message", () => {
        expect(describeError(new Error("Keeta is down"), "Request failed")).toBe("Keeta is down");
    });

    it("does not print nothing for a thrown non-Error", () => {
        expect(describeError("boom", "Request failed")).toBe("Request failed");
    });

    it("uses the fallback for an Error with an empty message", () => {
        expect(describeError(new Error(""), "Request failed")).toBe("Request failed");
    });
});

describe("knownCount", () => {
    it("counts the rows that are listed, even while a reload runs or after one failed", () => {
        expect(knownCount(2, true, false)).toBe(2);
        expect(knownCount(3, false, true)).toBe(3);
    });

    it("has no count while the first read runs, or after it failed with nothing listed, so (0) never means unknown", () => {
        expect(knownCount(0, true, false)).toBeUndefined();
        expect(knownCount(0, false, true)).toBeUndefined();
    });

    it("counts a list that loaded without error and is empty as 0", () => {
        expect(knownCount(0, false, false)).toBe(0);
    });

    it("counts the rows on screen whatever state the read is in, a settled list included", () => {
        expect(knownCount(5, false, false)).toBe(5);
        expect(knownCount(4, true, true)).toBe(4);
    });

    it("has no count for an empty list whose read is running and has also failed", () => {
        expect(knownCount(0, true, true)).toBeUndefined();
    });
});

describe("linkedBranchName", () => {
    it("names the branch a shop is linked to", () => {
        expect(linkedBranchName(BRANCHES, BRANCH_ADLIYA_ID, "en")).toBe("Adliya");
    });

    it("answers null for a shop linked to nothing, so the caller can say so", () => {
        expect(linkedBranchName(BRANCHES, null, "en")).toBeNull();
    });

    it("shows the id of a branch outside the user's scope instead of claiming it is not linked", () => {
        expect(linkedBranchName(BRANCHES, "99999999-9999-9999-9999-999999999999", "en")).toBe("99999999-9999-9999-9999-999999999999");
    });
});
