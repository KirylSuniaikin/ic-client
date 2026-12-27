import type { AttachmentTO, ModifierGroupSummaryTO, ModifierTargetsTO } from "../modifierGroupTypes";

/** A string key of the menuAdmin namespace with its interpolation values; the caller owns the translation. */
export interface TextRef {
    key: string;
    values: Record<string, string | number>;
}

/** How many categories a summary names before it counts the rest. */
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

type SoldWithRow = Pick<AttachmentTO, "target" | "name" | "sizes">;

function attachmentName(attachment: SoldWithRow): string {
    // Sizes only narrow a category: null means every size.
    if (attachment.target === "CATEGORY" && attachment.sizes !== null) return `${attachment.name} ${attachment.sizes.join(", ")}`.trim();
    return attachment.name;
}

/** Where a group applies, short enough for one line: "Pizzas M, L + 1 item". Categories come first; the rest is counted. */
export function soldWithText(attachments: readonly SoldWithRow[], translate: (key: string, values?: TextRef["values"]) => string): string {
    const categories = attachments.filter(row => row.target === "CATEGORY");
    const items = attachments.filter(row => row.target === "ITEM");
    if (attachments.length === 0) return translate("modifierGroups.appliesTo.none");
    // With no category to name, the first item stands in for one.
    const named = categories.length > 0 ? categories.slice(0, APPLIES_TO_SHOWN) : items.slice(0, 1);
    const names = named.map(attachmentName).join(", ");
    const rest = attachments.length - named.length;
    if (rest === 0) return names;
    if (categories.length > APPLIES_TO_SHOWN) return `${names} + ${translate("modifierGroups.appliesTo.more", { n: rest })}`;
    return `${names} + ${rest === 1 ? translate("modifierGroups.appliesTo.oneItem") : translate("modifierGroups.appliesTo.items", { n: rest })}`;
}

type SearchTargets = Pick<ModifierTargetsTO, "categories" | "items">;

/** The items a category attachment reaches; none for an attachment to an item, which carries the item's own name. */
function itemsOf(attachment: AttachmentTO, { categories, items }: SearchTargets): SearchTargets["items"] {
    if (attachment.target !== "CATEGORY") return [];
    const category = categories.find(row => row.id === attachment.categoryId);
    if (category === undefined) return [];
    const { sizes } = attachment;
    // An item carries its category as text, and the server matches it without case and outer spaces.
    const nameKey = (name: string): string => name.trim().toLowerCase();
    return items.filter(item => nameKey(item.category) === nameKey(category.name) && (sizes === null || item.sizes.some(size => size !== null && sizes.includes(size))));
}

/**
 * Whether a search over the groups finds this one: by its names, by what it is attached to and, once the item list
 * is read, by an item it reaches through a category.
 */
export function groupMatches(
    group: Pick<ModifierGroupSummaryTO, "name" | "nameAr" | "attachments">,
    search: string,
    targets: SearchTargets | null
): boolean {
    const needle = search.trim().toLowerCase();
    if (needle === "") return true;
    const matches = (text: string | null): boolean => text !== null && text.toLowerCase().includes(needle);
    if (matches(group.name) || matches(group.nameAr)) return true;
    return group.attachments.some(
        row => matches(row.name) || (targets !== null && itemsOf(row, targets).some(item => matches(item.name) || matches(item.nameAr)))
    );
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
