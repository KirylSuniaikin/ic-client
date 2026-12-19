import type { AttachmentTO, ModifierGroupSummaryTO } from "../modifierGroupTypes";

/** A string key of the menuAdmin namespace with its interpolation values; the caller owns the translation. */
export interface TextRef {
    key: string;
    values: Record<string, string | number>;
}

/** How many attachments the row names before it counts the rest. */
export const APPLIES_TO_SHOWN = 2;

/** The rule of a group in words: whether a choice is needed and how many may be made. */
export function describeRule({ min, max }: Pick<ModifierGroupSummaryTO, "min" | "max">): TextRef {
    if (min <= 0) {
        return max === null
            ? { key: "modifierGroups.rule.optional", values: {} }
            : { key: "modifierGroups.rule.optionalUpTo", values: { max } };
    }
    if (max === null) return { key: "modifierGroups.rule.requiredAtLeast", values: { min } };
    if (max <= min) return { key: "modifierGroups.rule.requiredChoose", values: { min } };
    return { key: "modifierGroups.rule.requiredRange", values: { min, max } };
}

/** The second sentence of the rule; null when each option may be taken once only. */
export function describePerOption(maxPerOption: number): TextRef | null {
    return maxPerOption > 1 ? { key: "modifierGroups.rule.perOption", values: { n: maxPerOption } } : null;
}

function attachmentName(attachment: AttachmentTO): string {
    // Sizes only narrow a category: null means every size.
    if (attachment.target === "CATEGORY" && attachment.sizes !== null) return `${attachment.name} (${attachment.sizes.join(", ")})`;
    return attachment.name;
}

/** Where a group applies: the first attachments by name, then a count of the rest. */
export function describeAppliesTo(attachments: readonly AttachmentTO[]): TextRef {
    if (attachments.length === 0) return { key: "modifierGroups.appliesTo.none", values: {} };
    const names = attachments.slice(0, APPLIES_TO_SHOWN).map(attachmentName).join(", ");
    const rest = attachments.length - APPLIES_TO_SHOWN;
    if (rest <= 0) return { key: "modifierGroups.appliesTo.list", values: { names } };
    return { key: "modifierGroups.appliesTo.more", values: { names, n: rest } };
}

export interface ModifierGroupChips {
    keetaOnly: boolean;
    off: boolean;
    archived: boolean;
}

export function modifierGroupChips(group: Pick<ModifierGroupSummaryTO, "soldOnOurs" | "soldOnKeeta" | "enabled" | "archived">): ModifierGroupChips {
    return {
        keetaOnly: group.soldOnKeeta && !group.soldOnOurs,
        off: !group.enabled,
        archived: group.archived,
    };
}
