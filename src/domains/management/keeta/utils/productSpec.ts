import { blankToNull } from "../../menu-editor/utils/menuRules";
import type { KeetaProductTO, ProductUpdateRequest } from "../types";

/** KeetaCatalogRules.MAX_SPEC_LENGTH: the server refuses a longer size name with a 422. */
export const KEETA_SPEC_MAX_LENGTH = 64;

/** The product sheet's size-name inputs, as typed. Blank means the size word. */
export interface SpecDraft {
    spec: string;
    specAr: string;
}

export interface SpecDraftErrors {
    spec: "tooLong" | null;
    specAr: "tooLong" | null;
}

export function specDraftFromProduct(product: KeetaProductTO): SpecDraft {
    return { spec: product.spec ?? "", specAr: product.specAr ?? "" };
}

function lengthError(text: string): "tooLong" | null {
    return text.trim().length > KEETA_SPEC_MAX_LENGTH ? "tooLong" : null;
}

export function specDraftErrors(draft: SpecDraft): SpecDraftErrors {
    return { spec: lengthError(draft.spec), specAr: lengthError(draft.specAr) };
}

export function isSpecChanged(draft: SpecDraft, product: KeetaProductTO): boolean {
    return blankToNull(draft.spec) !== product.spec || blankToNull(draft.specAr) !== product.specAr;
}

/**
 * The PUT is a full replace, so every member is the loaded product's stored value and only the size name
 * changes; leaving one out would clear it on the server. The caller guarantees the product has a category.
 */
export function toSpecUpdateRequest(product: KeetaProductTO & { categoryId: number }, draft: SpecDraft): ProductUpdateRequest {
    return {
        categoryId: product.categoryId,
        name: product.name,
        nameAr: product.nameAr,
        description: product.description,
        descriptionAr: product.descriptionAr,
        keetaPrice: product.keetaPrice,
        isSpecialty: product.isSpecialty,
        availableTime: product.availableTime,
        allergens: product.allergens,
        enabled: product.enabled,
        spec: blankToNull(draft.spec),
        specAr: blankToNull(draft.specAr),
    };
}
