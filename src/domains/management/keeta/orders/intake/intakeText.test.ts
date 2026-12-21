import { describe, it, expect } from "@jest/globals";
import { makeKeetaOrderLine, makeKeetaOrderPush, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type { KeetaLastActionTO, KeetaOrderPushTO } from "../types";
import { describeFailedPush, formatCountdown, ticketSourceOf } from "./intakeText";

function lastAction(overrides: Partial<KeetaLastActionTO> = {}): KeetaLastActionTO {
    return {
        action: "CONFIRM",
        status: "FAILED",
        outcome: "KEETA_REJECTED",
        keetaCode: 2090006004,
        keetaMessage: "Order status does not support this",
        attempts: 3,
        requestedBy: "sara",
        requestedAt: "2026-10-23T12:01:00",
        completedAt: "2026-10-23T12:01:09",
        ...overrides,
    };
}

function failedPush(message: string | null, last: KeetaLastActionTO | null): KeetaOrderPushTO {
    return makeKeetaOrderPush({ event: "ACCEPT_FAILED", message, state: makeKeetaOrderState({ lastAction: last }) });
}

describe("formatCountdown", () => {
    it.each([
        [240_000, "4:00"],
        [239_000, "3:59"],
        [61_000, "1:01"],
        [60_000, "1:00"],
        [9_000, "0:09"],
        [1_000, "0:01"],
        [600_000, "10:00"],
    ])("reads %i ms as %s", (msLeft, text) => {
        expect(formatCountdown(msLeft)).toBe(text);
    });

    it("rounds a part of a second up, so that the last second reads 0:01 and not 0:00", () => {
        expect(formatCountdown(1)).toBe("0:01");
        expect(formatCountdown(999)).toBe("0:01");
        expect(formatCountdown(239_001)).toBe("4:00");
    });

    it("reads zero and less as 0:00", () => {
        expect(formatCountdown(0)).toBe("0:00");
        expect(formatCountdown(-5_000)).toBe("0:00");
    });
});

describe("ticketSourceOf", () => {
    it("carries the description, the dough flags and the notes of the line", () => {
        const line = makeKeetaOrderLine({ note: "no cheese", noteTranslated: "no cheese please" });

        expect(ticketSourceOf(line)).toEqual({
            description: "+(Mushroom x2, Hot Honey Topping) -(Onion)",
            isThinDough: true,
            isGarlicCrust: true,
            note: "no cheese",
            noteTranslated: "no cheese please",
        });
    });

    it("hands a null note and a null translation over as absent, which is what the ticket builders take", () => {
        const source = ticketSourceOf(makeKeetaOrderLine({ note: null, noteTranslated: null }));

        expect(source.note).toBeUndefined();
        expect(source.noteTranslated).toBeUndefined();
    });
});

describe("describeFailedPush", () => {
    it("uses the words of the push when it has some", () => {
        const push = failedPush("Keeta did not take the accept of order #101: KEETA_REJECTED", lastAction());

        expect(describeFailedPush(push)).toBe("Keeta did not take the accept of order #101: KEETA_REJECTED");
    });

    it.each([[null], [""], ["   "]])("falls back to the last action when the message is %p", message => {
        expect(describeFailedPush(failedPush(message, lastAction()))).toBe(
            "Keeta refused: Order status does not support this (code 2090006004)"
        );
    });

    it("words the last action by its outcome", () => {
        const push = failedPush(null, lastAction({ outcome: "NO_ACTIVE_TOKEN", keetaCode: null, keetaMessage: null }));

        expect(describeFailedPush(push)).toBe("Keeta is not connected. Ask the owner to reconnect it.");
    });

    it("reads a failed action without a recorded outcome as Keeta's refusal, as the backend does", () => {
        const push = failedPush(null, lastAction({ outcome: null, keetaCode: 77, keetaMessage: null }));

        expect(describeFailedPush(push)).toBe("Keeta refused (code 77)");
    });

    it("says that Keeta did not take the request when nothing else is known", () => {
        expect(describeFailedPush(failedPush(null, null))).toBe("Keeta did not take the request.");
    });

    it("says that Keeta did not take the request when the last action is recorded as done", () => {
        const push = failedPush(null, lastAction({ outcome: "DONE", status: "SUCCEEDED" }));

        expect(describeFailedPush(push)).toBe("Keeta did not take the request.");
    });

    it("works for an order that has no order id any more", () => {
        const push = makeKeetaOrderPush({
            event: "CANCEL_FAILED",
            message: null,
            state: makeKeetaOrderState({ orderId: null, lastAction: lastAction({ action: "CANCEL" }) }),
        });

        expect(describeFailedPush(push)).toBe("Keeta refused: Order status does not support this (code 2090006004)");
    });
});
