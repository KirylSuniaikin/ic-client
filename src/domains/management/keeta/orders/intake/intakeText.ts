import type { TicketSource } from "../../../../menu/utils/orderLines";
import type { KeetaOrderComboLineTO, KeetaOrderPushTO } from "../types";
import { describeKeetaActionResult } from "../utils/keetaOrderText";

/** What a failed push says when it has no words of its own and its last action has none either. */
const NOT_TAKEN = "Keeta did not take the request.";

/** Remaining time as m:ss, rounded up so that the last second reads 0:01 and zero is left to the caller's wording. */
export function formatCountdown(msLeft: number): string {
    const totalSeconds = Math.max(0, Math.ceil(msLeft / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/**
 * A line of a Keeta order as the ticket builders read it. The backend sends a missing note as null and
 * `TicketSource` takes it as absent, so the two are mapped here and nowhere else.
 */
export function ticketSourceOf(line: KeetaOrderComboLineTO): TicketSource {
    return {
        description: line.description,
        isThinDough: line.isThinDough,
        isGarlicCrust: line.isGarlicCrust,
        note: line.note ?? undefined,
        noteTranslated: line.noteTranslated ?? undefined,
    };
}

/**
 * What to show on a card whose accept or reject Keeta did not take (ACCEPT_FAILED, CANCEL_FAILED): the push's own
 * words, else what the order's last action recorded (Keeta's message and code), else a plain statement.
 */
export function describeFailedPush(push: KeetaOrderPushTO): string {
    if (push.message !== null && push.message.trim().length > 0) return push.message;
    const last = push.state.lastAction;
    if (last === null) return NOT_TAKEN;
    // The backend reads an action that failed without a recorded outcome as Keeta's refusal, and so does this.
    // `orderId` is not read by the wording; the order is named by the card the text lands on.
    const text = describeKeetaActionResult({
        outcome: last.outcome ?? "KEETA_REJECTED",
        orderId: push.state.orderId ?? 0,
        action: last.action,
        keetaCode: last.keetaCode,
        keetaMessage: last.keetaMessage,
        state: null,
    });
    return text ?? NOT_TAKEN;
}
