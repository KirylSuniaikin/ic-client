import { describe, it, expect } from "@jest/globals";
import { KEETA_ORDER_PUSH_EVENTS, KEETA_ORDER_STATES, isKeetaOrderPush } from "./types";
import { makeKeetaOrderPush, makeKeetaOrderState } from "./keetaOrderFixtures.testutil";

describe("isKeetaOrderPush", () => {
    it("accepts a frame the backend would send", () => {
        expect(isKeetaOrderPush(makeKeetaOrderPush())).toBe(true);
    });

    it.each(KEETA_ORDER_PUSH_EVENTS)("accepts the event %s", event => {
        expect(isKeetaOrderPush(makeKeetaOrderPush({ event }))).toBe(true);
    });

    it.each(KEETA_ORDER_STATES)("accepts the state %s", state => {
        expect(isKeetaOrderPush(makeKeetaOrderPush({ state: makeKeetaOrderState({ state }) }))).toBe(true);
    });

    it("accepts a frame whose message is null", () => {
        expect(isKeetaOrderPush(makeKeetaOrderPush({ message: null }))).toBe(true);
    });

    it("refuses an event it does not know", () => {
        expect(isKeetaOrderPush({ ...makeKeetaOrderPush(), event: "SOMETHING_NEW" })).toBe(false);
    });

    it("refuses a frame with no event", () => {
        const { event: _event, ...withoutEvent } = makeKeetaOrderPush();

        expect(isKeetaOrderPush(withoutEvent)).toBe(false);
    });

    it("refuses a frame with no state", () => {
        const { state: _state, ...withoutState } = makeKeetaOrderPush();

        expect(isKeetaOrderPush(withoutState)).toBe(false);
    });

    it("refuses a state that is not an object", () => {
        expect(isKeetaOrderPush({ ...makeKeetaOrderPush(), state: "NEW" })).toBe(false);
        expect(isKeetaOrderPush({ ...makeKeetaOrderPush(), state: null })).toBe(false);
        expect(isKeetaOrderPush({ ...makeKeetaOrderPush(), state: [] })).toBe(false);
    });

    it("refuses an order id that is a number: past 2^53 it would already have lost digits", () => {
        const push = makeKeetaOrderPush();

        expect(isKeetaOrderPush({ ...push, state: { ...push.state, orderViewId: 756823555550101 } })).toBe(false);
    });

    it("refuses a state it does not know", () => {
        const push = makeKeetaOrderPush();

        expect(isKeetaOrderPush({ ...push, state: { ...push.state, state: "TELEPORTED" } })).toBe(false);
    });

    it("refuses a message that is neither text nor null", () => {
        expect(isKeetaOrderPush({ ...makeKeetaOrderPush(), message: 42 })).toBe(false);
        expect(isKeetaOrderPush({ ...makeKeetaOrderPush(), message: undefined })).toBe(false);
    });

    it.each([null, undefined, "INGESTED", 7, [], true])("refuses %p", value => {
        expect(isKeetaOrderPush(value)).toBe(false);
    });
});
