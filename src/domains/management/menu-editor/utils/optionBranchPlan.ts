// Which per-branch writes an option's branch switches need (/api/modifier-availability/options).
import type { KeetaRequiredGroupEffectTO } from "../../keeta/types";
import type { ModifierOptionTO } from "../modifierGroupTypes";
import type { WarningTO } from "../types";

export interface BranchSwitchDraft {
    branchId: string;
    branchName: string;
    /** As the server holds it. */
    stored: boolean;
    available: boolean;
}

export interface BranchWriteStep {
    branchId: string;
    allBranches: boolean;
    available: boolean;
}

/**
 * The writes that bring the server to the drafts. Branches left alone give none. When every branch ends on the same
 * value and at least one changed, one "all branches" write does it (the server also catches branches created later);
 * otherwise one write per changed branch.
 */
export function planBranchWrites(drafts: readonly BranchSwitchDraft[]): BranchWriteStep[] {
    const changed = drafts.filter(draft => draft.available !== draft.stored);
    if (changed.length === 0) return [];
    const value = drafts[0].available;
    if (drafts.length >= 2 && drafts.every(draft => draft.available === value)) {
        return [{ branchId: drafts[0].branchId, allBranches: true, available: value }];
    }
    return changed.map(draft => ({ branchId: draft.branchId, allBranches: false, available: draft.available }));
}

/** The master switch: on when every branch is. */
export function allBranchesOn(drafts: readonly BranchSwitchDraft[]): boolean {
    return drafts.length > 0 && drafts.every(draft => draft.available);
}

export function setEveryBranch(drafts: readonly BranchSwitchDraft[], available: boolean): BranchSwitchDraft[] {
    return drafts.map(draft => ({ ...draft, available }));
}

/** The drafts after one write went through: what it covered now matches the server. */
export function settleBranches(drafts: readonly BranchSwitchDraft[], step: BranchWriteStep): BranchSwitchDraft[] {
    return drafts.map(draft =>
        step.allBranches || draft.branchId === step.branchId ? { ...draft, stored: step.available, available: step.available } : draft
    );
}

/** The sentence for the products that go sold out on Keeta when a required group loses its last option. */
export function requiredGroupSentence(
    effect: KeetaRequiredGroupEffectTO,
    translate: (key: string, values: { products: string }) => string
): string {
    const products = effect.products.map(product => product.displayName ?? product.code).join(", ");
    return translate("modifiers.status.toast.requiredGroup", { products });
}

/** The switches as the server holds them; none for a new option. */
export function branchDrafts(option: ModifierOptionTO | null): BranchSwitchDraft[] {
    return (option?.branches ?? []).map(branch => ({
        branchId: branch.branchId,
        branchName: branch.branchName,
        stored: branch.available,
        available: branch.available,
    }));
}

/** Every warning once, in order: several dry runs of one save often answer the same sentence. */
export function distinctWarnings(answers: readonly { warnings: WarningTO[] }[]): WarningTO[] {
    const seen = new Set<string>();
    const distinct: WarningTO[] = [];
    for (const warning of answers.flatMap(answer => answer.warnings)) {
        if (seen.has(warning.message)) continue;
        seen.add(warning.message);
        distinct.push(warning);
    }
    return distinct;
}
