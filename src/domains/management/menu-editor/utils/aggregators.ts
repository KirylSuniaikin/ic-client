// What the Aggregators section derives from Keeta's answers. Pure, so the section and its hook share one
// reading of "clean", of Keeta's findings and of the last sync time.
import type { KeetaIssueLine } from "../../keeta/components/KeetaIssueList";
import type {
    KeetaMenuIssueTO,
    KeetaPhotoOutcome,
    KeetaPhotoResultTO,
    KeetaSyncCountsTO,
    KeetaSyncLogTO,
    KeetaSyncReportTO,
} from "../../keeta/types";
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

/** The blocking codes the backend can raise (KeetaMenuIssue.Code, blocking half); each has a sentence under `aggregators.problems`. */
export const KEETA_BLOCKING_CODES = [
    "MISSING_PRICE",
    "BAD_PRICE_PRECISION",
    "NEGATIVE_PRICE",
    "MISSING_NAME",
    "CATEGORY_MISSING",
    "INVALID_AVAILABLE_TIME",
    "RELATION_CONFLICT",
    "EMPTY_MENU",
    "TOO_MANY_CATEGORIES",
    "DUPLICATE_CATEGORY_NAME",
    "TOO_MANY_SPUS",
    "TOO_MANY_SPECIALTY",
    "TOO_MANY_GROUPS",
    "TOO_MANY_OPTIONS",
    "EMPTY_GROUP",
    "INVALID_MIN_MAX",
    "REQUIRED_GROUP_ALL_SOLD_OUT",
    "DUPLICATE_CODE",
    "EMPTY_SKU_LIST",
    "UNKNOWN_GROUP_REFERENCE",
    "NESTED_OPTION_NAME_CLASH",
    "NESTING_TOO_DEEP",
] as const;
export type KeetaBlockingCode = (typeof KEETA_BLOCKING_CODES)[number];

function isBlockingCode(code: string): code is KeetaBlockingCode {
    return (KEETA_BLOCKING_CODES as readonly string[]).includes(code);
}

/** One finding that stopped a Send, as the owner reads it: a sentence naming the product, never Keeta's code. */
export interface SendProblemLine {
    /** i18n key under menuAdmin: `aggregators.problems.<code>` or `aggregators.problems.other`. */
    key: string;
    /** itemName, or null → the component substitutes `aggregators.problems.unnamed`. */
    name: string | null;
    code: string;
    menuItemGroupId: number | null;
}

/** The photo-prep codes the backend can raise on a push; each has a sentence under `aggregators.photoNotes`. */
export const KEETA_PHOTO_WARNING_CODES = [
    "PHOTO_DOWNLOAD_FAILED",
    "PHOTO_TOO_LARGE",
    "PHOTO_UNSUPPORTED_FORMAT",
    "PHOTO_NOT_PREPARED",
    "PHOTO_UPLOAD_REJECTED",
    "PHOTO_UPLOAD_UNREACHABLE",
    "PHOTO_SOURCE_SMALL",
    "PHOTO_NOT_AN_IMAGE",
    "PHOTO_NOT_FOUND",
] as const;
export type KeetaPhotoWarningCode = (typeof KEETA_PHOTO_WARNING_CODES)[number];

function isPhotoWarningCode(code: string): code is KeetaPhotoWarningCode {
    return (KEETA_PHOTO_WARNING_CODES as readonly string[]).includes(code);
}

/** One note on a Send that went through. */
export interface SendNoteLine {
    name: string | null;
    /** Verbatim text; used when `key` is null (build warnings). */
    message: string;
    /** i18n key under menuAdmin for a photo warning (`aggregators.photoNotes.*`); null → show `message`. */
    key: string | null;
    /** Keeta's own words for `aggregators.photoNotes.rejectedWithReason`; null otherwise. */
    detail: string | null;
    /** Set on a per-product photo result; null on photo warnings and build warnings. */
    outcome: KeetaPhotoOutcome | null;
    /** The reason or issue code, for `data-issue-code` only; null for build warnings. */
    code: string | null;
}

// `?? null`: sync rows and live-menu payloads written before the backend named its findings omit both members.
export function sendProblemLines(issues: readonly KeetaMenuIssueTO[]): SendProblemLine[] {
    return issues.map(issue => ({
        key: isBlockingCode(issue.code) ? `aggregators.problems.${issue.code}` : "aggregators.problems.other",
        name: issue.itemName ?? null,
        code: issue.code,
        menuItemGroupId: issue.menuItemGroupId ?? null,
    }));
}

export function sendNoteLines(issues: readonly KeetaMenuIssueTO[]): SendNoteLine[] {
    return issues.map(issue => ({ name: issue.itemName ?? null, message: issue.message, key: null, detail: null, outcome: null, code: null }));
}

const PHOTO_NOTES_PREFIX = "aggregators.photoNotes";
const KEETA_DETAIL_SEPARATOR = "): ";

// The backend joins Keeta's numeric code and its message into one string; only Keeta's message is meant for the owner.
function keetaRejectionDetail(message: string): string | null {
    const at = message.indexOf(KEETA_DETAIL_SEPARATOR);
    const detail = at < 0 ? "" : message.slice(at + KEETA_DETAIL_SEPARATOR.length).trim();
    return detail === "" || detail === "null" ? null : detail;
}

function photoNoteKeyAndDetail(code: string, message: string): { key: string; detail: string | null } {
    if (code === "PHOTO_UPLOAD_REJECTED") {
        const detail = keetaRejectionDetail(message);
        return detail === null
            ? { key: `${PHOTO_NOTES_PREFIX}.PHOTO_UPLOAD_REJECTED`, detail: null }
            : { key: `${PHOTO_NOTES_PREFIX}.rejectedWithReason`, detail };
    }
    return { key: isPhotoWarningCode(code) ? `${PHOTO_NOTES_PREFIX}.${code}` : `${PHOTO_NOTES_PREFIX}.other`, detail: null };
}

/** The photo prep's warnings on a push as translated sentences; the PHOTO_* code is never shown. */
export function photoNoteLines(issues: readonly KeetaMenuIssueTO[]): SendNoteLine[] {
    return issues.map(issue => ({
        name: issue.itemName ?? null,
        message: issue.message,
        ...photoNoteKeyAndDetail(issue.code, issue.message),
        outcome: null,
        code: issue.code,
    }));
}

const PHOTO_RESULTS_PREFIX = "aggregators.photoResults";
// The reasons an UNCHANGED result can carry; each has a sentence under `aggregators.photoResults.reasons`.
const UNCHANGED_REASON_CODES = [
    "PHOTO_NONE",
    "PHOTO_NOT_A_LINK",
    "PHOTO_REMOVED",
    "PHOTO_UPLOADED_BY_HAND",
    "PHOTO_CHANGED_DURING_SEND",
] as const;
const OUTCOME_RANK: Record<KeetaPhotoOutcome, number> = { FAILED: 0, UPLOADED: 1, UNCHANGED: 2 };

function photoResultKeyAndDetail(result: KeetaPhotoResultTO): { key: string; detail: string | null } {
    const code = result.reasonCode ?? "";
    if (result.outcome === "FAILED") return photoNoteKeyAndDetail(code, result.reason ?? "");
    if (result.outcome === "UPLOADED") {
        const key = code === "PHOTO_SOURCE_SMALL" ? `${PHOTO_NOTES_PREFIX}.PHOTO_SOURCE_SMALL` : `${PHOTO_RESULTS_PREFIX}.reasons.UPLOADED`;
        return { key, detail: null };
    }
    const known = (UNCHANGED_REASON_CODES as readonly string[]).includes(code);
    return { key: `${PHOTO_RESULTS_PREFIX}.reasons.${known ? code : "UNCHANGED"}`, detail: null };
}

/** The photo prep's per-product results as note lines: failures first, then uploads, then unchanged; the server's order within each. */
export function photoResultLines(results: readonly KeetaPhotoResultTO[]): SendNoteLine[] {
    const lines = results.map(result => ({
        name: result.itemName ?? null,
        message: result.reason ?? "",
        ...photoResultKeyAndDetail(result),
        outcome: result.outcome,
        code: result.reasonCode,
    }));
    // Array.prototype.sort is stable, so equal ranks keep the server's order.
    return lines.sort((a, b) => OUTCOME_RANK[a.outcome] - OUTCOME_RANK[b.outcome]);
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
