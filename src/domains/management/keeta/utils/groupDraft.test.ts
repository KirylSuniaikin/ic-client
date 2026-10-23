import { describe, it, expect } from "@jest/globals";
import { draftFromGroup, emptyGroupDraft, groupLimits, isValidMax, isValidMin, toGroupRequest } from "./groupDraft";
import type { GroupLimitsKey } from "./groupDraft";
import { makeGroup } from "../keetaCatalogFixtures.testutil";
import enKeetaAdmin from "../../../../shared/i18n/locales/en/keetaAdmin.json";
import arKeetaAdmin from "../../../../shared/i18n/locales/ar/keetaAdmin.json";

// A record, not an array: adding a wording to GroupLimitsKey fails `tsc` here until it is listed, and the
// test below then insists it has a label in both languages.
const LIMIT_KEYS: Record<GroupLimitsKey, true> = {
    limitsAny: true,
    limitsAtLeast: true,
    limitsUpTo: true,
    limitsExactly: true,
    limitsRange: true,
};

describe("groupDraft: the draft of a group", () => {
    it("starts a new group with no name, a minimum of 0, no maximum and no repeats", () => {
        expect(emptyGroupDraft()).toEqual({ name: "", nameAr: "", min: "0", max: "", repeatable: false });
    });

    it("holds the stored overrides of an existing group, leaving an inherited name empty", () => {
        const group = makeGroup({ name: null, nameAr: "إضافات", minNumber: 1, maxNumber: 3, repeatable: 1 });

        expect(draftFromGroup(group)).toEqual({ name: "", nameAr: "إضافات", min: "1", max: "3", repeatable: true });
    });

    it("writes an unbounded maximum as an empty field", () => {
        expect(draftFromGroup(makeGroup({ maxNumber: null })).max).toBe("");
    });
});

describe("groupDraft: the counts", () => {
    it.each(["0", "1", " 12 ", "2147483647"])("accepts %j as a minimum", text => {
        expect(isValidMin(text)).toBe(true);
    });

    it.each(["", "-1", "1.5", "two", "2147483648"])("refuses %j as a minimum", text => {
        expect(isValidMin(text)).toBe(false);
    });

    it.each(["", "  ", "1", "7"])("accepts %j as a maximum", text => {
        expect(isValidMax(text)).toBe(true);
    });

    it.each(["0", "-2", "1.5", "many", "2147483648"])("refuses %j as a maximum", text => {
        expect(isValidMax(text)).toBe(false);
    });
});

describe("groupDraft: the request", () => {
    it("trims the names, parses the counts and turns the repeat switch into 0 or 1", () => {
        const request = toGroupRequest({ name: "  Sauces ", nameAr: " ", min: " 1", max: "3 ", repeatable: true });

        expect(request).toEqual({ name: "Sauces", nameAr: null, minNumber: 1, maxNumber: 3, repeatable: 1 });
    });

    it("sends no maximum when the field is empty", () => {
        const request = toGroupRequest({ ...emptyGroupDraft(), name: "Sauces" });

        expect(request).toEqual({ name: "Sauces", nameAr: null, minNumber: 0, maxNumber: null, repeatable: 0 });
    });
});

describe("groupDraft: the wording of a size rule", () => {
    it.each([
        [{ minNumber: 0, maxNumber: null }, "limitsAny"],
        [{ minNumber: 2, maxNumber: null }, "limitsAtLeast"],
        [{ minNumber: 0, maxNumber: 3 }, "limitsUpTo"],
        [{ minNumber: 1, maxNumber: 1 }, "limitsExactly"],
        [{ minNumber: 1, maxNumber: 3 }, "limitsRange"],
    ])("describes %j as %s", (group, key) => {
        expect(groupLimits(group).key).toBe(key);
    });

    it("carries the minimum and maximum for the wording to print", () => {
        expect(groupLimits({ minNumber: 1, maxNumber: 3 }).values).toEqual({ min: 1, max: 3 });
    });
});

describe("groupDraft: the wording of a size rule in both languages", () => {
    it.each(Object.keys(LIMIT_KEYS))("has a label for %s in English and Arabic", key => {
        expect(Object.keys(enKeetaAdmin.catalog.groups)).toContain(key);
        expect(Object.keys(arKeetaAdmin.catalog.groups)).toContain(key);
    });
});
