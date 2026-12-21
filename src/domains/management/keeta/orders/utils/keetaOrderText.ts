import type { KeetaCancelCode, KeetaOrderActionOutcome, KeetaOrderActionResultTO } from "../types";

/** Keeta's "other": the only reason code that needs words of the staff member's own. */
export const KEETA_OTHER_REASON_CODE: KeetaCancelCode = 500000;

/** The reasons staff can give to turn an order away, in the order the picker lists them. */
export const KEETA_CANCEL_REASONS: readonly { code: KeetaCancelCode; label: string }[] = [
    { code: 500001, label: "Out of ingredients" },
    { code: 500002, label: "Store temporarily closed" },
    { code: 500003, label: "Staff shortage" },
    { code: KEETA_OTHER_REASON_CODE, label: "Other (type the reason)" },
];

/** True when Keeta has the action: nothing more is to be said, and the order leaves by its own state. */
export function isKeetaActionDone(outcome: KeetaOrderActionOutcome): boolean {
    return outcome === "DONE" || outcome === "ALREADY_DONE";
}

function hasText(text: string | null): text is string {
    return text !== null && text.trim().length > 0;
}

/** ": Keeta's words (code N)", each part only when Keeta gave it. */
function detailOf(result: KeetaOrderActionResultTO): string {
    const message = hasText(result.keetaMessage) ? `: ${result.keetaMessage}` : "";
    const code = result.keetaCode === null ? "" : ` (code ${result.keetaCode})`;
    return message + code;
}

/**
 * What to tell staff about the answer to an accept, a reject or a cancel; null when it worked and there is
 * nothing to say.
 */
export function describeKeetaActionResult(result: KeetaOrderActionResultTO): string | null {
    switch (result.outcome) {
        case "DONE":
        case "ALREADY_DONE":
            return null;
        case "IN_PROGRESS":
            return "Keeta is already being asked. Wait a moment.";
        case "RETRYING":
            return `Keeta has not confirmed yet; it is being retried${detailOf(result)}`;
        case "KEETA_REJECTED":
            return `Keeta refused${detailOf(result)}`;
        case "NOT_FOUND":
            return "This is not a Keeta order any more.";
        case "INVALID_REQUEST":
            return hasText(result.keetaMessage) ? result.keetaMessage : "Keeta would refuse this.";
        case "INVALID_STATE":
            return hasText(result.keetaMessage)
                ? result.keetaMessage
                : "The order has moved on; this is no longer possible.";
        case "DISABLED":
            return "The Keeta integration is switched off.";
        case "NO_ACTIVE_TOKEN":
            return "Keeta is not connected. Ask the owner to reconnect it.";
    }
}
