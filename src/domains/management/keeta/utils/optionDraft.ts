import { NAME_MAX_LENGTH, OPTION_KEETA_DECIMALS, blankToNull, cleanName, moneyError, nameError, parseMoney } from "../../menu-editor/utils/menuRules";
import type { MoneyError, NameError } from "../../menu-editor/utils/menuRules";
import type { KeetaGroupSummaryTO, KeetaOptionTO, OptionCreateRequest, OptionUpdateRequest } from "../types";

/** Everything the option sheet edits, as the inputs hold it (the price stays text until it is saved). */
export interface OptionDraft {
    name: string;
    nameAr: string;
    price: string;
}

export interface OptionDraftErrors {
    name: NameError | null;
    nameAr: "tooLong" | null;
    price: MoneyError | null;
}

export function emptyOptionDraft(): OptionDraft {
    return { name: "", nameAr: "", price: "" };
}

export function draftFromOption(option: KeetaOptionTO): OptionDraft {
    return {
        name: option.name ?? "",
        nameAr: option.nameAr ?? "",
        price: option.keetaPrice === null ? "" : String(option.keetaPrice),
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
