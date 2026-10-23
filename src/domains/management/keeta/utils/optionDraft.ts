import type {
    KeetaCategoryTO,
    KeetaChosenSourceKind,
    KeetaOptionTO,
    KeetaProductSummaryTO,
    KeetaRelatedKind,
    KeetaSourcesTO,
    OptionCreateRequest,
    OptionUpdateRequest,
    RelatedProductRequest,
} from "../types";
import { blankToNull, parsePrice } from "./productDraft";

/** Everything the option sheet edits, as the inputs hold it (the price stays text until it is saved). */
export interface OptionDraft {
    /** What a new option is made from; null makes a free option. Ignored when editing: the source is fixed. */
    sourceKind: KeetaChosenSourceKind | null;
    sourceId: number | null;
    name: string;
    nameAr: string;
    price: string;
    relatedProductId: number | null;
    /** Kept while no product is chosen, so picking one again starts from the last choice. */
    relatedKind: KeetaRelatedKind;
    nestedGroupIds: number[];
}

/** A combo's "choose your pizza" option is bound to a size (SKU), which is why it is the default. */
export const DEFAULT_RELATED_KIND: KeetaRelatedKind = "SKU";

// Option prices carry at most two decimals. The server re-checks against its configured precision.
const OPTION_PRICE_PATTERN = /^\d+(\.\d{1,2})?$/;

export function emptyOptionDraft(): OptionDraft {
    return {
        sourceKind: null,
        sourceId: null,
        name: "",
        nameAr: "",
        price: "",
        relatedProductId: null,
        relatedKind: DEFAULT_RELATED_KIND,
        nestedGroupIds: [],
    };
}

export function draftFromOption(option: KeetaOptionTO): OptionDraft {
    return {
        sourceKind: null,
        sourceId: null,
        name: option.name ?? "",
        nameAr: option.nameAr ?? "",
        price: option.keetaPrice === null ? "" : String(option.keetaPrice),
        relatedProductId: option.relatedProductId,
        relatedKind: option.relatedKind ?? DEFAULT_RELATED_KIND,
        nestedGroupIds: option.nestedGroups.map(group => group.groupId),
    };
}

/** Empty means "no Keeta price yet", which is allowed; anything else must be a plain amount. */
export function isValidOptionPrice(text: string): boolean {
    const stripped = text.trim();
    return stripped === "" || OPTION_PRICE_PATTERN.test(stripped);
}

/** @param draft a draft whose price passed {@link isValidOptionPrice} */
export function toOptionCreateRequest(draft: OptionDraft): OptionCreateRequest {
    const { sourceKind, sourceId } = draft;
    return {
        name: blankToNull(draft.name),
        nameAr: blankToNull(draft.nameAr),
        keetaPrice: parsePrice(draft.price),
        source: sourceKind !== null && sourceId !== null ? { kind: sourceKind, id: sourceId } : null,
    };
}

/** @param draft a draft whose price passed {@link isValidOptionPrice} */
export function toOptionUpdateRequest(draft: OptionDraft): OptionUpdateRequest {
    return { name: blankToNull(draft.name), nameAr: blankToNull(draft.nameAr), keetaPrice: parsePrice(draft.price) };
}

/** No product means no kind: the server refuses a kind without a product and a product without a kind. */
export function toRelatedProductRequest(draft: Pick<OptionDraft, "relatedProductId" | "relatedKind">): RelatedProductRequest {
    return draft.relatedProductId === null
        ? { productId: null, kind: null }
        : { productId: draft.relatedProductId, kind: draft.relatedKind };
}

export function sameRelation(first: RelatedProductRequest, second: RelatedProductRequest): boolean {
    return first.productId === second.productId && first.kind === second.kind;
}

/** The relation an option holds now, in the shape a request carries. */
export function relationOf(option: Pick<KeetaOptionTO, "relatedProductId" | "relatedKind">): RelatedProductRequest {
    return option.relatedProductId === null
        ? { productId: null, kind: null }
        : { productId: option.relatedProductId, kind: option.relatedKind };
}

export interface SourceChoice {
    id: number;
    label: string;
}

function withDetails(name: string, size: string | null, category: string | null): string {
    const sized = size ? `${name} ${size}` : name;
    return category ? `${sized} · ${category}` : sized;
}

/**
 * The rows of one kind an option can be made from. Rows the group already offers are left out: the same
 * source cannot be added to a group twice. A source whose option was deleted is not known here, so the
 * server's refusal for it is shown instead.
 */
export function sourceChoices(sources: KeetaSourcesTO | null, kind: KeetaChosenSourceKind, offered: readonly KeetaOptionTO[]): SourceChoice[] {
    if (sources === null) return [];
    const taken = new Set(offered.filter(option => option.sourceKind === kind).map(option => option.sourceId));
    const free = <T extends { id: number }>(rows: readonly T[]): T[] => rows.filter(row => !taken.has(row.id));
    switch (kind) {
        case "EXTRA":
            return free(sources.extras).map(row => ({ id: row.id, label: withDetails(row.name, row.size, null) }));
        case "TOPPING":
            return free(sources.toppings).map(row => ({ id: row.id, label: row.name }));
        case "COMPONENT":
            return free(sources.components).map(row => ({ id: row.id, label: row.label ?? row.name }));
        case "MENU_ITEM":
            return free(sources.menuItems).map(row => ({ id: row.id, label: withDetails(row.name, row.size, row.category) }));
    }
}

/** A product as the related-product select names it: its name, then its category when that is known. */
export function productChoiceLabel(product: KeetaProductSummaryTO, categories: readonly KeetaCategoryTO[]): string {
    const name = product.displayName ?? product.code;
    const category = categories.find(candidate => candidate.id === product.categoryId)?.displayName;
    return category ? `${name} · ${category}` : name;
}

/** Whether the names or the price differ from what the option holds, so a save has something to write. */
export function basicsChanged(draft: OptionDraft, option: Pick<KeetaOptionTO, "name" | "nameAr" | "keetaPrice">): boolean {
    return (
        blankToNull(draft.name) !== option.name ||
        blankToNull(draft.nameAr) !== option.nameAr ||
        parsePrice(draft.price) !== option.keetaPrice
    );
}
