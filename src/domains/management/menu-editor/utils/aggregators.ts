// What the Aggregators section derives from Keeta's answers. Pure, so the section and its hook share one
// reading of "clean", of Keeta's findings and of the last sync time.
import type { KeetaIssueLine } from "../../keeta/components/KeetaIssueList";
import type { KeetaMenuIssueTO, KeetaSyncCountsTO, KeetaSyncLogTO, KeetaSyncReportTO } from "../../keeta/types";
import { formatStamp } from "../../keeta/utils/keetaFormat";
import type { KeetaLiveCategoryTO, KeetaLiveMenuDiffTO, KeetaLiveMenuTO, KeetaLiveProductTO } from "../types";

/** The order the review lists Keeta's counts in. */
export const SYNC_COUNT_KEYS: readonly (keyof KeetaSyncCountsTO)[] = [
    "categories",
    "spus",
    "groups",
    "options",
    "specialty",
    "spusSoldOut",
    "optionsSoldOut",
    "excluded",
];

/** True only for a DRY_RUN answer with valid true and no errors: the one answer that lets a store be sent. */
export function isCleanDryRun(report: KeetaSyncReportTO | null | undefined): boolean {
    return report?.outcome === "DRY_RUN" && report.valid && report.errors.length === 0;
}

/** Keeta's findings as KeetaIssueList shows them: code, the Keeta code it is about (openItemCode), message. */
export function menuIssueLines(issues: readonly KeetaMenuIssueTO[]): KeetaIssueLine[] {
    return issues.map(issue => ({ code: issue.code, where: issue.openItemCode, message: issue.message }));
}

/**
 * When the store was last synced: the request time, else the result time (a result Keeta reported unasked has
 * no request time). Null when neither is known.
 */
export function lastSyncStamp(log: KeetaSyncLogTO): string | null {
    return formatStamp(log.requestedAt ?? log.resultAt);
}

/** True when Keeta's live menu has nothing that differs from ours: every list of the diff is empty. */
export function liveMenuIsSame(diff: KeetaLiveMenuDiffTO): boolean {
    return Object.values(diff).every(list => list.length === 0);
}

export interface LiveCategoryGroup {
    /** null: the products that name no listed category. */
    category: KeetaLiveCategoryTO | null;
    products: KeetaLiveProductTO[];
}

/** Keeta's categories in Keeta's order, each with the products that name its code; the uncategorised ones last, only if any. */
export function liveProductsByCategory(report: KeetaLiveMenuTO): LiveCategoryGroup[] {
    const listed = new Set(report.categories.map(category => category.openItemCode).filter(code => code !== null));
    const groups: LiveCategoryGroup[] = report.categories.map(category => ({
        category,
        products: report.products.filter(
            product => category.openItemCode !== null && product.categoryCodes.includes(category.openItemCode)
        ),
    }));
    const uncategorised = report.products.filter(product => !product.categoryCodes.some(code => listed.has(code)));
    return uncategorised.length === 0 ? groups : [...groups, { category: null, products: uncategorised }];
}
