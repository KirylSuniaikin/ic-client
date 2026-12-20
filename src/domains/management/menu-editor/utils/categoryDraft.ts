// The category sheet's form: the two names as the owner typed them, and the two rules that are fixed once the
// category exists (sizes, ingredient removal). A rename sends only the names.
import type { CategoryCreateRequest, CategoryRenameRequest, CategorySizes, CategoryTO } from "../types";
import { NAME_MAX_LENGTH, blankToNull, cleanName, nameError } from "./menuRules";
import type { NameError } from "./menuRules";

export interface CategoryDraft {
    name: string;
    nameAr: string;
    sizes: CategorySizes;
    removableShown: boolean;
}

export interface CategoryDraftErrors {
    name: NameError | null;
    nameAr: "tooLong" | null;
}

/** A new category starts as one size with no ingredient removal. */
export function emptyCategoryDraft(): CategoryDraft {
    return { name: "", nameAr: "", sizes: "ONE", removableShown: false };
}

export function draftFromCategory(category: CategoryTO): CategoryDraft {
    return {
        name: category.category,
        nameAr: category.nameAr ?? "",
        sizes: category.sizes,
        removableShown: category.removableShown,
    };
}

/** The checks the web can make itself; everything else (a reserved name, a bad character) is the server's 422. */
export function categoryErrors(draft: CategoryDraft): CategoryDraftErrors {
    return {
        name: nameError(draft.name),
        nameAr: cleanName(draft.nameAr).length > NAME_MAX_LENGTH ? "tooLong" : null,
    };
}

export function hasCategoryErrors(errors: CategoryDraftErrors): boolean {
    return errors.name !== null || errors.nameAr !== null;
}

function cleanedArabic(text: string): string | null {
    return blankToNull(cleanName(text));
}

export function toCreateRequest(draft: CategoryDraft): CategoryCreateRequest {
    return {
        name: cleanName(draft.name),
        nameAr: cleanedArabic(draft.nameAr),
        sizes: draft.sizes,
        removableShown: draft.removableShown,
    };
}

export function toRenameRequest(draft: CategoryDraft): CategoryRenameRequest {
    return { name: cleanName(draft.name), nameAr: cleanedArabic(draft.nameAr) };
}

export function isCategoryDirty(draft: CategoryDraft, baseline: CategoryDraft): boolean {
    return (
        draft.name !== baseline.name ||
        draft.nameAr !== baseline.nameAr ||
        draft.sizes !== baseline.sizes ||
        draft.removableShown !== baseline.removableShown
    );
}
