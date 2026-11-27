import { NAME_MAX_LENGTH, blankToNull, cleanName, nameError } from "../../menu-editor/utils/menuRules";
import type { NameError } from "../../menu-editor/utils/menuRules";
import type { GroupRequest, KeetaGroupSummaryTO } from "../types";

/** Everything the group sheet edits, as the inputs hold it (the two counts stay text until saved). */
export interface GroupDraft {
    name: string;
    nameAr: string;
    /** The fewest options a customer must pick. */
    min: string;
    /** The most a customer can pick; empty means as many as there are options. */
    max: string;
    repeatable: boolean;
}

export interface GroupDraftErrors {
    name: NameError | null;
    nameAr: "tooLong" | null;
    min: "invalid" | null;
    max: "invalid" | null;
}

// The server reads both counts as 32-bit integers, so a longer number would be refused as unreadable.
const MAX_COUNT = 2147483647;
const COUNT_PATTERN = /^\d+$/;

export function emptyGroupDraft(): GroupDraft {
    return { name: "", nameAr: "", min: "0", max: "", repeatable: false };
}

export function draftFromGroup(group: KeetaGroupSummaryTO): GroupDraft {
    return {
        name: group.name ?? "",
        nameAr: group.nameAr ?? "",
        min: String(group.minNumber),
        max: group.maxNumber === null ? "" : String(group.maxNumber),
        repeatable: group.repeatable === 1,
    };
}

function isCount(text: string): boolean {
    return COUNT_PATTERN.test(text) && Number(text) <= MAX_COUNT;
}

/** A whole number, zero or more. */
export function isValidMin(text: string): boolean {
    return isCount(text.trim());
}

/** Empty (no cap), or a whole number of one or more. Whether it fits the minimum is the server's to say. */
export function isValidMax(text: string): boolean {
    const stripped = text.trim();
    return stripped === "" || (isCount(stripped) && Number(stripped) >= 1);
}

/** A name that is not required may be left empty, but it must still fit the column. */
function optionalNameError(text: string): "tooLong" | null {
    return cleanName(text).length > NAME_MAX_LENGTH ? "tooLong" : null;
}

/** @param nameRequired a custom group (or a new one) has no standard wording to fall back on, so it must be named */
export function groupDraftErrors(draft: GroupDraft, nameRequired: boolean): GroupDraftErrors {
    return {
        name: nameRequired ? nameError(draft.name) : optionalNameError(draft.name),
        nameAr: optionalNameError(draft.nameAr),
        min: isValidMin(draft.min) ? null : "invalid",
        max: isValidMax(draft.max) ? null : "invalid",
    };
}

export function hasGroupErrors(errors: GroupDraftErrors): boolean {
    return errors.name !== null || errors.nameAr !== null || errors.min !== null || errors.max !== null;
}

/** The full-replace body of a save; both counts must already be valid. */
export function toGroupRequest(draft: GroupDraft): GroupRequest {
    const max = draft.max.trim();
    return {
        name: blankToNull(cleanName(draft.name)),
        nameAr: blankToNull(cleanName(draft.nameAr)),
        minNumber: Number(draft.min.trim()),
        maxNumber: max === "" ? null : Number(max),
        repeatable: draft.repeatable ? 1 : 0,
    };
}

/** A group the owner made here. Only these can be deleted (K3); the rest are built from the menu. */
export function isCustomGroup(group: Pick<KeetaGroupSummaryTO, "role">): boolean {
    return group.role === "CUSTOM";
}

/** Keeta has no "required" flag: a minimum of one or more is what makes the customer choose. */
export function isRequiredGroup(group: Pick<KeetaGroupSummaryTO, "minNumber">): boolean {
    return group.minNumber >= 1;
}

/** Which `modifiers.groups.*` wording describes a group's size rule, and the numbers it interpolates. */
export type GroupLimitsKey = "limitsAny" | "limitsAtLeast" | "limitsUpTo" | "limitsExactly" | "limitsRange";

export interface GroupLimits {
    key: GroupLimitsKey;
    values: { min: number; max: number };
}

export function groupLimits(group: Pick<KeetaGroupSummaryTO, "minNumber" | "maxNumber">): GroupLimits {
    const { minNumber: min, maxNumber } = group;
    const values = { min, max: maxNumber ?? 0 };
    if (maxNumber === null) return { key: min === 0 ? "limitsAny" : "limitsAtLeast", values };
    if (min === maxNumber) return { key: "limitsExactly", values };
    return { key: min === 0 ? "limitsUpTo" : "limitsRange", values };
}

function groupLabel(group: KeetaGroupSummaryTO): string {
    return group.displayName ?? group.code;
}

/**
 * The list's order. The server answers in no defined order, so the owner's own groups come first, oldest first,
 * then the ones built from the menu by name.
 */
export function sortGroups(groups: readonly KeetaGroupSummaryTO[]): KeetaGroupSummaryTO[] {
    return [...groups].sort((first, second) => {
        const firstCustom = isCustomGroup(first);
        if (firstCustom !== isCustomGroup(second)) return firstCustom ? -1 : 1;
        if (firstCustom) return first.id - second.id;
        return groupLabel(first).localeCompare(groupLabel(second), "en") || first.id - second.id;
    });
}
