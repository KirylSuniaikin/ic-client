import { describe, it, expect } from "@jest/globals";
import {
    GroupDraftInvalidError,
    attachmentFromCategory,
    attachmentFromItem,
    draftFromGroup,
    emptyGroupDraft,
    groupErrors,
    hasGroupErrors,
    offerableCategories,
    offerableItems,
    toGroupRequest,
} from "./modifierGroupDraft";
import type { GroupDraft } from "./modifierGroupDraft";
import { CONVERTED_GROUPS, makeAttachment, makeModifierGroupSummary, makeModifierTargets } from "../modifierGroupFixtures.testutil";

function draftWith(changes: Partial<GroupDraft>): GroupDraft {
    return { ...emptyGroupDraft(), name: "Sauces", ...changes };
}

describe("emptyGroupDraft", () => {
    it("starts optional, unlimited, not repeatable, one price, on every channel, on, attached to nothing", () => {
        const draft = emptyGroupDraft();

        expect(draft).toMatchObject({
            name: "",
            nameAr: "",
            required: false,
            unlimited: true,
            repeatable: false,
            pricing: "ONE_PRICE",
            soldOnOurs: true,
            soldOnKeeta: true,
            enabled: true,
            attachments: [],
        });
    });
});

describe("draftFromGroup", () => {
    it("reads the rule, channels and names of a stored group", () => {
        const group = makeModifierGroupSummary({
            name: "Sauces",
            nameAr: null,
            min: 1,
            max: 3,
            maxPerOption: 2,
            pricing: "PER_SIZE",
            soldOnOurs: false,
            enabled: false,
        });

        expect(draftFromGroup(group)).toMatchObject({
            name: "Sauces",
            nameAr: "",
            required: true,
            min: "1",
            max: "3",
            unlimited: false,
            repeatable: true,
            maxPerOption: "2",
            pricing: "PER_SIZE",
            soldOnOurs: false,
            soldOnKeeta: true,
            enabled: false,
        });
    });

    it("reads min 0 as optional and max null as no limit", () => {
        const draft = draftFromGroup(makeModifierGroupSummary({ min: 0, max: null, maxPerOption: 1 }));

        expect(draft).toMatchObject({ required: false, unlimited: true, repeatable: false });
    });

    it("reads a category with a size list as having sizes, and null as every size once the targets say so", () => {
        const group = makeModifierGroupSummary({
            attachments: [
                makeAttachment({ categoryId: 1, name: "Pizzas", sizes: ["S", "L"] }),
                makeAttachment({ categoryId: 2, name: "Drinks", sizes: null }),
                makeAttachment({ target: "ITEM", categoryId: null, itemGroupId: 10, name: "Pepperoni", sizes: null }),
            ],
        });

        const withoutTargets = draftFromGroup(group).attachments;
        const withTargets = draftFromGroup(group, makeModifierTargets().categories).attachments;

        expect(withoutTargets.map(row => [row.categorySizes, row.sizes])).toEqual([["SML", ["S", "L"]], [null, []], [null, []]]);
        expect(withTargets.map(row => [row.categorySizes, row.sizes])).toEqual([["SML", ["S", "L"]], ["ONE", []], [null, []]]);
    });

    it("reads a null size list of a category with sizes as all three", () => {
        const group = makeModifierGroupSummary({ attachments: [makeAttachment({ categoryId: 1, sizes: null })] });

        const [row] = draftFromGroup(group, makeModifierTargets().categories).attachments;

        expect(row.sizes).toEqual(["S", "M", "L"]);
    });
});

type MappingCase = [string, Partial<GroupDraft>, Record<string, number | null>];

const MAPPING_CASES: MappingCase[] = [
    ["optional sends min 0 whatever was typed", { required: false, min: "5" }, { min: 0 }],
    ["required sends the typed min", { required: true, min: "2" }, { min: 2 }],
    ["unlimited sends max null", { unlimited: true, max: "7" }, { max: null }],
    ["a limit sends the typed max", { unlimited: false, max: "4" }, { max: 4 }],
    ["not repeatable sends maxPerOption 1", { repeatable: false, maxPerOption: "9" }, { maxPerOption: 1 }],
    ["repeatable sends the typed maxPerOption", { repeatable: true, maxPerOption: "3", unlimited: true }, { maxPerOption: 3 }],
];

describe("toGroupRequest", () => {
    it.each(MAPPING_CASES)("%s", (_name, changes, expected) => {
        const request = toGroupRequest(draftWith(changes), "CHOICE");

        expect(request).toMatchObject(expected);
    });

    it("cleans the name, sends a blank Arabic name as null, and carries the kind it is given", () => {
        const request = toGroupRequest(draftWith({ name: "  Hot   sauces ", nameAr: "   " }), "SYSTEM");

        expect(request).toMatchObject({ name: "Hot sauces", nameAr: null, kind: "SYSTEM" });
    });

    it("carries pricing, channels and the on/off switch", () => {
        const request = toGroupRequest(draftWith({ pricing: "PER_SIZE", soldOnOurs: false, soldOnKeeta: true, enabled: false }), "CHOICE");

        expect(request).toMatchObject({ pricing: "PER_SIZE", soldOnOurs: false, soldOnKeeta: true, enabled: false });
    });

    it("sends all three sizes of a category as sizes null, and fewer as the picked list in S, M, L order", () => {
        const pizzas = attachmentFromCategory(makeModifierTargets().categories[0]);
        const request = toGroupRequest(
            draftWith({
                attachments: [
                    pizzas,
                    { ...pizzas, categoryId: 5, sizes: ["L", "S"] },
                    { ...pizzas, categoryId: 6, sizes: ["M"] },
                ],
            }),
            "CHOICE"
        );

        expect(request.attachments.map(row => row.sizes)).toEqual([null, ["S", "L"], ["M"]]);
    });

    it("sends a category without sizes and an item with sizes null", () => {
        const targets = makeModifierTargets();
        const request = toGroupRequest(
            draftWith({ attachments: [attachmentFromCategory(targets.categories[1]), attachmentFromItem(targets.items[0])] }),
            "CHOICE"
        );

        expect(request.attachments).toEqual([
            { target: "CATEGORY", categoryId: 2, itemGroupId: null, sizes: null },
            { target: "ITEM", categoryId: null, itemGroupId: 10, sizes: null },
        ]);
    });

    it("refuses a draft that has an error, as a bug of the caller", () => {
        expect(() => toGroupRequest(draftWith({ required: true, min: "" }), "CHOICE")).toThrow(GroupDraftInvalidError);
    });

    it.each(CONVERTED_GROUPS.map(group => [group.name, group] as const))("sends the stored rule of %s back unchanged", (_name, group) => {
        const request = toGroupRequest(draftFromGroup(group), group.kind);

        expect(request).toMatchObject({ min: group.min, max: group.max, maxPerOption: group.maxPerOption, pricing: group.pricing });
    });
});

describe("groupErrors", () => {
    it("accepts the defaults with a name", () => {
        expect(hasGroupErrors(groupErrors(draftWith({})))).toBe(false);
    });

    it.each([
        ["", "required"],
        ["   ", "required"],
        ["x".repeat(256), "tooLong"],
    ] as const)("flags the name %j as %s", (name, expected) => {
        expect(groupErrors(draftWith({ name })).name).toBe(expected);
    });

    it.each(["", "0", "-1", "1.5", "abc"])("flags a required minimum of %j", min => {
        expect(groupErrors(draftWith({ required: true, min })).min).toBe("minNeeded");
    });

    it("ignores the minimum text while optional", () => {
        expect(groupErrors(draftWith({ required: false, min: "abc" })).min).toBeNull();
    });

    it.each(["", "0", "x", "1.5"])("flags a maximum of %j as below 1", max => {
        expect(groupErrors(draftWith({ unlimited: false, max })).max).toBe("maxBelowOne");
    });

    it("flags a maximum below the minimum", () => {
        expect(groupErrors(draftWith({ required: true, min: "3", unlimited: false, max: "2" })).max).toBe("maxBelowMin");
    });

    it("accepts a maximum equal to the minimum", () => {
        expect(groupErrors(draftWith({ required: true, min: "2", unlimited: false, max: "2" })).max).toBeNull();
    });

    it("ignores the maximum text while unlimited", () => {
        expect(groupErrors(draftWith({ unlimited: true, max: "0" })).max).toBeNull();
    });

    it.each(["", "0", "x"])("flags a per-option limit of %j as below 1", maxPerOption => {
        expect(groupErrors(draftWith({ repeatable: true, maxPerOption })).maxPerOption).toBe("perOptionBelowOne");
    });

    it("flags a per-option limit above the maximum only when a maximum is set", () => {
        const limited = groupErrors(draftWith({ repeatable: true, maxPerOption: "4", unlimited: false, max: "3" }));
        const unlimited = groupErrors(draftWith({ repeatable: true, maxPerOption: "4", unlimited: true }));

        expect(limited.maxPerOption).toBe("perOptionAboveMax");
        expect(unlimited.maxPerOption).toBeNull();
    });

    it("ignores the per-option text while not repeatable", () => {
        expect(groupErrors(draftWith({ repeatable: false, maxPerOption: "0" })).maxPerOption).toBeNull();
    });

    it("flags a category with sizes that has none picked, and no other attachment", () => {
        const targets = makeModifierTargets();
        const pizzas = { ...attachmentFromCategory(targets.categories[0]), sizes: [] };
        const drinks = attachmentFromCategory(targets.categories[1]);
        const item = attachmentFromItem(targets.items[0]);

        expect(groupErrors(draftWith({ attachments: [pizzas] })).sizeNeeded).toBe(true);
        expect(groupErrors(draftWith({ attachments: [drinks, item] })).sizeNeeded).toBe(false);
    });

    it("reports an error through hasGroupErrors", () => {
        expect(hasGroupErrors(groupErrors(draftWith({ name: "" })))).toBe(true);
        expect(hasGroupErrors(groupErrors(draftWith({ unlimited: false, max: "0" })))).toBe(true);
    });
});

describe("attachments", () => {
    it("adds a category with sizes with all three on, and one without with none", () => {
        const { categories } = makeModifierTargets();

        expect(attachmentFromCategory(categories[0])).toMatchObject({ categoryId: 1, categorySizes: "SML", sizes: ["S", "M", "L"] });
        expect(attachmentFromCategory(categories[1])).toMatchObject({ categoryId: 2, categorySizes: "ONE", sizes: [] });
    });

    it("adds an item by its group id", () => {
        expect(attachmentFromItem(makeModifierTargets().items[2])).toMatchObject({ target: "ITEM", itemGroupId: 20, name: "Cola" });
    });

    it("offers neither the Combo Deals category nor its items", () => {
        const targets = makeModifierTargets({
            categories: [...makeModifierTargets().categories, { id: 9, name: "Combo Deals", nameAr: null, sizes: "SML", itemCount: 1 }],
            items: [
                ...makeModifierTargets().items,
                { itemGroupId: 90, name: "Family Combo", nameAr: null, category: "Combo Deals", sizes: ["S", "M", "L"], groupCount: 0, overridden: false },
            ],
        });

        expect(offerableCategories(targets, []).map(row => row.id)).toEqual([1, 2]);
        expect(offerableItems(targets, []).map(row => row.itemGroupId)).toEqual([10, 11, 20]);
    });

    it("does not offer a target that is already attached", () => {
        const targets = makeModifierTargets();
        const attached = [attachmentFromCategory(targets.categories[0]), attachmentFromItem(targets.items[2])];

        expect(offerableCategories(targets, attached).map(row => row.id)).toEqual([2]);
        expect(offerableItems(targets, attached).map(row => row.itemGroupId)).toEqual([10, 11]);
    });
});
