import { describe, it, expect } from "@jest/globals";
import { CONVERTED_GROUPS, makeAttachment, makeModifierTargets } from "../modifierGroupFixtures.testutil";
import i18n from "../../../../shared/i18n";
import { describePerOption, describeRule, groupMatches, modifierGroupChips, soldWithText } from "./modifierGroupText";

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

const inEnglish = (key: string, values?: Record<string, string | number>): string => i18n.t(key, { ns: "menuAdmin", lng: "en", ...values });

describe("soldWithText", () => {
    const pizzas = makeAttachment({ categoryId: 1, name: "Pizzas" });
    const pizzasML = makeAttachment({ categoryId: 1, name: "Pizzas", sizes: ["M", "L"] });
    const wraps = makeAttachment({ categoryId: 3, name: "Wraps" });
    const sides = makeAttachment({ categoryId: 4, name: "Sides" });
    const item = (id: number, name: string) => makeAttachment({ target: "ITEM", categoryId: null, itemGroupId: id, name });

    it.each([
        { given: [], text: "Not attached to anything" },
        { given: [pizzas], text: "Pizzas" },
        { given: [pizzas, wraps], text: "Pizzas, Wraps" },
        { given: [pizzasML], text: "Pizzas M, L" },
        { given: [item(9, "Margherita"), pizzasML], text: "Pizzas M, L + 1 item" },
        { given: [pizzas, item(9, "Margherita"), item(8, "Cola")], text: "Pizzas + 2 items" },
        { given: [pizzas, wraps, sides], text: "Pizzas, Wraps + 1 more" },
        { given: [pizzas, wraps, sides, item(9, "Margherita")], text: "Pizzas, Wraps + 2 more" },
        { given: [item(9, "Margherita")], text: "Margherita" },
        { given: [item(9, "Margherita"), item(8, "Cola")], text: "Margherita + 1 item" },
    ])("reads $text", ({ given, text }) => {
        expect(soldWithText(given, inEnglish)).toBe(text);
    });
});

describe("groupMatches", () => {
    const group = { name: "Dips", nameAr: "صلصات", attachments: [makeAttachment({ name: "Pizzas" }), makeAttachment({ target: "ITEM", categoryId: null, itemGroupId: 9, name: "Cola" })] };

    it.each([["", true], ["  ", true], ["dIp", true], ["صلص", true], ["pizz", true], ["cola", true], ["wrap", false]])("searches for %p: %p", (search, found) => {
        expect(groupMatches(group, search, null)).toBe(found);
    });

    describe("an item reached through a category", () => {
        const targets = makeModifierTargets();
        const onPizzas = { ...group, attachments: [makeAttachment({ categoryId: 1, name: "Pizzas" })] };

        it.each([["marghe", true], ["مارغريتا", true], ["cola", false]])("searches for %p: %p", (search, found) => {
            expect(groupMatches(onPizzas, search, targets)).toBe(found);
        });

        it("is not found while the item list is not read", () => {
            expect(groupMatches(onPizzas, "marghe", null)).toBe(false);
        });

        it("matches the item's category text the way the server does", () => {
            const loose = { ...targets.items[0], name: "Kids pizza", category: " pizzas" };

            expect(groupMatches(onPizzas, "kids", { ...targets, items: [loose] })).toBe(true);
        });

        it("counts only the sizes the group is attached to", () => {
            const small = { ...targets.items[0], itemGroupId: 12, name: "Kids pizza", sizes: ["S" as const] };
            const onLarge = { ...group, attachments: [makeAttachment({ categoryId: 1, name: "Pizzas", sizes: ["L"] })] };

            expect(groupMatches(onLarge, "kids", { ...targets, items: [small] })).toBe(false);
            expect(groupMatches(onPizzas, "kids", { ...targets, items: [small] })).toBe(true);
        });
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
        expect(CONVERTED_GROUPS.map(group => soldWithText(group.attachments, inEnglish))).toEqual(["Pizzas M, L", "Pizzas", "Pizzas", "Pizzas", "Pizzas, Wraps"]);
    });
});
