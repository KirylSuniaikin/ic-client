// Assumed: "the event in words", for a push that came without a message, is the short phrase in EVENT_RULES.
import { formatExternalId } from "../../orders/components/OrderCard";
import type { KeetaOrderPushEvent, KeetaOrderPushTO } from "../orders/types";

export type KeetaNoticeSeverity = "success" | "warning" | "error";

export interface KeetaNotice {
    /** What makes two pushes the same news: a notice still shown swallows its repeat. */
    key: string;
    text: string;
    severity: KeetaNoticeSeverity;
    /** Stays until staff close it; the others close by themselves. */
    sticky: boolean;
}

interface EventRule {
    severity: KeetaNoticeSeverity;
    sticky: boolean;
    /** The event in words, for a push that came without a message of its own. */
    words: string;
}

// Warnings are things that happened and staff should know; errors are things we tried that Keeta did not take,
// which someone has to act on, so they stay.
const EVENT_RULES: Partial<Record<KeetaOrderPushEvent, EventRule>> = {
    CANCELLED_BY_KEETA: { severity: "warning", sticky: false, words: "cancelled by Keeta" },
    CANCEL_IGNORED: { severity: "warning", sticky: false, words: "cancel ignored" },
    RIDER_CANCELLED: { severity: "warning", sticky: false, words: "rider cancelled" },
    CANCEL_FAILED: { severity: "error", sticky: true, words: "cancel failed" },
    PREPARE_FAILED: { severity: "error", sticky: true, words: "prepare failed" },
};

// The two refund statuses that ask the store for an answer (decision D7); every other one (the store's own
// answer, the money moving, the echo of our own cancel) is not news, as on the backend.
const REFUND_REQUESTED = 1001;
const REFUND_APPEALED = 1003;

const REFUND_LEADS: ReadonlyMap<number, string> = new Map<number, string>([
    [REFUND_REQUESTED, "Refund requested for"],
    [REFUND_APPEALED, "Refund appeal for"],
]);

function refundNotice(push: KeetaOrderPushTO, orderNumber: string): KeetaNotice | null {
    const refund = push.state.latestRefund;
    if (!refund) return null;
    const lead = REFUND_LEADS.get(refund.status);
    if (lead === undefined) return null;
    return {
        key: ["REFUND", push.state.orderViewId, refund.afterSaleOrderId, refund.status].join("|"),
        text: `${lead} #${orderNumber}: decide in Keeta's portal within 15 minutes`,
        severity: "warning",
        sticky: true,
    };
}

/**
 * The notice a push earns staff, or null when it is not for them. The order is named by the last four digits of
 * Keeta's id, which is what the card shows, not by the backend's order number (that one drops leading zeros).
 */
export function noticeFor(push: KeetaOrderPushTO): KeetaNotice | null {
    const orderNumber = formatExternalId(push.state.orderViewId);
    if (push.event === "REFUND") return refundNotice(push, orderNumber);

    const rule = EVENT_RULES[push.event];
    if (rule === undefined) return null;
    const message = push.message?.trim() ?? "";
    return {
        key: [push.event, push.state.orderViewId].join("|"),
        text: message.length > 0 ? message : `Keeta order #${orderNumber}: ${rule.words}`,
        severity: rule.severity,
        sticky: rule.sticky,
    };
}
