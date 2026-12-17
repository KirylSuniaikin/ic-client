import { NAME_MAX_LENGTH, OPTION_KEETA_DECIMALS, blankToNull, cleanName, moneyError, nameError, parseMoney } from "../../menu-editor/utils/menuRules";
import type { MoneyError, NameError } from "../../menu-editor/utils/menuRules";
import type {
    KeetaCategoryTO,
    KeetaGroupSummaryTO,
    KeetaOptionTO,
    KeetaProductSummaryTO,
    KeetaRelatedKind,
    OptionCreateRequest,
    OptionUpdateRequest,
    RelatedProductRequest,
} from "../types";

/** Everything the option sheet edits, as the inputs hold it (the price stays text until it is saved). */
export interface OptionDraft {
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

export interface OptionDraftErrors {
    name: NameError | null;
    nameAr: "tooLong" | null;
    price: MoneyError | null;
}

export function emptyOptionDraft(): OptionDraft {
    return { name: "", nameAr: "", price: "", relatedProductId: null, relatedKind: DEFAULT_RELATED_KIND, nestedGroupIds: [] };
}

export function draftFromOption(option: KeetaOptionTO): OptionDraft {
    return {
        name: option.name ?? "",
        nameAr: option.nameAr ?? "",
        price: option.keetaPrice === null ? "" : String(option.keetaPrice),
        relatedProductId: option.relatedProductId,
        relatedKind: option.relatedKind ?? DEFAULT_RELATED_KIND,
        nestedGroupIds: option.nestedGroups.map(group => group.groupId),
    };
}

function optionalNameError(text: string): "tooLong" | null {
    return cleanName(text).length > NAME_MAX_LENGTH ? "tooLong" : null;
}

/** Empty price is allowed (no Keeta price yet, which Check reports); anything else must be a plain amount. */
export function optionDraftErrors(draft: OptionDraft, nameRequired: boolean): OptionDraftErrors {
    return {
        name: nameRequired ? nameError(draft.name) : optionalNameError(draft.name),
        nameAr: optionalNameError(draft.nameAr),
        price: moneyError(draft.price, OPTION_KEETA_DECIMALS, false),
    };
}

export function hasOptionErrors(errors: OptionDraftErrors): boolean {
    return errors.name !== null || errors.nameAr !== null || errors.price !== null;
}

/** A new option is always made from nothing (S1): there is no source picker. */
export function toOptionCreateRequest(draft: OptionDraft): OptionCreateRequest {
    return {
        name: blankToNull(cleanName(draft.name)),
        nameAr: blankToNull(cleanName(draft.nameAr)),
        keetaPrice: parseMoney(draft.price),
        source: null,
    };
}

/** The PUT is a full replace, so a price the follower owns is sent back exactly as stored. */
export function toOptionUpdateRequest(draft: OptionDraft, option: KeetaOptionTO, priceLocked: boolean): OptionUpdateRequest {
    return {
        name: blankToNull(cleanName(draft.name)),
        nameAr: blankToNull(cleanName(draft.nameAr)),
        keetaPrice: priceLocked ? option.keetaPrice : parseMoney(draft.price),
    };
}

/** Whether the update would write anything, so an unchanged Save sends nothing. */
export function optionBasicsChanged(draft: OptionDraft, option: KeetaOptionTO, priceLocked: boolean): boolean {
    const request = toOptionUpdateRequest(draft, option, priceLocked);
    return request.name !== option.name || request.nameAr !== option.nameAr || request.keetaPrice !== option.keetaPrice;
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

/** A product as the related-product select names it: its name, then its category when that is known. */
export function productChoiceLabel(product: KeetaProductSummaryTO, categories: readonly KeetaCategoryTO[]): string {
    const name = product.displayName ?? product.code;
    const category = categories.find(candidate => candidate.id === product.categoryId)?.displayName;
    return category ? `${name} · ${category}` : name;
}

/** An option made from nothing has no wording to inherit, so it must be named; a new option is made from nothing. */
export function isOptionNameRequired(option: KeetaOptionTO | null): boolean {
    return option === null || (option.sourceKind === null && option.flag === null);
}

/** The follower rewrites these prices from the menu editor at every follow (K5), so an edit here would not last. */
export function isOptionPriceLocked(option: KeetaOptionTO, group: KeetaGroupSummaryTO): boolean {
    return option.sourceKind === "EXTRA" || option.sourceKind === "TOPPING" || group.role === "BETTER_TOGETHER";
}

/** The follower rewrites the order of the ingredient-removal options (K5). */
export function isOptionOrderLocked(group: Pick<KeetaGroupSummaryTO, "role">): boolean {
    return group.role === "REMOVE";
}
