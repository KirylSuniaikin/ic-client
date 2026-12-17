// The extra and drizzle sheets' forms: every field as the owner typed it, so nothing is lost while it is
// invalid. Extras are priced per pizza size (S, M, L); a drizzle has one price.
import type { ExtraGroupRequest, ExtraGroupTO, MenuSize, ToppingRequest, ToppingTO } from "../types";
import {
    OPTION_KEETA_DECIMALS,
    OUR_PRICE_DECIMALS,
    PIZZA_SIZES,
    blankToNull,
    cleanName,
    moneyError,
    nameError,
    parseMoney,
} from "./menuRules";
import type { MoneyError, NameError } from "./menuRules";
import { UNCHANGED_PHOTO, photoRequestFields } from "./photoDraft";
import type { PhotoDraft } from "./photoDraft";

/** What a confirm sheet on an extra or drizzle asks about. */
export type AddonAction = "archive" | "restore";

/** Thrown when a request is built from a draft that has not passed its error check: a bug in the caller, never the owner's mistake. */
export class AddonDraftInvalidError extends Error {
    constructor(field: string) {
        super(`The ${field} is not a valid figure: check the draft for errors before building the request`);
        this.name = "AddonDraftInvalidError";
    }
}

/** A figure the check has passed; an empty or malformed text would have been refused before the request is built. */
function requiredMoney(text: string, field: string): number {
    const value = parseMoney(text);
    if (value === null) throw new AddonDraftInvalidError(field);
    return value;
}

function hasText(text: string): boolean {
    return text.trim() !== "";
}

function priceText(value: number | null): string {
    return value === null ? "" : String(value);
}

/**
 * D3: the form validates on Save. A malformed figure, or a name that is too long, shows while the owner types;
 * "required" waits for the first click on Save, so an empty form is not covered in errors before it is touched.
 */
export function shownError<E extends string>(error: E | null, attempted: boolean): E | null {
    return error === "required" && !attempted ? null : error;
}

// ---- Extras ----

export interface ExtraSizeDraft {
    size: MenuSize;
    /** null for a size the extra does not have yet (every size of a new extra). */
    extraId: number | null;
    price: string;
    keetaPrice: string;
    /** The Keeta price stored now: once there is one it cannot be emptied (the server reads null as "leave it"). */
    storedKeetaPrice: number | null;
    available: boolean;
}

export interface ExtraDraft {
    name: string;
    nameAr: string;
    photo: PhotoDraft;
    /** Always S, M, L in that order. */
    sizes: ExtraSizeDraft[];
}

function emptySizeDraft(size: MenuSize): ExtraSizeDraft {
    return { size, extraId: null, price: "", keetaPrice: "", storedKeetaPrice: null, available: false };
}

/** D1: a new extra starts not offered, in every size. */
export function emptyExtraDraft(): ExtraDraft {
    return { name: "", nameAr: "", photo: UNCHANGED_PHOTO, sizes: PIZZA_SIZES.map(emptySizeDraft) };
}

export function draftFromExtra(extra: ExtraGroupTO): ExtraDraft {
    return {
        name: extra.name,
        nameAr: extra.nameAr ?? "",
        photo: UNCHANGED_PHOTO,
        sizes: PIZZA_SIZES.map(size => {
            const stored = extra.sizes.find(row => row.size === size);
            // A size the extra lacks is an empty row: it is left out of the save unless the owner fills it.
            if (stored === undefined) return emptySizeDraft(size);
            return {
                size,
                extraId: stored.extraId,
                price: priceText(stored.price),
                keetaPrice: priceText(stored.keetaPrice),
                storedKeetaPrice: stored.keetaPrice,
                available: stored.available,
            };
        }),
    };
}

export interface SizePriceErrors {
    price: MoneyError | null;
    keetaPrice: MoneyError | null;
}

export interface ExtraDraftErrors {
    name: NameError | null;
    sizes: Record<MenuSize, SizePriceErrors>;
}

const NO_PRICE_ERRORS: SizePriceErrors = { price: null, keetaPrice: null };

/** A row exists on the server, or the extra is new, or the owner typed a price into it. */
function isSent(row: ExtraSizeDraft, creating: boolean): boolean {
    return creating || row.extraId !== null || hasText(row.price) || hasText(row.keetaPrice);
}

// An update reads a null Keeta price as "leave it as it is", so a stored price cannot be emptied (it would look
// removed and stay), and a size or an extra that is new needs one from the start.
function keetaRequired(row: ExtraSizeDraft, creating: boolean): boolean {
    return creating || row.extraId === null || row.storedKeetaPrice !== null;
}

function sizeErrors(row: ExtraSizeDraft, creating: boolean): SizePriceErrors {
    if (!isSent(row, creating)) return NO_PRICE_ERRORS;
    return {
        price: moneyError(row.price, OUR_PRICE_DECIMALS, true),
        keetaPrice: moneyError(row.keetaPrice, OPTION_KEETA_DECIMALS, keetaRequired(row, creating)),
    };
}

export function extraErrors(draft: ExtraDraft, creating: boolean): ExtraDraftErrors {
    const errorsOf = (size: MenuSize): SizePriceErrors => {
        const row = draft.sizes.find(candidate => candidate.size === size);
        return row === undefined ? NO_PRICE_ERRORS : sizeErrors(row, creating);
    };
    return { name: nameError(draft.name), sizes: { S: errorsOf("S"), M: errorsOf("M"), L: errorsOf("L") } };
}

export function hasExtraErrors(errors: ExtraDraftErrors): boolean {
    return errors.name !== null || PIZZA_SIZES.some(size => errors.sizes[size].price !== null || errors.sizes[size].keetaPrice !== null);
}

/** Precondition: `extraErrors(draft, creating)` has no error. A size the extra lacks and the owner left empty is left out. */
export function toExtraRequest(draft: ExtraDraft): ExtraGroupRequest {
    return {
        name: cleanName(draft.name),
        nameAr: blankToNull(draft.nameAr),
        ...photoRequestFields(draft.photo),
        sizes: draft.sizes
            .filter(row => row.extraId !== null || hasText(row.price) || hasText(row.keetaPrice))
            .map(row => ({
                extraId: row.extraId,
                size: row.size,
                price: requiredMoney(row.price, `${row.size} price`),
                keetaPrice: parseMoney(row.keetaPrice),
                available: row.available,
            })),
    };
}

// ---- Drizzles ----

export interface ToppingDraft {
    name: string;
    nameAr: string;
    price: string;
    keetaPrice: string;
    storedKeetaPrice: number | null;
    available: boolean;
    photo: PhotoDraft;
}

/** D1: a new drizzle starts not offered. */
export function emptyToppingDraft(): ToppingDraft {
    return { name: "", nameAr: "", price: "", keetaPrice: "", storedKeetaPrice: null, available: false, photo: UNCHANGED_PHOTO };
}

export function draftFromTopping(topping: ToppingTO): ToppingDraft {
    return {
        name: topping.name,
        nameAr: topping.nameAr ?? "",
        price: priceText(topping.price),
        keetaPrice: priceText(topping.keetaPrice),
        storedKeetaPrice: topping.keetaPrice,
        available: topping.available,
        photo: UNCHANGED_PHOTO,
    };
}

export interface ToppingDraftErrors {
    name: NameError | null;
    price: MoneyError | null;
    keetaPrice: MoneyError | null;
}

export function toppingErrors(draft: ToppingDraft, creating: boolean): ToppingDraftErrors {
    return {
        name: nameError(draft.name),
        price: moneyError(draft.price, OUR_PRICE_DECIMALS, true),
        // The same rule as an extra's: a stored Keeta price cannot be emptied, a new drizzle needs one.
        keetaPrice: moneyError(draft.keetaPrice, OPTION_KEETA_DECIMALS, creating || draft.storedKeetaPrice !== null),
    };
}

export function hasToppingErrors(errors: ToppingDraftErrors): boolean {
    return errors.name !== null || errors.price !== null || errors.keetaPrice !== null;
}

/** Precondition: `toppingErrors(draft, creating)` has no error. */
export function toToppingRequest(draft: ToppingDraft): ToppingRequest {
    return {
        name: cleanName(draft.name),
        nameAr: blankToNull(draft.nameAr),
        price: requiredMoney(draft.price, "price"),
        keetaPrice: parseMoney(draft.keetaPrice),
        available: draft.available,
        ...photoRequestFields(draft.photo),
    };
}

/** Past orders and receipts show an extra's name, so a changed stored name is worth a warning. Nothing stored (a new extra): never. */
export function isAddonRenamed(draftName: string, storedName: string | null): boolean {
    return storedName !== null && cleanName(draftName) !== storedName;
}
