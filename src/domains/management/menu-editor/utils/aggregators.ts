// What the Aggregators section derives from Keeta's answers. Pure, so the section and its hook share one
// reading of "clean", of Keeta's findings and of the last sync time.
import type { KeetaIssueLine } from "../../keeta/components/KeetaIssueList";
import type { KeetaMenuIssueTO, KeetaSyncCountsTO, KeetaSyncLogTO, KeetaSyncReportTO } from "../../keeta/types";
import { formatStamp } from "../../keeta/utils/keetaFormat";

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
