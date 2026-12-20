import { describe, it, expect } from "@jest/globals";
import { describeError, knownCount } from "./requestText";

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
