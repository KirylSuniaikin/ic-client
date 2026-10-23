import type { GroupRequest, KeetaGroupSummaryTO } from "../types";
import { blankToNull } from "./productDraft";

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

/** The full-replace body of a save; both counts must already be valid. */
export function toGroupRequest(draft: GroupDraft): GroupRequest {
    const max = draft.max.trim();
    return {
        name: blankToNull(draft.name),
        nameAr: blankToNull(draft.nameAr),
        minNumber: Number(draft.min.trim()),
        maxNumber: max === "" ? null : Number(max),
        repeatable: draft.repeatable ? 1 : 0,
    };
}

/** Which `catalog.groups.*` wording describes a group's size rule, and the numbers it interpolates. */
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
