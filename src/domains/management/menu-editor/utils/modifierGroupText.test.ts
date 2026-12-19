import { describe, it, expect } from "@jest/globals";
import { CONVERTED_GROUPS, makeAttachment } from "../modifierGroupFixtures.testutil";
import { describeAppliesTo, describePerOption, describeRule, modifierGroupChips } from "./modifierGroupText";

describe("describeRule", () => {
    it.each([
        { min: 0, max: null, key: "modifierGroups.rule.optional", values: {} },
        { min: 0, max: 3, key: "modifierGroups.rule.optionalUpTo", values: { max: 3 } },
        { min: 1, max: 1, key: "modifierGroups.rule.requiredChoose", values: { min: 1 } },
        { min: 2, max: 2, key: "modifierGroups.rule.requiredChoose", values: { min: 2 } },
        { min: 1, max: null, key: "modifierGroups.rule.requiredAtLeast", values: { min: 1 } },
        { min: 1, max: 4, key: "modifierGroups.rule.requiredRange", values: { min: 1, max: 4 } },
    ])("reads min $min, max $max as $key", ({ min, max, key, values }) => {
        expect(describeRule({ min, max })).toEqual({ key, values });
    });
});

describe("describePerOption", () => {
    it("says nothing when each option may be taken once", () => {
        expect(describePerOption(1)).toBeNull();
    });

    it("names the count when an option may repeat", () => {
        expect(describePerOption(3)).toEqual({ key: "modifierGroups.rule.perOption", values: { n: 3 } });
    });
});

describe("describeAppliesTo", () => {
    const pizzas = makeAttachment({ categoryId: 1, name: "Pizzas" });
    const wraps = makeAttachment({ categoryId: 3, name: "Wraps" });
    const sides = makeAttachment({ categoryId: 4, name: "Sides" });
    const drinks = makeAttachment({ categoryId: 5, name: "Drinks" });

    it.each([
        { label: "none", given: [], key: "modifierGroups.appliesTo.none", values: {} },
        { label: "one", given: [pizzas], key: "modifierGroups.appliesTo.list", values: { names: "Pizzas" } },
        { label: "two", given: [pizzas, wraps], key: "modifierGroups.appliesTo.list", values: { names: "Pizzas, Wraps" } },
        { label: "three", given: [pizzas, wraps, sides], key: "modifierGroups.appliesTo.more", values: { names: "Pizzas, Wraps", n: 1 } },
        { label: "four", given: [pizzas, wraps, sides, drinks], key: "modifierGroups.appliesTo.more", values: { names: "Pizzas, Wraps", n: 2 } },
        {
            label: "a category narrowed to sizes",
            given: [makeAttachment({ categoryId: 1, name: "Pizzas", sizes: ["M", "L"] })],
            key: "modifierGroups.appliesTo.list",
            values: { names: "Pizzas (M, L)" },
        },
        {
            label: "an item",
            given: [makeAttachment({ target: "ITEM", categoryId: null, itemGroupId: 9, name: "Margherita" })],
            key: "modifierGroups.appliesTo.list",
            values: { names: "Margherita" },
        },
    ])("reads $label", ({ given, key, values }) => {
        expect(describeAppliesTo(given)).toEqual({ key, values });
    });
});

describe("modifierGroupChips", () => {
    it.each([
        { soldOnOurs: true, soldOnKeeta: true, enabled: true, archived: false, expected: { keetaOnly: false, off: false, archived: false } },
        { soldOnOurs: false, soldOnKeeta: true, enabled: true, archived: false, expected: { keetaOnly: true, off: false, archived: false } },
        { soldOnOurs: true, soldOnKeeta: false, enabled: true, archived: false, expected: { keetaOnly: false, off: false, archived: false } },
        { soldOnOurs: false, soldOnKeeta: false, enabled: true, archived: false, expected: { keetaOnly: false, off: false, archived: false } },
        { soldOnOurs: true, soldOnKeeta: true, enabled: false, archived: false, expected: { keetaOnly: false, off: true, archived: false } },
        { soldOnOurs: true, soldOnKeeta: true, enabled: true, archived: true, expected: { keetaOnly: false, off: false, archived: true } },
    ])("flags %j", ({ expected, ...group }) => {
        expect(modifierGroupChips(group)).toEqual(expected);
    });
});

describe("the five converted groups", () => {
    it("reads the rule of each in words", () => {
        const [dough, garlic, extras, drizzles, remove] = CONVERTED_GROUPS;

        expect(describeRule(dough).key).toBe("modifierGroups.rule.requiredChoose");
        expect(describeRule(garlic).key).toBe("modifierGroups.rule.requiredChoose");
        expect(describeRule(extras).key).toBe("modifierGroups.rule.optional");
        expect(describeRule(drizzles).key).toBe("modifierGroups.rule.optional");
        expect(describeRule(remove).key).toBe("modifierGroups.rule.optional");
    });

    it("reads where each applies", () => {
        const keys = CONVERTED_GROUPS.map(group => describeAppliesTo(group.attachments));

        expect(keys[0].values).toEqual({ names: "Pizzas (M, L)" });
        expect(keys[4].values).toEqual({ names: "Pizzas, Wraps" });
        expect(keys.every(text => text.key === "modifierGroups.appliesTo.list")).toBe(true);
    });
});
