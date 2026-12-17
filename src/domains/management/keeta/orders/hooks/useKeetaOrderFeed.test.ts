import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { renderHook, act } from "@testing-library/react";
import type { RenderHookResult } from "@testing-library/react";
import type { StompHeaders, StompSubscription, IMessage } from "@stomp/stompjs";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/socket.ts
jest.mock("../../../../../shared/api/socket");
// Factoryless jest.mock() — an automock of the API module; KeetaApiError comes from the types module
jest.mock("../../../../../shared/api/keetaOrders");

import { connectSocket, socket } from "../../../../../shared/api/socket";
import { fetchKeetaOrders } from "../../../../../shared/api/keetaOrders";
import { logger } from "../../../../../shared/utils/logger";
import { KeetaApiError } from "../../types";
import { makeKeetaOrderPush, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type { KeetaOrderFeed, KeetaOrderPushTO, KeetaOrderStateTO } from "../types";
import { useKeetaOrderFeed } from "./useKeetaOrderFeed";

const mockConnectSocket = jest.mocked(connectSocket);
const mockSubscribe = jest.mocked(socket.subscribe);
const mockPublish = jest.mocked(socket.publish);
const mockFetchOrders = jest.mocked(fetchKeetaOrders);

const TOPIC = "/topic/branch-1/keeta-orders";

type FeedView = RenderHookResult<KeetaOrderFeed, { branchId: string | null }>;

interface ShownOrders {
    state: KeetaOrderStateTO | undefined;
    newOrders: KeetaOrderStateTO[];
}

function makeSub(id: string): StompSubscription {
    return {
        id,
        unsubscribe: jest.fn<void, [StompHeaders?]>(),
    };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void } {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });
    return { promise, resolve, reject };
}

/** Three orders, as the backend would list or push them; ids and arrival times differ, the rest is the fixture's. */
function order(orderViewId: string, orderId: number | null, overrides: Partial<KeetaOrderStateTO> = {}): KeetaOrderStateTO {
    return makeKeetaOrderState({ orderViewId, orderId, orderNo: 1, receivedAt: "2026-10-23T12:00:06", ...overrides });
}

const FIRST = "756823555550001";
const SECOND = "756823555550002";
const THIRD = "756823555550003";

describe("useKeetaOrderFeed", () => {
    let handlers: Record<string, (msg: IMessage) => void>;
    let subscriptions: StompSubscription[];
    let unregister: ReturnType<typeof jest.fn<void, []>>;
    let connect: () => void;

    /** The socket is already up: the connect callback runs as soon as it is registered. */
    function connectAtOnce(): void {
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            connect = onConnect;
            onConnect();
            return unregister;
        });
    }

    /** The socket is not up yet: the test decides when the callback runs, and how often. */
    function connectWhenTold(): void {
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            connect = onConnect;
            return unregister;
        });
    }

    async function renderFeed(initialBranch: string | null = "branch-1"): Promise<FeedView> {
        let view!: FeedView;
        await act(async () => {
            view = renderHook(({ branchId }: { branchId: string | null }) => useKeetaOrderFeed(branchId), {
                initialProps: { branchId: initialBranch },
            });
        });
        return view;
    }

    /** Renders a feed, lets `steps` change it, and reads what it shows of order 11 and of the New ones. */
    async function ordersAfter(steps: (view: FeedView) => void): Promise<ShownOrders> {
        const view = await renderFeed();
        steps(view);
        const shown: ShownOrders = { state: view.result.current.stateForOrder(11), newOrders: view.result.current.newOrders };
        view.unmount();
        return shown;
    }

    /** Delivers a frame the way the socket does: only the body is read. */
    function sendFrame(push: unknown, topic: string = TOPIC): void {
        act(() => {
            // The feed reads `body` and nothing else of an IMessage; a whole STOMP message would test the library.
            handlers[topic]({ body: typeof push === "string" ? push : JSON.stringify(push) } as unknown as IMessage);
        });
    }

    function frame(event: KeetaOrderPushTO["event"], state: KeetaOrderStateTO): KeetaOrderPushTO {
        return makeKeetaOrderPush({ event, state });
    }

    beforeEach(() => {
        handlers = {};
        subscriptions = [];
        unregister = jest.fn<void, []>();
        connectAtOnce();
        mockSubscribe.mockImplementation((destination: string, callback: (msg: IMessage) => void) => {
            handlers[destination] = callback;
            const subscription = makeSub(destination);
            subscriptions.push(subscription);
            return subscription;
        });
        mockFetchOrders.mockResolvedValue([]);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe("without a branch", () => {
        it("makes no request, no subscription and no registration with the socket", async () => {
            const view = await renderFeed(null);

            expect(mockFetchOrders).not.toHaveBeenCalled();
            expect(mockConnectSocket).not.toHaveBeenCalled();
            expect(mockSubscribe).not.toHaveBeenCalled();
            expect(view.result.current.enabled).toBeNull();
            expect(view.result.current.newOrders).toEqual([]);
            expect(view.result.current.isOpenApiOrder(1)).toBe(false);
            expect(view.result.current.stateForOrder(1)).toBeUndefined();
        });

        it("still hands out an applyState that changes nothing, and an onPush that returns an unsubscribe", async () => {
            const view = await renderFeed(null);

            act(() => view.result.current.applyState(order(FIRST, 1)));
            const unsubscribe = view.result.current.onPush(jest.fn());

            expect(view.result.current.newOrders).toEqual([]);
            expect(() => unsubscribe()).not.toThrow();
        });
    });

    describe("hydrating", () => {
        it("lists the branch's orders on mount: the New ones are newOrders, all of them are known by order id", async () => {
            const waiting = order(FIRST, 11);
            const accepted = order(SECOND, 12, { state: "ACCEPTED", lines: null });
            mockFetchOrders.mockResolvedValue([waiting, accepted]);

            const view = await renderFeed();

            expect(mockFetchOrders).toHaveBeenCalledWith("branch-1");
            expect(view.result.current.enabled).toBe(true);
            expect(view.result.current.newOrders).toEqual([waiting]);
            expect(view.result.current.stateForOrder(12)).toEqual(accepted);
            expect(view.result.current.stateForOrder(11)).toEqual(waiting);
        });

        it("does not know whether the integration is on until the first list answers", async () => {
            const pending = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValue(pending.promise);

            const view = await renderFeed();

            expect(view.result.current.enabled).toBeNull();
            await act(async () => pending.resolve([]));
            expect(view.result.current.enabled).toBe(true);
        });

        it("reads a 409 as the integration being off: nothing to show, and no error anywhere", async () => {
            mockFetchOrders.mockRejectedValue(new KeetaApiError("The Keeta integration is switched off", 409));
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);

            const view = await renderFeed();

            expect(view.result.current.enabled).toBe(false);
            expect(view.result.current.newOrders).toEqual([]);
            expect(view.result.current.isOpenApiOrder(11)).toBe(false);
            expect(warn).not.toHaveBeenCalled();
        });

        it("empties what it held when a later list answers 409", async () => {
            mockFetchOrders.mockResolvedValueOnce([order(FIRST, 11)]);
            const view = await renderFeed();
            expect(view.result.current.newOrders).toHaveLength(1);

            mockFetchOrders.mockRejectedValueOnce(new KeetaApiError("The Keeta integration is switched off", 409));
            await act(async () => connect());

            expect(view.result.current.enabled).toBe(false);
            expect(view.result.current.newOrders).toEqual([]);
        });

        it("turns on when a later list answers after an earlier one said the integration was off", async () => {
            mockFetchOrders.mockRejectedValueOnce(new KeetaApiError("The Keeta integration is switched off", 409));
            const view = await renderFeed();
            expect(view.result.current.enabled).toBe(false);
            mockFetchOrders.mockResolvedValueOnce([order(FIRST, 11)]);

            await act(async () => connect());

            expect(view.result.current.enabled).toBe(true);
            expect(view.result.current.newOrders).toHaveLength(1);
        });

        it("keeps what it held, and says so in the log, when the list fails for any other reason", async () => {
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            mockFetchOrders.mockResolvedValueOnce([order(FIRST, 11)]);
            const view = await renderFeed();

            mockFetchOrders.mockRejectedValueOnce(new KeetaApiError("Bad gateway", 502));
            await act(async () => connect());

            expect(view.result.current.enabled).toBe(true);
            expect(view.result.current.newOrders).toHaveLength(1);
            expect(warn).toHaveBeenCalledTimes(1);
        });

        it("stays unknown, not off, when the first list fails for a reason other than 409", async () => {
            jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            mockFetchOrders.mockRejectedValue(new Error("Failed to fetch"));

            const view = await renderFeed();

            expect(view.result.current.enabled).toBeNull();
            expect(view.result.current.newOrders).toEqual([]);
        });

        it("lists New orders oldest first, by arrival and then by Keeta's id", async () => {
            const late = order(FIRST, 11, { receivedAt: "2026-10-23T12:10:00" });
            const sameTimeHigherId = order(THIRD, 13, { receivedAt: "2026-10-23T12:00:06" });
            const sameTimeLowerId = order(SECOND, 12, { receivedAt: "2026-10-23T12:00:06" });
            const shortId = order("75682355555001", 14, { receivedAt: "2026-10-23T12:00:06" });
            mockFetchOrders.mockResolvedValue([late, sameTimeHigherId, sameTimeLowerId, shortId]);

            const view = await renderFeed();

            expect(view.result.current.newOrders.map(state => state.orderViewId)).toEqual([
                "75682355555001",
                SECOND,
                THIRD,
                FIRST,
            ]);
        });
    });

    describe("the socket", () => {
        it("subscribes to the branch's keeta-orders topic only inside the connect callback", async () => {
            connectWhenTold();

            await renderFeed();
            expect(mockConnectSocket).toHaveBeenCalledTimes(1);
            expect(mockSubscribe).not.toHaveBeenCalled();

            act(() => connect());

            expect(mockSubscribe).toHaveBeenCalledTimes(1);
            expect(mockSubscribe).toHaveBeenCalledWith(TOPIC, expect.any(Function));
        });

        it("lists the orders once when the socket connects for the first time, not a second time", async () => {
            connectWhenTold();
            await renderFeed();

            await act(async () => connect());

            expect(mockFetchOrders).toHaveBeenCalledTimes(1);
        });

        it("subscribes again and then lists again on a reconnect, dropping the dead subscription", async () => {
            connectWhenTold();
            await renderFeed();
            await act(async () => connect());

            await act(async () => connect());

            expect(subscriptions).toHaveLength(2);
            expect(subscriptions[0].unsubscribe).toHaveBeenCalledTimes(1);
            expect(mockFetchOrders).toHaveBeenCalledTimes(2);
            const resubscribed = mockSubscribe.mock.invocationCallOrder[1];
            const relisted = mockFetchOrders.mock.invocationCallOrder[1];
            expect(resubscribed).toBeLessThan(relisted);
        });

        it("unsubscribes every handle and leaves the socket's registry on unmount", async () => {
            connectWhenTold();
            const view = await renderFeed();
            await act(async () => connect());
            await act(async () => connect());

            view.unmount();

            subscriptions.forEach(subscription => expect(subscription.unsubscribe).toHaveBeenCalledTimes(1));
            expect(unregister).toHaveBeenCalledTimes(1);
        });

        it("ignores a connect that happens after unmount", async () => {
            connectWhenTold();
            const view = await renderFeed();
            view.unmount();

            act(() => connect());

            expect(mockSubscribe).not.toHaveBeenCalled();
            expect(mockFetchOrders).toHaveBeenCalledTimes(1);
        });

        it("publishes no ack: the topic has no retry behind it, and an ack by order id would cancel another topic's retry", async () => {
            await renderFeed();

            sendFrame(frame("INGESTED", order(FIRST, 11)));

            expect(mockPublish).not.toHaveBeenCalled();
        });
    });

    describe("pushes", () => {
        it("adds an ingested order to newOrders, and tells the feed the integration is on", async () => {
            const pending = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValue(pending.promise);
            const view = await renderFeed();
            const ingested = order(FIRST, 11);

            sendFrame(frame("INGESTED", ingested));

            expect(view.result.current.enabled).toBe(true);
            expect(view.result.current.newOrders).toEqual([ingested]);
        });

        it("takes an accepted order out of newOrders but keeps it known by order id, with where it stands", async () => {
            const view = await renderFeed();
            sendFrame(frame("INGESTED", order(FIRST, 11)));
            const accepted = order(FIRST, 11, { state: "ACCEPTED", lines: null, acceptedBy: "sara" });

            sendFrame(frame("ACCEPTED", accepted));

            expect(view.result.current.newOrders).toEqual([]);
            expect(view.result.current.stateForOrder(11)).toEqual(accepted);
            expect(view.result.current.isOpenApiOrder(11)).toBe(true);
        });

        it("moves an accepted order on to the rider's state", async () => {
            const view = await renderFeed();
            sendFrame(frame("ACCEPTED", order(FIRST, 11, { state: "ACCEPTED", lines: null })));
            const pickedUp = order(FIRST, 11, { state: "PICKED_UP", lines: null, riderStatus: 30 });

            sendFrame(frame("RIDER", pickedUp));

            expect(view.result.current.stateForOrder(11)).toEqual(pickedUp);
        });

        it.each(["REJECTED", "CANCELLED", "DELIVERED"] as const)(
            "forgets an order that became %s, and calls it Keeta's no more even though its order id is gone",
            async finished => {
                const view = await renderFeed();
                sendFrame(frame("INGESTED", order(FIRST, 11)));

                sendFrame(frame("REJECTED", order(FIRST, null, { state: finished, lines: null })));

                expect(view.result.current.newOrders).toEqual([]);
                expect(view.result.current.stateForOrder(11)).toBeUndefined();
                expect(view.result.current.isOpenApiOrder(11)).toBe(false);
            }
        );

        it("ignores a New frame that arrives after the order was rejected", async () => {
            const view = await renderFeed();
            sendFrame(frame("REJECTED", order(FIRST, null, { state: "REJECTED", lines: null })));

            sendFrame(frame("INGESTED", order(FIRST, 11)));

            expect(view.result.current.newOrders).toEqual([]);
            expect(view.result.current.isOpenApiOrder(11)).toBe(false);
        });

        it("ignores a stale New frame that arrives after the order was accepted", async () => {
            const view = await renderFeed();
            const accepted = order(FIRST, 11, { state: "ACCEPTED", lines: null });
            sendFrame(frame("ACCEPTED", accepted));

            sendFrame(frame("INGESTED", order(FIRST, 11)));

            expect(view.result.current.newOrders).toEqual([]);
            expect(view.result.current.stateForOrder(11)).toEqual(accepted);
        });

        it("hands out the same object, not a new one, for a valid frame that changes nothing", async () => {
            const view = await renderFeed();
            sendFrame(frame("ACCEPTED", order(FIRST, 11, { state: "ACCEPTED", lines: null })));
            const settled = view.result.current;

            sendFrame(frame("INGESTED", order(FIRST, 11)));

            expect(view.result.current).toBe(settled);
        });

        it("ignores an accepted frame that arrives after the order was picked up", async () => {
            const view = await renderFeed();
            const pickedUp = order(FIRST, 11, { state: "PICKED_UP", lines: null });
            sendFrame(frame("RIDER", pickedUp));

            sendFrame(frame("ACCEPTED", order(FIRST, 11, { state: "ACCEPTED", lines: null })));

            expect(view.result.current.stateForOrder(11)).toEqual(pickedUp);
        });

        it("stores a newer frame of the same state, such as a failed accept that sets the pending action", async () => {
            const view = await renderFeed();
            sendFrame(frame("INGESTED", order(FIRST, 11)));
            const retrying = order(FIRST, 11, { pendingAction: "CONFIRM" });

            sendFrame(frame("ACCEPT_FAILED", retrying));

            expect(view.result.current.newOrders).toEqual([retrying]);
        });

        it("drops a message that is not JSON, and one that is JSON but not a push, with a warning", async () => {
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            const view = await renderFeed();
            const before = view.result.current;

            sendFrame("this is not json");
            sendFrame({ event: "SOMETHING_NEW", message: null, state: order(FIRST, 11) });
            sendFrame({ event: "INGESTED", message: null });

            expect(warn).toHaveBeenCalledTimes(3);
            expect(view.result.current).toBe(before);
            expect(view.result.current.newOrders).toEqual([]);
        });

        it("keeps the customer's words out of the warning for a message it drops", async () => {
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            await renderFeed();

            sendFrame({ event: "SOMETHING_NEW", message: null, state: order(FIRST, 11) });

            expect(JSON.stringify(warn.mock.calls)).not.toContain("شرائح");
        });
    });

    describe("listeners", () => {
        it("gives every frame to every listener, in the order they registered, and the frame is the push itself", async () => {
            const view = await renderFeed();
            const calls: string[] = [];
            view.result.current.onPush(push => calls.push(`first:${push.event}`));
            view.result.current.onPush(push => calls.push(`second:${push.event}`));
            const push = frame("INGESTED", order(FIRST, 11));

            sendFrame(push);

            expect(calls).toEqual(["first:INGESTED", "second:INGESTED"]);
        });

        it("hands a listener the push as it was parsed", async () => {
            const view = await renderFeed();
            const listener = jest.fn<void, [KeetaOrderPushTO]>();
            view.result.current.onPush(listener);
            const push = frame("ACCEPTED", order(FIRST, 11, { state: "ACCEPTED", lines: null }));

            sendFrame(push);

            expect(listener).toHaveBeenCalledTimes(1);
            expect(listener).toHaveBeenCalledWith(push);
        });

        it("goes on to the next listener, and logs, when one throws", async () => {
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            const view = await renderFeed();
            const next = jest.fn<void, [KeetaOrderPushTO]>();
            view.result.current.onPush(() => {
                throw new Error("listener failed");
            });
            view.result.current.onPush(next);

            sendFrame(frame("INGESTED", order(FIRST, 11)));

            expect(next).toHaveBeenCalledTimes(1);
            expect(warn).toHaveBeenCalledTimes(1);
        });

        it("stops giving frames to a listener that unsubscribed, and only that one", async () => {
            const view = await renderFeed();
            const kept = jest.fn<void, [KeetaOrderPushTO]>();
            const removed = jest.fn<void, [KeetaOrderPushTO]>();
            view.result.current.onPush(kept);
            const unsubscribe = view.result.current.onPush(removed);

            unsubscribe();
            sendFrame(frame("INGESTED", order(FIRST, 11)));

            expect(kept).toHaveBeenCalledTimes(1);
            expect(removed).not.toHaveBeenCalled();
        });

        it("does not call a listener that an earlier listener unsubscribed during the same frame", async () => {
            const view = await renderFeed();
            const second = jest.fn<void, [KeetaOrderPushTO]>();
            let unsubscribeSecond: () => void = () => undefined;
            view.result.current.onPush(() => unsubscribeSecond());
            unsubscribeSecond = view.result.current.onPush(second);

            sendFrame(frame("INGESTED", order(FIRST, 11)));

            expect(second).not.toHaveBeenCalled();
        });

        it("gives a frame to its listeners only after the frame was stored: what a listener applies in answer is the newer state", async () => {
            const view = await renderFeed();
            const fromTheFrame = order(FIRST, 11, { pendingAction: "CONFIRM" });
            const fromTheListener = order(FIRST, 11, { acceptedBy: "listener" });
            view.result.current.onPush(() => view.result.current.applyState(fromTheListener));

            sendFrame(frame("ACCEPT_FAILED", fromTheFrame));

            expect(view.result.current.stateForOrder(11)).toEqual(fromTheListener);
        });

        it("keeps a listener across a change of branch: it stays registered until its own unsubscribe", async () => {
            const view = await renderFeed("branch-1");
            const listener = jest.fn<void, [KeetaOrderPushTO]>();
            view.result.current.onPush(listener);

            await act(async () => view.rerender({ branchId: "branch-2" }));
            sendFrame(frame("INGESTED", order(FIRST, 11)), "/topic/branch-2/keeta-orders");

            expect(listener).toHaveBeenCalledTimes(1);
        });
    });

    describe("applyState", () => {
        it("applies a state the way a push is applied, and calls no listener", async () => {
            const view = await renderFeed();
            const listener = jest.fn<void, [KeetaOrderPushTO]>();
            view.result.current.onPush(listener);
            const accepted = order(FIRST, 11, { state: "ACCEPTED", lines: null });

            act(() => view.result.current.applyState(accepted));

            expect(view.result.current.stateForOrder(11)).toEqual(accepted);
            expect(listener).not.toHaveBeenCalled();
        });

        it("gives the same map whether the answer comes before or after the push", async () => {
            const accepted = order(FIRST, 11, { state: "ACCEPTED", lines: null });

            const afterAnswerThenPush = await ordersAfter(view => {
                act(() => view.result.current.applyState(accepted));
                sendFrame(frame("ACCEPTED", accepted));
            });
            handlers = {};
            const afterPushThenAnswer = await ordersAfter(view => {
                sendFrame(frame("ACCEPTED", accepted));
                act(() => view.result.current.applyState(accepted));
            });

            expect(afterPushThenAnswer.state).toEqual(afterAnswerThenPush.state);
            expect(afterPushThenAnswer.state).toEqual(accepted);
            expect(afterPushThenAnswer.newOrders).toEqual(afterAnswerThenPush.newOrders);
            expect(afterPushThenAnswer.newOrders).toEqual([]);
        });

        it("forgets a rejected order, and then ignores a New state for it", async () => {
            const view = await renderFeed();
            act(() => view.result.current.applyState(order(FIRST, 11)));

            act(() => view.result.current.applyState(order(FIRST, null, { state: "REJECTED", lines: null })));
            act(() => view.result.current.applyState(order(FIRST, 11)));

            expect(view.result.current.newOrders).toEqual([]);
        });

        it("ignores a New state for an order that is already accepted", async () => {
            const view = await renderFeed();
            const accepted = order(FIRST, 11, { state: "ACCEPTED", lines: null });
            act(() => view.result.current.applyState(accepted));

            act(() => view.result.current.applyState(order(FIRST, 11)));

            expect(view.result.current.stateForOrder(11)).toEqual(accepted);
        });
    });

    describe("a list that is answered while frames arrive", () => {
        it("keeps an order that a frame ingested while the list was pending", async () => {
            const pending = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValue(pending.promise);
            const view = await renderFeed();
            sendFrame(frame("INGESTED", order(SECOND, 12)));

            await act(async () => pending.resolve([order(FIRST, 11)]));

            expect(view.result.current.newOrders.map(state => state.orderViewId)).toEqual([FIRST, SECOND]);
        });

        it("keeps a frame's state over a listed state that is older, whether or not the list names the order", async () => {
            const pending = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValue(pending.promise);
            const view = await renderFeed();
            const accepted = order(FIRST, 11, { state: "ACCEPTED", lines: null });
            sendFrame(frame("ACCEPTED", accepted));

            await act(async () => pending.resolve([order(FIRST, 11)]));

            expect(view.result.current.newOrders).toEqual([]);
            expect(view.result.current.stateForOrder(11)).toEqual(accepted);
        });

        it("leaves out a listed order that was finished while the list was pending", async () => {
            const pending = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValue(pending.promise);
            const view = await renderFeed();
            sendFrame(frame("REJECTED", order(FIRST, null, { state: "REJECTED", lines: null })));

            await act(async () => pending.resolve([order(FIRST, 11), order(SECOND, 12)]));

            expect(view.result.current.newOrders.map(state => state.orderViewId)).toEqual([SECOND]);
        });

        it("keeps a state that applyState stored while the list was pending", async () => {
            const pending = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValue(pending.promise);
            const view = await renderFeed();
            const accepted = order(FIRST, 11, { state: "ACCEPTED", lines: null });
            act(() => view.result.current.applyState(accepted));

            await act(async () => pending.resolve([order(FIRST, 11)]));

            expect(view.result.current.stateForOrder(11)).toEqual(accepted);
        });

        it("drops an order held that no frame touched since and the reconnect list no longer names", async () => {
            mockFetchOrders.mockResolvedValueOnce([order(FIRST, 11), order(SECOND, 12)]);
            const view = await renderFeed();
            mockFetchOrders.mockResolvedValueOnce([order(SECOND, 12)]);

            await act(async () => connect());

            expect(view.result.current.newOrders.map(state => state.orderViewId)).toEqual([SECOND]);
        });

        it("keeps an order that was ingested while the reconnect list was pending", async () => {
            const view = await renderFeed();
            const pending = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValueOnce(pending.promise);
            await act(async () => connect());
            sendFrame(frame("INGESTED", order(THIRD, 13)));

            await act(async () => pending.resolve([]));

            expect(view.result.current.newOrders.map(state => state.orderViewId)).toEqual([THIRD]);
        });

        it("keeps a finished order out of every later list, which may still be stale", async () => {
            const view = await renderFeed();
            sendFrame(frame("CANCELLED", order(FIRST, null, { state: "CANCELLED", lines: null })));
            mockFetchOrders.mockResolvedValueOnce([order(FIRST, 11)]);

            await act(async () => connect());

            expect(view.result.current.newOrders).toEqual([]);
        });
    });

    describe("changing branch and unmounting", () => {
        it("starts over for the new branch: nothing of the old one is read, and the new topic is followed", async () => {
            mockFetchOrders.mockResolvedValueOnce([order(FIRST, 11)]);
            const view = await renderFeed("branch-1");
            expect(view.result.current.newOrders).toHaveLength(1);
            const pending = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValueOnce(pending.promise);

            await act(async () => view.rerender({ branchId: "branch-2" }));

            expect(view.result.current.enabled).toBeNull();
            expect(view.result.current.newOrders).toEqual([]);
            expect(view.result.current.isOpenApiOrder(11)).toBe(false);
            expect(mockFetchOrders).toHaveBeenLastCalledWith("branch-2");
            expect(mockSubscribe).toHaveBeenLastCalledWith("/topic/branch-2/keeta-orders", expect.any(Function));
            expect(subscriptions[0].unsubscribe).toHaveBeenCalledTimes(1);
            expect(unregister).toHaveBeenCalledTimes(1);
        });

        it("drops the answer of a list asked for the previous branch", async () => {
            const stale = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValueOnce(stale.promise);
            const view = await renderFeed("branch-1");
            mockFetchOrders.mockResolvedValueOnce([order(SECOND, 12)]);
            await act(async () => view.rerender({ branchId: "branch-2" }));

            await act(async () => stale.resolve([order(FIRST, 11)]));

            expect(view.result.current.newOrders.map(state => state.orderViewId)).toEqual([SECOND]);
        });

        it("drops a 409 answered for the previous branch", async () => {
            const stale = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValueOnce(stale.promise);
            const view = await renderFeed("branch-1");
            mockFetchOrders.mockResolvedValueOnce([order(SECOND, 12)]);
            await act(async () => view.rerender({ branchId: "branch-2" }));

            await act(async () => stale.reject(new KeetaApiError("The Keeta integration is switched off", 409)));

            expect(view.result.current.enabled).toBe(true);
            expect(view.result.current.newOrders).toHaveLength(1);
        });

        it("lets a list that is answered after unmount go by: nothing is applied and nothing fails", async () => {
            const pending = deferred<KeetaOrderStateTO[]>();
            mockFetchOrders.mockReturnValue(pending.promise);
            const view = await renderFeed();
            const { applyState } = view.result.current;
            view.unmount();

            await expect(act(async () => pending.resolve([order(FIRST, 11)]))).resolves.toBeUndefined();
            expect(() => applyState(order(FIRST, 11))).not.toThrow();
        });

        it("drops a frame that arrives after unmount", async () => {
            const view = await renderFeed();
            const listener = jest.fn<void, [KeetaOrderPushTO]>();
            view.result.current.onPush(listener);
            view.unmount();

            sendFrame(frame("INGESTED", order(FIRST, 11)));

            expect(listener).not.toHaveBeenCalled();
        });

        it("goes quiet when the branch goes away", async () => {
            const view = await renderFeed("branch-1");
            mockFetchOrders.mockClear();

            await act(async () => view.rerender({ branchId: null }));

            expect(view.result.current.newOrders).toEqual([]);
            expect(view.result.current.enabled).toBeNull();
            expect(mockFetchOrders).not.toHaveBeenCalled();
            expect(subscriptions[0].unsubscribe).toHaveBeenCalledTimes(1);
        });
    });

    describe("what it hands out", () => {
        it("matches an order by its id whether it is given as text or as a number", async () => {
            mockFetchOrders.mockResolvedValue([order(FIRST, 11)]);
            const view = await renderFeed();

            expect(view.result.current.isOpenApiOrder(11)).toBe(true);
            expect(view.result.current.isOpenApiOrder("11")).toBe(true);
            expect(view.result.current.stateForOrder("11")?.orderViewId).toBe(FIRST);
            expect(view.result.current.isOpenApiOrder(12)).toBe(false);
            expect(view.result.current.isOpenApiOrder("not an id")).toBe(false);
        });

        it("keeps the same object across renders, and a new one only when the orders or the flag change", async () => {
            mockFetchOrders.mockResolvedValue([order(FIRST, 11)]);
            const view = await renderFeed();
            const settled = view.result.current;

            view.rerender({ branchId: "branch-1" });
            expect(view.result.current).toBe(settled);

            sendFrame(frame("INGESTED", order(SECOND, 12)));
            expect(view.result.current).not.toBe(settled);
        });

        it("never changes applyState or onPush", async () => {
            const view = await renderFeed();
            const { applyState, onPush } = view.result.current;

            sendFrame(frame("INGESTED", order(FIRST, 11)));
            await act(async () => view.rerender({ branchId: "branch-2" }));

            expect(view.result.current.applyState).toBe(applyState);
            expect(view.result.current.onPush).toBe(onPush);
        });
    });
});
