import { describe, expect, it } from "@jest/globals";
import { makeItemModifiers, makeItemOverride, makeResolvedGroup, makeResolvedOption, onePrice } from "../modifierGroupFixtures.testutil";
import {
    addItemGroup,
    applyPriorityChanges,
    draftFromItemModifiers,
    hasItemGroupErrors,
    isOverridden,
    itemDraftHasErrors,
    itemGroupErrors,
    movedGroupId,
    removeItemGroup,
    reorderPriorities,
    resetAll,
    sameItemDraft,
    resetGroup,
    seedOptionPrices,
    toItemModifiersRequest,
    updateGroupOverride,
    updateOptionOverride,
    blankGroupOverride,
} from "./itemOverrideDraft";
import type { ItemModifiersDraft } from "./itemOverrideDraft";

const EMPTY: ItemModifiersDraft = { overrides: [], itemGroupIds: [] };

describe("draftFromItemModifiers and toItemModifiersRequest", () => {
    it("sends an empty draft as nothing", () => {
        expect(toItemModifiersRequest(draftFromItemModifiers(makeItemModifiers()))).toEqual({ overrides: [], itemGroupIds: [] });
    });

    it.each([
        ["a hidden group", makeItemOverride({ groupId: 60, hidden: true }), { hidden: true, priority: null, min: null, max: null, options: [] }],
        ["a priority", makeItemOverride({ groupId: 60, priority: 15 }), { hidden: false, priority: 15, min: null, max: null, options: [] }],
        ["min and max", makeItemOverride({ groupId: 60, min: 1, max: 3 }), { hidden: false, priority: null, min: 1, max: 3, options: [] }],
        [
            "a hidden option",
            makeItemOverride({ groupId: 60, options: [{ optionId: 600, hidden: true, isDefault: null, prices: null }] }),
            { hidden: false, priority: null, min: null, max: null, options: [{ optionId: 600, hidden: true, isDefault: null, prices: null }] },
        ],
        [
            "a price override",
            makeItemOverride({ groupId: 60, options: [{ optionId: 600, hidden: false, isDefault: true, prices: onePrice(0.75, 0.8) }] }),
            { hidden: false, priority: null, min: null, max: null, options: [{ optionId: 600, hidden: false, isDefault: true, prices: onePrice(0.75, 0.8) }] },
        ],
    ])("round-trips %s", (_name, override, expected) => {
        const to = makeItemModifiers({ overrides: [override], itemGroupIds: [9] });

        const request = toItemModifiersRequest(draftFromItemModifiers(to));

        expect(request).toEqual({ overrides: [{ groupId: 60, ...expected }], itemGroupIds: [9] });
    });

    it("leaves out a group whose fields all inherit, and an option that inherits", () => {
        const draft: ItemModifiersDraft = {
            overrides: [{ ...blankGroupOverride(60), options: [{ optionId: 600, hidden: false, isDefault: null, prices: null }] }, { ...blankGroupOverride(61), min: "2" }],
            itemGroupIds: [],
        };

        expect(toItemModifiersRequest(draft).overrides.map(override => override.groupId)).toEqual([61]);
    });
});

describe("overriding and resetting", () => {
    it("leaves no override after a switch is turned off and on again", () => {
        const off = updateGroupOverride(EMPTY, 60, group => ({ ...group, hidden: true }));
        const on = updateGroupOverride(off, 60, group => ({ ...group, hidden: false }));

        expect(off.overrides).toHaveLength(1);
        expect(on.overrides).toEqual([]);
    });

    it("leaves no option override once the option inherits again", () => {
        const hidden = updateOptionOverride(EMPTY, 60, 600, option => ({ ...option, hidden: true }));
        const back = updateOptionOverride(hidden, 60, 600, option => ({ ...option, hidden: false }));

        expect(isOverridden(hidden.overrides[0])).toBe(true);
        expect(back.overrides).toEqual([]);
    });

    it("resets one group, or every group but keeps the item-only groups", () => {
        const draft: ItemModifiersDraft = {
            overrides: [{ ...blankGroupOverride(60), hidden: true }, { ...blankGroupOverride(61), min: "1" }],
            itemGroupIds: [70],
        };

        expect(resetGroup(draft, 60).overrides.map(group => group.groupId)).toEqual([61]);
        expect(resetAll(draft)).toEqual({ overrides: [], itemGroupIds: [70] });
    });

    it("adds an item-only group once and removes it", () => {
        const added = addItemGroup(addItemGroup(EMPTY, 70), 70);

        expect(added.itemGroupIds).toEqual([70]);
        expect(removeItemGroup(added, 70, false).itemGroupIds).toEqual([]);
    });

    it("drops the override of a removed group unless the category still attaches it", () => {
        const draft: ItemModifiersDraft = { overrides: [{ ...blankGroupOverride(70), hidden: true }, { ...blankGroupOverride(71), min: "1" }], itemGroupIds: [70, 71] };

        expect(removeItemGroup(draft, 70, false)).toEqual({ overrides: [{ ...blankGroupOverride(71), min: "1" }], itemGroupIds: [71] });
        expect(removeItemGroup(draft, 70, true)).toEqual({ overrides: draft.overrides, itemGroupIds: [71] });
    });
});

describe("itemGroupErrors", () => {
    const inherited = { min: 0, max: 3 };

    it.each([
        ["blank fields", "", "", { min: false, max: false, maxBelowMin: false }],
        ["a negative min", "-1", "", { min: true, max: false, maxBelowMin: false }],
        ["a min that is not whole", "1.5", "", { min: true, max: false, maxBelowMin: false }],
        ["a max of 0", "", "0", { min: false, max: true, maxBelowMin: false }],
        ["a max below the typed min", "3", "2", { min: false, max: false, maxBelowMin: true }],
        ["a min above the inherited max", "5", "", { min: false, max: false, maxBelowMin: true }],
        ["a valid pair", "1", "2", { min: false, max: false, maxBelowMin: false }],
    ])("reports %s", (_name, min, max, expected) => {
        const errors = itemGroupErrors({ ...blankGroupOverride(60), min, max }, inherited);

        expect({ min: errors.min, max: errors.max, maxBelowMin: errors.maxBelowMin }).toEqual(expected);
    });

    it("lets an unlimited inherited max take any min", () => {
        expect(hasItemGroupErrors(itemGroupErrors({ ...blankGroupOverride(60), min: "9" }, { min: 0, max: null }))).toBe(false);
    });

    it("blocks a price override with no price, or with no size offered", () => {
        const group = {
            ...blankGroupOverride(60),
            options: [
                {
                    optionId: 600,
                    hidden: false,
                    isDefault: null,
                    prices: [{ size: null, price: "", keetaPrice: "", storedKeetaPrice: null, offered: true }],
                },
                {
                    optionId: 601,
                    hidden: false,
                    isDefault: null,
                    prices: [{ size: "S" as const, price: "1", keetaPrice: "", storedKeetaPrice: null, offered: false }],
                },
            ],
        };

        const errors = itemGroupErrors(group, inherited);

        expect(errors.options[600].priceNeeded).toBe(true);
        expect(errors.options[601].sizeNeeded).toBe(true);
        expect(itemDraftHasErrors({ overrides: [group], itemGroupIds: [] }, new Map([[60, inherited]]))).toBe(true);
    });
});

describe("seedOptionPrices", () => {
    it("seeds one price from a ONE_PRICE group", () => {
        const to = makeItemModifiers();

        expect(seedOptionPrices(to, 60, 600, "ONE_PRICE")).toEqual([{ size: null, price: "0.5", keetaPrice: "0.5", storedKeetaPrice: null, offered: true }]);
    });

    it("seeds S, M and L from each size's resolved option, and marks a missing size as not offered", () => {
        const group = (price: number) => makeResolvedGroup({ pricing: "PER_SIZE", options: [makeResolvedOption({ price, keetaPrice: null })] });
        const to = makeItemModifiers({
            sizes: [
                { menuItemId: 1, size: "S", groups: [group(0.3)] },
                { menuItemId: 2, size: "M", groups: [] },
                { menuItemId: 3, size: "L", groups: [group(0.5)] },
            ],
        });

        const seeded = seedOptionPrices(to, 60, 600, "PER_SIZE");

        expect(seeded.map(row => [row.size, row.price, row.offered])).toEqual([
            ["S", "0.3", true],
            ["M", "", false],
            ["L", "0.5", true],
        ]);
    });
});

describe("reorderPriorities", () => {
    const entries = (...priorities: number[]) => priorities.map((priority, index) => ({ groupId: index + 1, priority }));
    const NONE = new Map<number, number>();

    it.each([
        ["the midpoint between its neighbours", entries(10, 99, 40), 2, [{ groupId: 2, priority: 25 }]],
        ["last + 10 at the end", entries(10, 20, 5), 3, [{ groupId: 3, priority: 30 }]],
        ["half the first at the start", entries(5, 50, 60), 1, [{ groupId: 1, priority: 25 }]],
    ])("places the moved group at %s", (_name, order, moved, expected) => {
        expect(reorderPriorities(order, moved, NONE)).toEqual(expected);
    });

    it("renumbers every group 10, 20, 30 when there is no gap", () => {
        // Group 2 moved between 20 and 21: no integer strictly between.
        expect(reorderPriorities(entries(20, 20, 21), 2, NONE)).toEqual([
            { groupId: 1, priority: 10 },
            { groupId: 2, priority: 20 },
            { groupId: 3, priority: 30 },
        ]);
    });

    it("renumbers when the first neighbour is below 2, and never goes to 0 or below", () => {
        const changes = reorderPriorities(entries(7, 1), 1, NONE);

        expect(changes).toEqual([
            { groupId: 1, priority: 10 },
            { groupId: 2, priority: 20 },
        ]);
        expect(changes.every(change => change.priority !== null && change.priority >= 1)).toBe(true);
    });

    it("gives null to a group whose number equals the one it inherits", () => {
        const inherited = new Map([
            [1, 10],
            [3, 99],
        ]);

        expect(reorderPriorities(entries(20, 20, 21), 2, inherited)).toEqual([
            { groupId: 1, priority: null },
            { groupId: 2, priority: 20 },
            { groupId: 3, priority: 30 },
        ]);
        expect(reorderPriorities(entries(10, 99, 40), 2, new Map([[2, 25]]))).toEqual([{ groupId: 2, priority: null }]);
    });

    it("changes nothing for a single group", () => {
        expect(reorderPriorities(entries(10), 1, NONE)).toEqual([]);
    });

    it("writes the changes into the draft and drops a cleared override", () => {
        const draft: ItemModifiersDraft = { overrides: [{ ...blankGroupOverride(1), priority: 5 }], itemGroupIds: [] };

        const next = applyPriorityChanges(draft, [
            { groupId: 1, priority: null },
            { groupId: 2, priority: 25 },
        ]);

        expect(next.overrides.map(group => [group.groupId, group.priority])).toEqual([[2, 25]]);
    });
});

describe("movedGroupId", () => {
    it.each([
        [[1, 2, 3, 4], [1, 3, 2, 4], 3],
        [[1, 2, 3, 4], [4, 1, 2, 3], 4],
        [[1, 2, 3, 4], [2, 3, 4, 1], 1],
    ])("finds the group that moved from %j to %j", (before, after, expected) => {
        expect(movedGroupId(before, after)).toBe(expected);
    });

    it("finds nothing when the order is the same", () => {
        expect(movedGroupId([1, 2], [1, 2])).toBeNull();
    });
});

describe("sameItemDraft", () => {
    const first = { ...blankGroupOverride(1), hidden: true };
    const second = { ...blankGroupOverride(2), min: "1" };

    it("ignores the order overrides and groups were added in", () => {
        expect(sameItemDraft({ overrides: [first, second], itemGroupIds: [5, 6] }, { overrides: [second, first], itemGroupIds: [6, 5] })).toBe(true);
    });

    it("sees a changed field and a changed group list", () => {
        expect(sameItemDraft({ overrides: [first], itemGroupIds: [] }, { overrides: [{ ...first, max: "2" }], itemGroupIds: [] })).toBe(false);
        expect(sameItemDraft({ overrides: [first], itemGroupIds: [] }, { overrides: [first], itemGroupIds: [5] })).toBe(false);
    });
});
