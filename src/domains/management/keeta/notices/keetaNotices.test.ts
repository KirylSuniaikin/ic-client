import { describe, it, expect, jest } from "@jest/globals";
import { makeKeetaOrderPush, makeKeetaOrderState } from "../orders/keetaOrderFixtures.testutil";
import type { KeetaLatestRefundTO, KeetaOrderPushEvent, KeetaOrderPushTO } from "../orders/types";
import { noticeFor } from "./keetaNotices";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Keeta's id ends in 0101: the number staff know the order by (the card's header), leading zero kept.
const ORDER_VIEW_ID = "756823555550101";

function push(event: KeetaOrderPushEvent, message: string | null, latestRefund: KeetaLatestRefundTO | null = null): KeetaOrderPushTO {
    return makeKeetaOrderPush({
        event,
        message,
        state: makeKeetaOrderState({ orderViewId: ORDER_VIEW_ID, latestRefund }),
    });
}

function refund(status: number, afterSaleOrderId = "AS-1"): KeetaLatestRefundTO {
    return { afterSaleOrderId, status, amount: "3.200", currency: "BHD", reason: "Cold pizza" };
}

describe("noticeFor", () => {
    describe("what Keeta or the delivery did to the order", () => {
        it.each([
            ["CANCELLED_BY_KEETA", "Keeta order #101 was cancelled by the customer"],
            ["CANCEL_IGNORED", "Keeta says order #101 was cancelled, but it has already left, so it was kept"],
            ["RIDER_CANCELLED", "Keeta cancelled the delivery of Keeta order #101"],
        ] as const)("shows the message of %s as a warning that closes by itself", (event, message) => {
            expect(noticeFor(push(event, message))).toMatchObject({ text: message, severity: "warning", sticky: false });
        });
    });

    describe("what we asked of Keeta and it did not take", () => {
        it.each([
            ["CANCEL_FAILED", "Keeta did not take the cancel of order #101: Keeta is busy (code 5001)"],
            ["PREPARE_FAILED", "Keeta was not told order #101 is ready: Keeta is busy. Press Ready again to retry"],
        ] as const)("shows the message of %s as an error that stays until closed", (event, message) => {
            expect(noticeFor(push(event, message))).toMatchObject({ text: message, severity: "error", sticky: true });
        });
    });

    describe("a push that came without words", () => {
        it.each([
            ["CANCELLED_BY_KEETA", "Keeta order #0101: cancelled by Keeta"],
            ["CANCEL_IGNORED", "Keeta order #0101: cancel ignored"],
            ["RIDER_CANCELLED", "Keeta order #0101: rider cancelled"],
            ["CANCEL_FAILED", "Keeta order #0101: cancel failed"],
            ["PREPARE_FAILED", "Keeta order #0101: prepare failed"],
        ] as const)("words %s with the card's number and the event", (event, text) => {
            expect(noticeFor(push(event, null))?.text).toBe(text);
        });

        it("treats a message of blanks as none", () => {
            expect(noticeFor(push("CANCEL_FAILED", "   "))?.text).toBe("Keeta order #0101: cancel failed");
        });
    });

    describe("a refund", () => {
        it("asks the manager to decide in Keeta's portal when the customer requests one (1001)", () => {
            const notice = noticeFor(push("REFUND", "Keeta order #101: refund requested", refund(1001)));

            expect(notice).toMatchObject({
                text: "Refund requested for #0101: decide in Keeta's portal within 15 minutes",
                severity: "warning",
                sticky: true,
            });
        });

        it("asks the same when the customer appeals a refusal (1003)", () => {
            const notice = noticeFor(push("REFUND", "Keeta order #101: refund appealed", refund(1003)));

            expect(notice).toMatchObject({
                text: "Refund appeal for #0101: decide in Keeta's portal within 15 minutes",
                severity: "warning",
                sticky: true,
            });
        });

        it("uses its own wording, not the push's message", () => {
            expect(noticeFor(push("REFUND", null, refund(1001)))?.text).toBe(
                "Refund requested for #0101: decide in Keeta's portal within 15 minutes"
            );
        });

        it.each([[1002], [1004], [1005], [1006], [0]])(
            "gives no notice for refund status %i: the store's own answer or the money moving is not news",
            status => {
                expect(noticeFor(push("REFUND", "Keeta order #101: refund", refund(status)))).toBeNull();
            }
        );

        it("gives no notice when the order has no refund on record", () => {
            expect(noticeFor(push("REFUND", "Keeta order #101: refund", null))).toBeNull();
        });
    });

    describe("every other event", () => {
        it.each([
            "INGESTED",
            "ACCEPTED",
            "AUTO_ACCEPTED",
            "ACCEPT_FAILED",
            "REJECTED",
            "CANCELLED",
            "RIDER",
            "DELIVERED",
        ] as const)("gives no notice for %s", event => {
            expect(noticeFor(push(event, "something happened"))).toBeNull();
        });
    });

    describe("the number", () => {
        it("is the last four characters of Keeta's id, so leading zeros stay", () => {
            const state = makeKeetaOrderState({ orderViewId: "756823555550042", orderNo: 42 });

            expect(noticeFor(makeKeetaOrderPush({ event: "CANCEL_FAILED", message: null, state }))?.text).toBe(
                "Keeta order #0042: cancel failed"
            );
        });
    });

    describe("what makes two pushes the same news", () => {
        it("is the event and the order", () => {
            const first = noticeFor(push("CANCEL_FAILED", "Keeta is busy"));
            const again = noticeFor(push("CANCEL_FAILED", "Keeta is still busy"));

            expect(again?.key).toBe(first?.key);
        });

        it("tells another event on the same order apart", () => {
            expect(noticeFor(push("CANCEL_FAILED", "x"))?.key).not.toBe(noticeFor(push("PREPARE_FAILED", "x"))?.key);
        });

        it("tells another order apart", () => {
            const other = makeKeetaOrderPush({
                event: "CANCEL_FAILED",
                message: "x",
                state: makeKeetaOrderState({ orderViewId: "756823555550202" }),
            });

            expect(noticeFor(push("CANCEL_FAILED", "x"))?.key).not.toBe(noticeFor(other)?.key);
        });

        it("includes, for a refund, the request and its status", () => {
            const requested = noticeFor(push("REFUND", null, refund(1001, "AS-1")));

            expect(noticeFor(push("REFUND", null, refund(1001, "AS-1")))?.key).toBe(requested?.key);
            expect(noticeFor(push("REFUND", null, refund(1001, "AS-2")))?.key).not.toBe(requested?.key);
            expect(noticeFor(push("REFUND", null, refund(1003, "AS-1")))?.key).not.toBe(requested?.key);
        });
    });
});
