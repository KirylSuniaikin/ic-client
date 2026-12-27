// The item modifiers sheet's form: what one item changes on the groups it inherits, as the owner typed it.
// Mapping and rules follow MENU_EDITOR_CONTRACT.md, "Modifier groups, steps 1 and 2" ("Overrides", "Shape").
import type {
    ItemModifiersRequest,
    ItemModifiersTO,
    ItemOptionOverrideTO,
    ItemOverrideTO,
    ModifierPricing,
    PriceTO,
    ResolvedGroupTO,
} from "../modifierGroupTypes";
import type { ItemSize } from "../types";
import { OPTION_KEETA_DECIMALS, OUR_PRICE_DECIMALS, PIZZA_SIZES, moneyError, parseMoney } from "./menuRules";
import { OptionDraftInvalidError } from "./modifierOptionDraft";
import type { OptionPriceDraft, OptionPriceErrors } from "./modifierOptionDraft";

/** null = inherit. */
export interface OptionOverrideDraft {
    optionId: number;
    hidden: boolean;
    isDefault: boolean | null;
    prices: OptionPriceDraft[] | null;
}

/** "" = inherit for min and max. */
export interface GroupOverrideDraft {
    groupId: number;
    hidden: boolean;
    priority: number | null;
    min: string;
    max: string;
    options: OptionOverrideDraft[];
}

export interface ItemModifiersDraft {
    overrides: GroupOverrideDraft[];
    itemGroupIds: number[];
}

function priceDraft(price: PriceTO): OptionPriceDraft {
    return {
        size: price.size,
        price: String(price.price),
        keetaPrice: price.keetaPrice === null ? "" : String(price.keetaPrice),
        // A price override has no "once stored" rule of its own: the Keeta price stays optional.
        storedKeetaPrice: null,
        offered: price.offered,
    };
}

function figureText(value: number | null): string {
    return value === null ? "" : String(value);
}

export function draftFromItemModifiers(to: ItemModifiersTO): ItemModifiersDraft {
    return {
        overrides: to.overrides.map(override => ({
            groupId: override.groupId,
            hidden: override.hidden,
            priority: override.priority,
            min: figureText(override.min),
            max: figureText(override.max),
            options: override.options.map(option => ({
                optionId: option.optionId,
                hidden: option.hidden,
                isDefault: option.isDefault,
                prices: option.prices === null ? null : option.prices.map(priceDraft),
            })),
        })),
        itemGroupIds: [...to.itemGroupIds],
    };
}

/** True when both drafts ask for the same. The order overrides and groups were added in says nothing, so it does not count. */
export function sameItemDraft(a: ItemModifiersDraft, b: ItemModifiersDraft): boolean {
    const comparable = (draft: ItemModifiersDraft): string =>
        JSON.stringify({
            overrides: [...draft.overrides]
                .sort((x, y) => x.groupId - y.groupId)
                .map(override => ({ ...override, options: [...override.options].sort((x, y) => x.optionId - y.optionId) })),
            itemGroupIds: [...draft.itemGroupIds].sort((x, y) => x - y),
        });
    return comparable(a) === comparable(b);
}

export function blankOptionOverride(optionId: number): OptionOverrideDraft {
    return { optionId, hidden: false, isDefault: null, prices: null };
}

export function blankGroupOverride(groupId: number): GroupOverrideDraft {
    return { groupId, hidden: false, priority: null, min: "", max: "", options: [] };
}

function isOptionOverridden(option: OptionOverrideDraft): boolean {
    return option.hidden || option.isDefault !== null || option.prices !== null;
}

/** True when the group departs from the general rule in any field. */
export function isOverridden(group: GroupOverrideDraft): boolean {
    return group.hidden || group.priority !== null || group.min.trim() !== "" || group.max.trim() !== "" || group.options.some(isOptionOverridden);
}

export function findOptionOverride(group: GroupOverrideDraft | null, optionId: number): OptionOverrideDraft | null {
    return group?.options.find(option => option.optionId === optionId) ?? null;
}

export function findGroupOverride(draft: ItemModifiersDraft, groupId: number): GroupOverrideDraft | null {
    return draft.overrides.find(override => override.groupId === groupId) ?? null;
}

/**
 * Applies `change` to the group's override (a blank one when it has none). A result that inherits everything is dropped,
 * so switching a group off and on again leaves nothing behind.
 */
export function updateGroupOverride(draft: ItemModifiersDraft, groupId: number, change: (group: GroupOverrideDraft) => GroupOverrideDraft): ItemModifiersDraft {
    const next = change(findGroupOverride(draft, groupId) ?? blankGroupOverride(groupId));
    const others = draft.overrides.filter(override => override.groupId !== groupId);
    if (!isOverridden(next)) return { ...draft, overrides: others };
    const present = draft.overrides.some(override => override.groupId === groupId);
    return { ...draft, overrides: present ? draft.overrides.map(override => (override.groupId === groupId ? next : override)) : [...others, next] };
}

/** Applies `change` to one option of a group's override; an option that inherits everything is dropped from it. */
export function updateOptionOverride(
    draft: ItemModifiersDraft,
    groupId: number,
    optionId: number,
    change: (option: OptionOverrideDraft) => OptionOverrideDraft
): ItemModifiersDraft {
    return updateGroupOverride(draft, groupId, group => {
        const current = group.options.find(option => option.optionId === optionId) ?? blankOptionOverride(optionId);
        const next = change(current);
        const others = group.options.filter(option => option.optionId !== optionId);
        if (!isOptionOverridden(next)) return { ...group, options: others };
        const present = group.options.some(option => option.optionId === optionId);
        return { ...group, options: present ? group.options.map(option => (option.optionId === optionId ? next : option)) : [...others, next] };
    });
}

export function resetGroup(draft: ItemModifiersDraft, groupId: number): ItemModifiersDraft {
    return { ...draft, overrides: draft.overrides.filter(override => override.groupId !== groupId) };
}

/** "Reset to the general rule": every override goes, the item-only groups stay. */
export function resetAll(draft: ItemModifiersDraft): ItemModifiersDraft {
    return { ...draft, overrides: [] };
}

export function addItemGroup(draft: ItemModifiersDraft, groupId: number): ItemModifiersDraft {
    return draft.itemGroupIds.includes(groupId) ? draft : { ...draft, itemGroupIds: [...draft.itemGroupIds, groupId] };
}

/**
 * Takes the group off the item's direct attachments. `stillAttached` is true when the item's category also attaches it:
 * the group stays on the item, so its override stays. Otherwise the item no longer has the group and an override naming
 * it would be refused, so it goes too.
 */
export function removeItemGroup(draft: ItemModifiersDraft, groupId: number, stillAttached: boolean): ItemModifiersDraft {
    const itemGroupIds = draft.itemGroupIds.filter(id => id !== groupId);
    return stillAttached ? { ...draft, itemGroupIds } : { overrides: draft.overrides.filter(override => override.groupId !== groupId), itemGroupIds };
}

/**
 * The prices an option override starts from: what the item pays now, per size. A size the option is not at is not
 * offered. `ONE_PRICE` is one entry with no size.
 */
export function seedOptionPrices(to: ItemModifiersTO, groupId: number, optionId: number, pricing: ModifierPricing): OptionPriceDraft[] {
    const resolvedAt = (size: ItemSize): { price: number; keetaPrice: number | null } | null => {
        const group = to.sizes.find(entry => entry.size === size)?.groups.find(candidate => candidate.groupId === groupId);
        const option = group?.options.find(candidate => candidate.optionId === optionId);
        return option === undefined ? null : { price: option.price, keetaPrice: option.keetaPrice };
    };
    if (pricing === "ONE_PRICE") {
        const found = to.sizes.map(entry => resolvedAt(entry.size)).find(value => value !== null) ?? null;
        return [priceDraft({ size: null, price: found?.price ?? 0, keetaPrice: found?.keetaPrice ?? null, offered: true })];
    }
    return PIZZA_SIZES.map(size => {
        const found = resolvedAt(size);
        return found === null
            ? { size, price: "", keetaPrice: "", storedKeetaPrice: null, offered: false }
            : priceDraft({ size, price: found.price, keetaPrice: found.keetaPrice, offered: true });
    });
}

export interface ItemOptionErrors {
    /** In the order of the option's price drafts. */
    prices: OptionPriceErrors[];
    sizeNeeded: boolean;
    /** An entry has no price (it waits for the first Save). */
    priceNeeded: boolean;
}

export interface ItemGroupErrors {
    /** Typed, but not a whole number of 0 or more. */
    min: boolean;
    /** Typed, but not a whole number of 1 or more. */
    max: boolean;
    /** The effective most (typed, else inherited) is below the effective least. */
    maxBelowMin: boolean;
    /** By option id, only options with a price override. */
    options: Record<number, ItemOptionErrors>;
}

function wholeNumber(text: string): number | null {
    const trimmed = text.trim();
    return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

function optionErrors(prices: readonly OptionPriceDraft[]): ItemOptionErrors {
    const rows: OptionPriceErrors[] = prices.map(row => ({
        // A size that is not offered carries no figure, so its blank price is not a mistake.
        price: moneyError(row.price, OUR_PRICE_DECIMALS, row.offered),
        keetaPrice: moneyError(row.keetaPrice, OPTION_KEETA_DECIMALS, false),
    }));
    return {
        prices: rows,
        sizeNeeded: !prices.some(row => row.offered),
        priceNeeded: rows.some(row => row.price === "required"),
    };
}

/** `resolved` supplies the inherited min and max the typed values are measured against. */
export function itemGroupErrors(group: GroupOverrideDraft, resolved: Pick<ResolvedGroupTO, "min" | "max"> | null): ItemGroupErrors {
    const typedMin = wholeNumber(group.min);
    const typedMax = wholeNumber(group.max);
    const minBad = group.min.trim() !== "" && typedMin === null;
    const maxBad = group.max.trim() !== "" && (typedMax === null || typedMax < 1);
    const minEffective = typedMin ?? resolved?.min ?? 0;
    const maxEffective = typedMax ?? resolved?.max ?? null;
    const options: Record<number, ItemOptionErrors> = {};
    for (const option of group.options) {
        if (option.prices !== null) options[option.optionId] = optionErrors(option.prices);
    }
    return {
        min: minBad,
        max: maxBad,
        maxBelowMin: !minBad && !maxBad && maxEffective !== null && maxEffective < minEffective,
        options,
    };
}

export function hasItemGroupErrors(errors: ItemGroupErrors): boolean {
    return (
        errors.min ||
        errors.max ||
        errors.maxBelowMin ||
        Object.values(errors.options).some(option => option.sizeNeeded || option.priceNeeded || option.prices.some(row => row.price !== null || row.keetaPrice !== null))
    );
}

/** True when any override of the draft is invalid. `resolvedById` holds each group's inherited min and max. */
export function itemDraftHasErrors(draft: ItemModifiersDraft, resolvedById: ReadonlyMap<number, Pick<ResolvedGroupTO, "min" | "max">>): boolean {
    return draft.overrides.some(group => hasItemGroupErrors(itemGroupErrors(group, resolvedById.get(group.groupId) ?? null)));
}

function requiredFigure(text: string, field: string): number {
    const value = parseMoney(text);
    if (value === null) throw new OptionDraftInvalidError(field);
    return value;
}

function optionRequest(option: OptionOverrideDraft): ItemOptionOverrideTO {
    return {
        optionId: option.optionId,
        hidden: option.hidden,
        isDefault: option.isDefault,
        prices:
            option.prices === null
                ? null
                : option.prices.map(row => ({
                      size: row.size,
                      // A size that is not offered keeps whatever it was given, or 0.
                      price: row.price.trim() === "" ? 0 : requiredFigure(row.price, "price"),
                      keetaPrice: parseMoney(row.keetaPrice),
                      offered: row.offered,
                  })),
    };
}

function groupRequest(group: GroupOverrideDraft): ItemOverrideTO {
    const min = wholeNumber(group.min);
    const max = wholeNumber(group.max);
    return {
        groupId: group.groupId,
        hidden: group.hidden,
        priority: group.priority,
        min,
        max,
        options: group.options.filter(isOptionOverridden).map(optionRequest),
    };
}

/** Precondition: `itemDraftHasErrors` is false. A group that inherits everything is not sent (the server drops it too). */
export function toItemModifiersRequest(draft: ItemModifiersDraft): ItemModifiersRequest {
    return { overrides: draft.overrides.filter(isOverridden).map(groupRequest), itemGroupIds: [...draft.itemGroupIds] };
}

export interface PriorityEntry {
    groupId: number;
    /** The priority the group has now, after any override. */
    priority: number;
}

/** `priority: null` clears the override: the number the group ends on is the one it inherits. */
export interface PriorityChange {
    groupId: number;
    priority: number | null;
}

const PRIORITY_STEP = 10;

function changeFor(groupId: number, priority: number, inherited: ReadonlyMap<number, number>): PriorityChange {
    return { groupId, priority: inherited.get(groupId) === priority ? null : priority };
}

/**
 * One group moved: `order` is every group in the NEW order with the priority each has now. The moved group is placed
 * strictly between its neighbours (midpoint, or last + 10 at the end, or half of the first at the start when that is
 * at least 1). With no strict gap every group is renumbered 10, 20, 30, … so the order holds. Never below 1.
 * `inherited` is the priority each group has with no override of this item.
 */
export function reorderPriorities(order: readonly PriorityEntry[], movedId: number, inherited: ReadonlyMap<number, number>): PriorityChange[] {
    const index = order.findIndex(entry => entry.groupId === movedId);
    if (index === -1 || order.length < 2) return [];
    const previous = index > 0 ? order[index - 1].priority : null;
    const next = index < order.length - 1 ? order[index + 1].priority : null;

    let placed: number | null = null;
    if (previous === null && next !== null) {
        if (next >= 2) placed = Math.floor(next / 2);
    } else if (previous !== null && next === null) {
        placed = previous + PRIORITY_STEP;
    } else if (previous !== null && next !== null) {
        const middle = Math.floor((previous + next) / 2);
        if (middle > previous && middle < next) placed = middle;
    }
    if (placed !== null && placed >= 1) return [changeFor(movedId, placed, inherited)];
    return order.map((entry, position) => changeFor(entry.groupId, (position + 1) * PRIORITY_STEP, inherited));
}

/**
 * The one group a drag moved, from the order before and after: the one that, taken out and put back at its new
 * place, rebuilds `after`. null when the two orders are not one move apart.
 */
export function movedGroupId(before: readonly number[], after: readonly number[]): number | null {
    const first = after.findIndex((id, index) => id !== before[index]);
    if (first === -1) return null;
    for (const candidate of [after[first], before[first]]) {
        const rest = before.filter(id => id !== candidate);
        const at = after.indexOf(candidate);
        const rebuilt = [...rest.slice(0, at), candidate, ...rest.slice(at)];
        if (rebuilt.length === after.length && rebuilt.every((id, index) => id === after[index])) return candidate;
    }
    return null;
}

/** Writes the changes into the draft; a group left with nothing to override disappears from it. */
export function applyPriorityChanges(draft: ItemModifiersDraft, changes: readonly PriorityChange[]): ItemModifiersDraft {
    return changes.reduce((current, change) => updateGroupOverride(current, change.groupId, group => ({ ...group, priority: change.priority })), draft);
}
