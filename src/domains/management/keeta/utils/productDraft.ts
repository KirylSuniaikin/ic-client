import type { KeetaAllergen, KeetaAvailableTimeTO, KeetaProductTO, ProductUpdateRequest } from "../types";

/** The featured flag as the form shows it: follow the web menu, or force it on or off. */
export type SpecialtyChoice = "inherit" | "yes" | "no";

/** Everything the product sheet edits, as the inputs hold it (text stays text until it is saved). */
export interface ProductDraft {
    /** The menu item a new product is linked to; null makes a Keeta-only product. Ignored when editing. */
    menuItemId: number | null;
    categoryId: number | null;
    name: string;
    nameAr: string;
    description: string;
    descriptionAr: string;
    price: string;
    specialty: SpecialtyChoice;
    enabled: boolean;
    allergens: KeetaAllergen[];
    availableTime: KeetaAvailableTimeTO | null;
    groupIds: number[];
}

// Keeta prices carry at most three decimals (fils). The server re-checks against its configured precision.
const PRICE_PATTERN = /^\d+(\.\d{1,3})?$/;

export function blankToNull(text: string): string | null {
    const stripped = text.trim();
    return stripped === "" ? null : stripped;
}

export function emptyDraft(categoryId: number | null): ProductDraft {
    return {
        menuItemId: null,
        categoryId,
        name: "",
        nameAr: "",
        description: "",
        descriptionAr: "",
        price: "",
        specialty: "inherit",
        enabled: true,
        allergens: [],
        availableTime: null,
        groupIds: [],
    };
}

function specialtyChoice(value: boolean | null): SpecialtyChoice {
    if (value === null) return "inherit";
    return value ? "yes" : "no";
}

export function draftFromProduct(product: KeetaProductTO): ProductDraft {
    return {
        menuItemId: product.menuItemId,
        categoryId: product.categoryId,
        name: product.name ?? "",
        nameAr: product.nameAr ?? "",
        description: product.description ?? "",
        descriptionAr: product.descriptionAr ?? "",
        price: product.keetaPrice === null ? "" : String(product.keetaPrice),
        specialty: specialtyChoice(product.isSpecialty),
        enabled: product.enabled,
        allergens: [...product.allergens],
        availableTime: product.availableTime,
        groupIds: product.groups.map(group => group.groupId),
    };
}

/** Empty means "no Keeta price yet", which is allowed; anything else must be a plain amount. */
export function isValidPrice(text: string): boolean {
    const stripped = text.trim();
    return stripped === "" || PRICE_PATTERN.test(stripped);
}

/** @param text a price that passed {@link isValidPrice} */
export function parsePrice(text: string): number | null {
    const stripped = text.trim();
    return stripped === "" ? null : Number(stripped);
}

function specialtyFlag(choice: SpecialtyChoice): boolean | null {
    if (choice === "inherit") return null;
    return choice === "yes";
}

/** The full-replace body of a save; `price` must already be valid and `categoryId` chosen. */
export function toUpdateRequest(draft: ProductDraft, categoryId: number): ProductUpdateRequest {
    return {
        categoryId,
        name: blankToNull(draft.name),
        nameAr: blankToNull(draft.nameAr),
        description: blankToNull(draft.description),
        descriptionAr: blankToNull(draft.descriptionAr),
        keetaPrice: parsePrice(draft.price),
        isSpecialty: specialtyFlag(draft.specialty),
        availableTime: draft.availableTime,
        allergens: draft.allergens,
        enabled: draft.enabled,
    };
}
