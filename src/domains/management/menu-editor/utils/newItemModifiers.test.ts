import { describe, it, expect } from "@jest/globals";
import { CONVERTED_GROUPS, makeAttachment, makeModifierGroupSummary } from "../modifierGroupFixtures.testutil";
import { NO_NEW_ITEM_MODIFIERS, addableGroups, newItemGroupRows, setGroupAdded, setGroupHidden, toNewItemModifiersRequest } from "./newItemModifiers";

const SAUCES = makeModifierGroupSummary({ id: 60, name: "Sauces", priority: 60, attachments: [makeAttachment({ categoryId: 2, name: "Sides" })] });
const GROUPS = [...CONVERTED_GROUPS, SAUCES];

describe("new item modifiers", () => {
    it("lists the category's groups, whatever the case of its name, then the added ones", () => {
        const chosen = setGroupAdded(NO_NEW_ITEM_MODIFIERS, 60, true);

        expect(newItemGroupRows(chosen, GROUPS, " pizzas ").map(row => [row.group.id, row.source])).toEqual([
            [1, "CATEGORY"],
            [2, "CATEGORY"],
            [3, "CATEGORY"],
            [4, "CATEGORY"],
            [5, "CATEGORY"],
            [60, "ITEM"],
        ]);
    });

    it("leaves archived and switched-off groups of the category out", () => {
        const groups = [{ ...SAUCES, archived: true }, { ...SAUCES, id: 61, enabled: false }];
        expect(newItemGroupRows(NO_NEW_ITEM_MODIFIERS, groups, "Sides")).toEqual([]);
    });

    it("offers only choice groups the item does not have", () => {
        expect(addableGroups(NO_NEW_ITEM_MODIFIERS, GROUPS, "Pizzas").map(group => group.id)).toEqual([60]);
        expect(addableGroups(NO_NEW_ITEM_MODIFIERS, GROUPS, "Sides").map(group => group.id)).toEqual([3, 4]);
    });

    it("sends nothing when nothing differs from the category", () => {
        expect(toNewItemModifiersRequest(NO_NEW_ITEM_MODIFIERS, GROUPS, "Pizzas")).toBeNull();
    });

    it("drops what no longer applies once the category changes", () => {
        const chosen = setGroupHidden(setGroupAdded(NO_NEW_ITEM_MODIFIERS, 60, true), 4, true);

        expect(toNewItemModifiersRequest(chosen, GROUPS, "Pizzas")).toEqual({
            overrides: [{ groupId: 4, hidden: true, priority: null, min: null, max: null, options: [] }],
            itemGroupIds: [60],
        });
        // Sides gives Sauces itself and has no Drizzles to switch off.
        expect(toNewItemModifiersRequest(chosen, GROUPS, "Sides")).toBeNull();
    });
});
