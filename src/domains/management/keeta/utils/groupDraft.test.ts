import { describe, it, expect } from "@jest/globals";
import {
    draftFromGroup,
    emptyGroupDraft,
    groupDraftErrors,
    groupLimits,
    hasGroupErrors,
    isCustomGroup,
    isRequiredGroup,
    isValidMax,
    isValidMin,
    sortGroups,
    toGroupRequest,
} from "./groupDraft";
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

describe("groupDraft: the errors", () => {
    it("requires a name when the group needs one", () => {
        const errors = groupDraftErrors(emptyGroupDraft(), true);

        expect(errors).toEqual({ name: "required", nameAr: null, min: null, max: null });
        expect(hasGroupErrors(errors)).toBe(true);
    });

    it("lets a seeded group's name stay empty, falling back to its standard wording", () => {
        const errors = groupDraftErrors(emptyGroupDraft(), false);

        expect(errors).toEqual({ name: null, nameAr: null, min: null, max: null });
        expect(hasGroupErrors(errors)).toBe(false);
    });

    it("refuses a name too long for the column, required or not", () => {
        const long = "x".repeat(256);

        expect(groupDraftErrors({ ...emptyGroupDraft(), name: long, nameAr: long }, false)).toMatchObject({ name: "tooLong", nameAr: "tooLong" });
    });

    it("flags a malformed minimum and maximum", () => {
        expect(groupDraftErrors({ ...emptyGroupDraft(), name: "Sauces", min: "-1", max: "0" }, true)).toEqual({
            name: null,
            nameAr: null,
            min: "invalid",
            max: "invalid",
        });
    });
});

describe("groupDraft: the request", () => {
    it("cleans the names, parses the counts and turns the repeat switch into 0 or 1", () => {
        const request = toGroupRequest({ name: "  Sauce   choice ", nameAr: " ", min: " 1", max: "3 ", repeatable: true });

        expect(request).toEqual({ name: "Sauce choice", nameAr: null, minNumber: 1, maxNumber: 3, repeatable: 1 });
    });

    it("sends no maximum when the field is empty", () => {
        const request = toGroupRequest({ ...emptyGroupDraft(), name: "Sauces" });

        expect(request).toEqual({ name: "Sauces", nameAr: null, minNumber: 0, maxNumber: null, repeatable: 0 });
    });
});

describe("groupDraft: the role and the rules", () => {
    it("calls only a CUSTOM group the owner's own", () => {
        expect(isCustomGroup({ role: "CUSTOM" })).toBe(true);
        expect(isCustomGroup({ role: "REMOVE" })).toBe(false);
        expect(isCustomGroup({ role: "BETTER_TOGETHER" })).toBe(false);
    });

    it("calls a group required from a minimum of 1", () => {
        expect(isRequiredGroup({ minNumber: 0 })).toBe(false);
        expect(isRequiredGroup({ minNumber: 1 })).toBe(true);
        expect(isRequiredGroup({ minNumber: 3 })).toBe(true);
    });
});

describe("groupDraft: the list order", () => {
    it("puts the custom groups first in the order they were made, then the rest by name, then id", () => {
        const groups = [
            makeGroup({ id: 9, role: "BETTER_TOGETHER", displayName: "Better together" }),
            makeGroup({ id: 44, role: "CUSTOM", displayName: "Zesty dips" }),
            makeGroup({ id: 3, role: "EXTRAS_M", displayName: "Extras" }),
            makeGroup({ id: 41, role: "CUSTOM", displayName: "Sauce choice" }),
            makeGroup({ id: 2, role: "EXTRAS_S", displayName: "Extras" }),
            makeGroup({ id: 7, role: "REMOVE", displayName: null, code: "grp-remove" }),
        ];

        expect(sortGroups(groups).map(group => group.id)).toEqual([41, 44, 9, 2, 3, 7]);
    });

    it("leaves the list it was given untouched", () => {
        const groups = [makeGroup({ id: 2, role: "DOUGH" }), makeGroup({ id: 1, role: "CUSTOM" })];

        sortGroups(groups);

        expect(groups.map(group => group.id)).toEqual([2, 1]);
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

    it.each(Object.keys(LIMIT_KEYS))("has a label for %s in English and Arabic", key => {
        expect(Object.keys(enKeetaAdmin.modifiers.groups)).toContain(key);
        expect(Object.keys(arKeetaAdmin.modifiers.groups)).toContain(key);
    });
});
