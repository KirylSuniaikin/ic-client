import { jest, describe, it, expect } from "@jest/globals";
import {
    makeKeetaActionResult,
    makeKeetaOrderFeed,
    makeKeetaOrderLine,
    makeKeetaOrderPush,
    makeKeetaOrderState,
    makeKeetaPushEmitter,
} from "../keetaOrderFixtures.testutil";
import { isKeetaOrderPush } from "../types";
import type { KeetaOrderPushTO } from "../types";

/**
 * The builders and the push emitter are what the three tracks write their tests with, so what they promise is
 * pinned here once: complete valid objects, one overridden field at a time, and an emitter that delivers the
 * way the feed does.
 */

describe("the Keeta order builders", () => {
    it("build a New order with its lines and total, as a push of it that the feed's guard accepts", () => {
        const state = makeKeetaOrderState();

        expect(state.state).toBe("NEW");
        expect(state.total).toBe("9.480");
        expect(state.lines).toHaveLength(2);
        expect(isKeetaOrderPush(makeKeetaOrderPush())).toBe(true);
    });

    it("change only the field a test overrides", () => {
        const base = makeKeetaOrderState();

        const overridden = makeKeetaOrderState({ riderName: "Ali" });

        expect(overridden).toEqual({ ...base, riderName: "Ali" });
    });

    it("build a line that carries a note and a picks list, and let a test empty either", () => {
        const line = makeKeetaOrderLine();

        expect(line.note).not.toBeNull();
        expect(line.comboItems).toEqual([]);
        expect(makeKeetaOrderLine({ note: null }).note).toBeNull();
    });

    it("build an action result for an accepted order, which has no lines to show", () => {
        const result = makeKeetaActionResult();

        expect(result.outcome).toBe("DONE");
        expect(result.state?.state).toBe("ACCEPTED");
        expect(result.state?.lines).toBeNull();
        expect(result.orderId).toBe(makeKeetaOrderState().orderId);
    });

    it("give each call its own objects, so one test cannot change another's", () => {
        const first = makeKeetaOrderState();
        const second = makeKeetaOrderState();

        expect(first).not.toBe(second);
        expect(first.lines).not.toBe(second.lines);
    });
});

describe("makeKeetaOrderFeed", () => {
    it("is on, holds the orders it is given, and finds them by our order id as a number or as text", () => {
        const waiting = makeKeetaOrderState({ orderId: 42 });

        const feed = makeKeetaOrderFeed({ newOrders: [waiting] });

        expect(feed.enabled).toBe(true);
        expect(feed.newOrders).toEqual([waiting]);
        expect(feed.stateForOrder(42)).toBe(waiting);
        expect(feed.stateForOrder("42")).toBe(waiting);
        expect(feed.isOpenApiOrder(42)).toBe(true);
        expect(feed.isOpenApiOrder("43")).toBe(false);
    });

    it("holds no order by default", () => {
        const feed = makeKeetaOrderFeed();

        expect(feed.newOrders).toEqual([]);
        expect(feed.stateForOrder(42)).toBeUndefined();
        expect(feed.isOpenApiOrder(42)).toBe(false);
    });

    it("hands out applyState and onPush as mocks a test can assert on, and an onPush that returns an unsubscribe", () => {
        const feed = makeKeetaOrderFeed();
        const state = makeKeetaOrderState();

        feed.applyState(state);
        const unsubscribe = feed.onPush(jest.fn());

        expect(jest.mocked(feed.applyState)).toHaveBeenCalledWith(state);
        expect(jest.mocked(feed.onPush)).toHaveBeenCalledTimes(1);
        expect(() => unsubscribe()).not.toThrow();
    });

    it("lets a test override any member", () => {
        const feed = makeKeetaOrderFeed({ enabled: false });

        expect(feed.enabled).toBe(false);
    });
});

describe("makeKeetaPushEmitter", () => {
    function listener(): ReturnType<typeof jest.fn<void, [KeetaOrderPushTO]>> {
        return jest.fn<void, [KeetaOrderPushTO]>();
    }

    it("gives a push to every listener, in the order they registered", () => {
        const emitter = makeKeetaPushEmitter();
        const calls: string[] = [];
        emitter.onPush(() => calls.push("first"));
        emitter.onPush(() => calls.push("second"));

        emitter.emit(makeKeetaOrderPush());

        expect(calls).toEqual(["first", "second"]);
    });

    it("gives a listener the push itself", () => {
        const emitter = makeKeetaPushEmitter();
        const registered = listener();
        emitter.onPush(registered);
        const push = makeKeetaOrderPush({ event: "REFUND" });

        emitter.emit(push);

        expect(registered).toHaveBeenCalledTimes(1);
        expect(registered).toHaveBeenCalledWith(push);
    });

    it("stops giving pushes to a listener that unsubscribed, and only that one", () => {
        const emitter = makeKeetaPushEmitter();
        const kept = listener();
        const removed = listener();
        emitter.onPush(kept);
        const unsubscribe = emitter.onPush(removed);

        unsubscribe();
        emitter.emit(makeKeetaOrderPush());

        expect(kept).toHaveBeenCalledTimes(1);
        expect(removed).not.toHaveBeenCalled();
    });

    it("does not fail on a second unsubscribe of the same listener", () => {
        const emitter = makeKeetaPushEmitter();
        const unsubscribe = emitter.onPush(listener());

        unsubscribe();

        expect(() => unsubscribe()).not.toThrow();
    });

    it("does not call a listener that an earlier listener unsubscribed during the same push, as the feed does not", () => {
        const emitter = makeKeetaPushEmitter();
        const second = listener();
        let unsubscribeSecond: () => void = () => undefined;
        emitter.onPush(() => unsubscribeSecond());
        unsubscribeSecond = emitter.onPush(second);

        emitter.emit(makeKeetaOrderPush());

        expect(second).not.toHaveBeenCalled();
    });

    it("gives the same listener a push each time it is emitted", () => {
        const emitter = makeKeetaPushEmitter();
        const registered = listener();
        emitter.onPush(registered);

        emitter.emit(makeKeetaOrderPush({ event: "INGESTED" }));
        emitter.emit(makeKeetaOrderPush({ event: "ACCEPTED" }));

        expect(registered.mock.calls.map(([push]) => push.event)).toEqual(["INGESTED", "ACCEPTED"]);
    });
});
