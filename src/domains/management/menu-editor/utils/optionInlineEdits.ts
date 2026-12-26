// What a manager changes on an option without leaving the group's list: its one price and its on/off. The edits wait
// for the group's Save, and Save turns them into the same writes the option sheet makes.
import type { StaffOptionAvailabilityRequest } from "../../config/modifierAvailabilityTypes";
import type { ModifierGroupSummaryTO, ModifierOptionRequest, ModifierOptionTO, PriceTO } from "../modifierGroupTypes";
import { OUR_PRICE_DECIMALS, moneyError, parseMoney } from "./menuRules";
import type { MoneyError } from "./menuRules";
import { draftFromOption, toOptionRequest } from "./modifierOptionDraft";
import type { OptionDraft } from "./modifierOptionDraft";
import { branchDrafts, planBranchWrites, setEveryBranch } from "./optionBranchPlan";

export interface OptionInlineEdit {
    /** Our price as typed. */
    price?: string;
    /** On or off at every branch. */
    available?: boolean;
}

/** By option id. */
export type OptionInlineEdits = Readonly<Record<number, OptionInlineEdit>>;

type OptionsLock = Pick<ModifierGroupSummaryTO, "kind" | "locked">;

/** "mixed": the branches differ, so one switch cannot stand for them. "none": the option has no switches. */
export type OptionSwitchState = "on" | "off" | "mixed" | "none";

/** The server takes no price on a locked group's option and no edit of an archived one. */
export function hasInlinePrice(option: ModifierOptionTO, group: OptionsLock): boolean {
    return !option.archived && !group.locked.options && group.kind !== "SYSTEM" && option.prices.length === 1 && option.prices[0].size === null;
}

/** As the server holds it. A built-in option and an archived one cannot be switched. */
export function storedSwitch(option: ModifierOptionTO, group: Pick<OptionsLock, "kind">): OptionSwitchState {
    if (option.archived || group.kind === "SYSTEM" || group.kind === "REMOVE" || option.branches.length === 0) return "none";
    const on = option.branches.filter(branch => branch.available).length;
    if (on === 0) return "off";
    return on === option.branches.length ? "on" : "mixed";
}

/** The price field's text: as typed, else the stored price with its fils. */
export function inlinePriceText(option: ModifierOptionTO, edit: OptionInlineEdit | undefined): string {
    return edit?.price ?? option.prices[0].price.toFixed(3);
}

export function inlinePriceError(edit: OptionInlineEdit | undefined): MoneyError | null {
    return edit?.price === undefined ? null : moneyError(edit.price, OUR_PRICE_DECIMALS, true);
}

/** The edit without what the server already holds ("0.3" over 0.300), or null when nothing is left of it. */
function realEdit(option: ModifierOptionTO, edit: OptionInlineEdit | undefined, group: OptionsLock): OptionInlineEdit | null {
    if (edit === undefined) return null;
    const stored = storedSwitch(option, group);
    const real: OptionInlineEdit = {};
    if (edit.price !== undefined && hasInlinePrice(option, group)) {
        if (inlinePriceError(edit) !== null || parseMoney(edit.price) !== option.prices[0].price) real.price = edit.price;
    }
    // A switch is only ever flipped inline where the branches agree. If they no longer do, the edit is dropped rather
    // than written over the differences.
    if (edit.available !== undefined && (stored === "on" || stored === "off") && edit.available !== (stored === "on")) {
        real.available = edit.available;
    }
    return real.price === undefined && real.available === undefined ? null : real;
}

export function hasInlineEdits(options: readonly ModifierOptionTO[], edits: OptionInlineEdits, group: OptionsLock): boolean {
    return options.some(option => realEdit(option, edits[option.id], group) !== null);
}

export function hasInlineErrors(options: readonly ModifierOptionTO[], edits: OptionInlineEdits, group: OptionsLock): boolean {
    return options.some(option => inlinePriceError(realEdit(option, edits[option.id], group) ?? undefined) !== null);
}

/** The option sheet's draft with an inline price that still waits for Save. */
export function withInlinePrice(draft: OptionDraft, edit: OptionInlineEdit | undefined): OptionDraft {
    const price = edit?.price;
    if (price === undefined) return draft;
    return { ...draft, prices: draft.prices.map(row => (row.size === null ? { ...row, price } : row)) };
}

export interface InlinePriceWrite {
    option: ModifierOptionTO;
    request: ModifierOptionRequest;
}

export interface InlineWrites {
    prices: InlinePriceWrite[];
    /** One request per branch scope: options switched together are checked together, so the last two of a required group warn. */
    switches: StaffOptionAvailabilityRequest[];
}

/** Precondition: `hasInlineErrors` is false. */
export function planInlineWrites(options: readonly ModifierOptionTO[], edits: OptionInlineEdits, group: OptionsLock): InlineWrites {
    const prices: InlinePriceWrite[] = [];
    const switches: StaffOptionAvailabilityRequest[] = [];
    for (const option of options) {
        const edit = realEdit(option, edits[option.id], group);
        if (edit === null) continue;
        if (edit.price !== undefined) prices.push({ option, request: toOptionRequest(withInlinePrice(draftFromOption(option), edit)) });
        if (edit.available === undefined) continue;
        for (const step of planBranchWrites(setEveryBranch(branchDrafts(option), edit.available))) {
            const change = { optionId: option.id, available: step.available };
            const same = switches.find(request => request.allBranches === step.allBranches && (step.allBranches || request.branchId === step.branchId));
            if (same === undefined) switches.push({ branchId: step.branchId, allBranches: step.allBranches, options: [change] });
            else same.options.push(change);
        }
    }
    return { prices, switches };
}

/** The option after a switch request went through. */
export function withSwitchWritten(option: ModifierOptionTO, request: StaffOptionAvailabilityRequest): ModifierOptionTO {
    const change = request.options.find(candidate => candidate.optionId === option.id);
    if (change === undefined) return option;
    return {
        ...option,
        branches: option.branches.map(branch =>
            request.allBranches || branch.branchId === request.branchId ? { ...branch, available: change.available } : branch
        ),
    };
}

/** "0.300", or "0.300 – 0.500" over the sizes on offer (over every size when none is). */
export function priceRange(prices: readonly PriceTO[]): string {
    const offered = prices.filter(price => price.offered);
    const figures = (offered.length > 0 ? offered : prices).map(price => price.price);
    if (figures.length === 0) return "—";
    const low = Math.min(...figures).toFixed(3);
    const high = Math.max(...figures).toFixed(3);
    return low === high ? low : `${low} – ${high}`;
}
