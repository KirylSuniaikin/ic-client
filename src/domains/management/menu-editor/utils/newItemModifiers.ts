// The modifier groups of an item that is not saved yet: what its category gives, less the ones switched off, plus the
// ones picked for this item alone. They travel in the item's own create request (MENU_EDITOR_CONTRACT.md).
import type { ItemModifiersRequest, ModifierGroupSummaryTO } from "../modifierGroupTypes";

export interface NewItemModifiers {
    /** Groups of the category switched off for this item. An id the current category does not give says nothing. */
    hiddenIds: number[];
    /** Groups picked for this item alone. */
    addedIds: number[];
}

export const NO_NEW_ITEM_MODIFIERS: NewItemModifiers = { hiddenIds: [], addedIds: [] };

export interface NewItemGroupRow {
    group: ModifierGroupSummaryTO;
    /** ITEM: picked for this item, so it can be taken off again; CATEGORY: only switched off. */
    source: "CATEGORY" | "ITEM";
    hidden: boolean;
}

/** Whether the category gives its items this group. The server matches a category without case and outer spaces. */
export function isFromCategory(group: ModifierGroupSummaryTO, category: string): boolean {
    const nameKey = (name: string): string => name.trim().toLowerCase();
    return group.attachments.some(row => row.target === "CATEGORY" && nameKey(row.name) === nameKey(category));
}

/** The groups the new item will have, in the order customers see them. `groups` is in that order. */
export function newItemGroupRows(chosen: NewItemModifiers, groups: readonly ModifierGroupSummaryTO[], category: string): NewItemGroupRow[] {
    return groups.flatMap((group): NewItemGroupRow[] => {
        if (group.archived) return [];
        if (group.enabled && isFromCategory(group, category)) return [{ group, source: "CATEGORY", hidden: chosen.hiddenIds.includes(group.id) }];
        return chosen.addedIds.includes(group.id) ? [{ group, source: "ITEM", hidden: false }] : [];
    });
}

/** The groups the picker offers: those a customer chooses from that the item does not have yet. */
export function addableGroups(chosen: NewItemModifiers, groups: readonly ModifierGroupSummaryTO[], category: string): ModifierGroupSummaryTO[] {
    const present = new Set(newItemGroupRows(chosen, groups, category).map(row => row.group.id));
    return groups.filter(group => group.kind === "CHOICE" && group.enabled && !group.archived && !present.has(group.id));
}

export function setGroupHidden(chosen: NewItemModifiers, groupId: number, hidden: boolean): NewItemModifiers {
    const others = chosen.hiddenIds.filter(id => id !== groupId);
    return { ...chosen, hiddenIds: hidden ? [...others, groupId] : others };
}

export function setGroupAdded(chosen: NewItemModifiers, groupId: number, added: boolean): NewItemModifiers {
    const others = chosen.addedIds.filter(id => id !== groupId);
    return { ...chosen, addedIds: added ? [...others, groupId] : others };
}

function sameIds(first: readonly number[], second: readonly number[]): boolean {
    return first.length === second.length && first.every(id => second.includes(id));
}

export function sameNewItemModifiers(first: NewItemModifiers, second: NewItemModifiers): boolean {
    return sameIds(first.hiddenIds, second.hiddenIds) && sameIds(first.addedIds, second.addedIds);
}

/** What the create request carries; null when the item just takes what its category gives. */
export function toNewItemModifiersRequest(chosen: NewItemModifiers, groups: readonly ModifierGroupSummaryTO[], category: string): ItemModifiersRequest | null {
    const rows = newItemGroupRows(chosen, groups, category);
    const overrides = rows.filter(row => row.hidden).map(row => ({ groupId: row.group.id, hidden: true, priority: null, min: null, max: null, options: [] }));
    const itemGroupIds = rows.filter(row => row.source === "ITEM").map(row => row.group.id);
    return overrides.length === 0 && itemGroupIds.length === 0 ? null : { overrides, itemGroupIds };
}
