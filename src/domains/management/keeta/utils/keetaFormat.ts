import { branchDisplayName } from "../../../branch/utils/branchDisplayName";
import type { IBranch } from "../../inventory/types";
import type { KeetaBusinessHour } from "../types";

/** Keeta webhook events that have a label of their own in the `keetaAdmin` namespace. */
const KNOWN_WEBHOOK_EVENTS: ReadonlySet<number> = new Set([1101, 1102, 1201, 1202, 1301, 1302, 1303]);

/**
 * Every outcome value the backend can answer with (sync, hours, connection-test refusals, photo),
 * each of which has one label under `outcomes.` in the `keetaAdmin` namespace.
 */
export const KEETA_OUTCOMES = [
    "DRY_RUN",
    "SUBMITTED",
    "PUSHED",
    "COMPARED",
    "UPLOADED",
    "UNCHANGED",
    "INVALID",
    "CLOSED_WEEK",
    "NO_SCHEDULE",
    "SHOP_NOT_FOUND",
    "SHOP_REMOVED",
    "SHOP_NOT_MAPPED",
    "BRANCH_NOT_FOUND",
    "NO_SHOP",
    "DISABLED",
    "NO_ACTIVE_TOKEN",
    "BUSY",
    "KEETA_REJECTED",
    "KEETA_UNREACHABLE",
] as const;

const KNOWN_OUTCOMES: ReadonlySet<string> = new Set(KEETA_OUTCOMES);

/** The days of a Keeta week as the backend keys them, Monday first. */
export const WEEK_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export type OutcomeSeverity = "success" | "info" | "warning" | "error";

/** An unknown event renders as "Event N": pass `{ id: eventId }` as the interpolation value. */
export function webhookEventLabelKey(eventId: number): string {
    return KNOWN_WEBHOOK_EVENTS.has(eventId) ? `events.${eventId}` : "events.unknown";
}

/** An outcome the UI has no wording for still renders, as "Unexpected answer: X" (pass `{ outcome }`). */
export function outcomeLabelKey(outcome: string): string {
    return KNOWN_OUTCOMES.has(outcome) ? `outcomes.${outcome}` : "outcomes.UNKNOWN";
}

const SUCCESS_OUTCOMES: ReadonlySet<string> = new Set(["DRY_RUN", "SUBMITTED", "PUSHED", "COMPARED", "UPLOADED", "UNCHANGED"]);
// A state to fix, not a fault: nothing is broken, the request just cannot run yet.
const BLOCKED_OUTCOMES: ReadonlySet<string> = new Set([
    "DISABLED",
    "NO_ACTIVE_TOKEN",
    "BUSY",
    "SHOP_NOT_MAPPED",
    "SHOP_REMOVED",
    "NO_SHOP",
]);

export function outcomeSeverity(outcome: string): OutcomeSeverity {
    if (SUCCESS_OUTCOMES.has(outcome)) return "success";
    if (BLOCKED_OUTCOMES.has(outcome)) return "warning";
    return "error";
}

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;

/** 0 to 86400 seconds of the day as `HH:mm`; 86400 is the next midnight and reads `24:00`. */
export function secondsToClock(seconds: number): string {
    const whole = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(whole / SECONDS_PER_HOUR);
    const minutes = Math.floor((whole % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function isClosedPeriod(period: KeetaBusinessHour): boolean {
    return period.startTime === 0 && period.endTime === 0;
}

/**
 * One day's open periods as `09:00–23:00, 23:30–24:00`; null when the day is closed (no periods, or
 * Keeta's closed-day marker, the single period 0/0). The caller words "closed".
 */
export function formatPeriods(periods: KeetaBusinessHour[] | undefined): string | null {
    const open = (periods ?? []).filter(period => !isClosedPeriod(period));
    if (open.length === 0) return null;
    return open.map(period => `${secondsToClock(period.startTime)}–${secondsToClock(period.endTime)}`).join(", ");
}

const STAMP_PATTERN = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;

/**
 * A server LocalDateTime (Bahrain time, no zone) as `2026-10-23 08:44`. Deliberately not run through
 * `Date`, which would shift it into the browser's zone. Anything unrecognised is shown as received.
 */
export function formatStamp(value: string | null | undefined): string | null {
    if (value === null || value === undefined || value === "") return null;
    const match = STAMP_PATTERN.exec(value);
    return match === null ? value : `${match[1]} ${match[2]}`;
}

/**
 * The message of whatever a hook caught; a KeetaApiError already carries the owner-readable one.
 * `fallback` is the translated wording (`common.requestFailed`) for a throw that carries no message.
 */
export function describeError(error: unknown, fallback: string): string {
    if (error instanceof Error && error.message.length > 0) return error.message;
    return fallback;
}

/**
 * The count a card shows after its title: `total` when rows are listed, or when the list has loaded
 * without error. Otherwise undefined, so the card shows no count: a list that is still being read, or
 * could not be, must not claim "(0)".
 */
export function knownCount(total: number, loading: boolean, failed: boolean): number | undefined {
    return total > 0 || (!loading && !failed) ? total : undefined;
}

/**
 * The name of the branch a shop is linked to, or null when it is linked to none (the caller words
 * that). A branch outside the signed-in user's scope shows its id rather than claiming "not linked".
 */
export function linkedBranchName(branches: IBranch[], branchId: string | null, language: string): string | null {
    if (branchId === null) return null;
    const branch = branches.find(candidate => String(candidate.id) === branchId);
    return branch ? branchDisplayName(branch, language) : branchId;
}
