import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { renderHook, act } from "@testing-library/react";
import type { RenderHookResult } from "@testing-library/react";
import type { StompHeaders, StompSubscription, IMessage } from "@stomp/stompjs";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/socket.ts
jest.mock("../../../../shared/api/socket");
// Factoryless jest.mock() — an automock of the API module; KeetaApiError comes from the types module
jest.mock("../../../../shared/api/keetaStore");

import { connectSocket, socket } from "../../../../shared/api/socket";
import { fetchKeetaShops } from "../../../../shared/api/keetaStore";
import { logger } from "../../../../shared/utils/logger";
import { makeStore } from "../keetaFixtures.testutil";
import { KeetaApiError } from "../types";
import type { KeetaStoreStatePushTO, KeetaStoreStateTO } from "../types";
import { isKeetaStoreStatePush, useKeetaStoreState } from "./useKeetaStoreState";
import type { UseKeetaStoreStateResult } from "./useKeetaStoreState";

const mockConnectSocket = jest.mocked(connectSocket);
const mockSubscribe = jest.mocked(socket.subscribe);
const mockFetchShops = jest.mocked(fetchKeetaShops);

const TOPIC = "/topic/branch-1/keeta-store-state";

type StoreHook = RenderHookResult<UseKeetaStoreStateResult, { branchId: string | null }>;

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

function shop(shopId: number, overrides: Partial<KeetaStoreStateTO> = {}): KeetaStoreStateTO {
    return makeStore({ shopId, shopName: `Shop ${shopId}`, ...overrides }).state;
}

function push(overrides: Partial<KeetaStoreStatePushTO> = {}): KeetaStoreStatePushTO {
    return { shopId: 101, keetaOpen: true, pausedByUs: false, pausedBy: null, platformOverride: false, at: null, ...overrides };
}

describe("useKeetaStoreState", () => {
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

    async function renderStore(initialBranch: string | null = "branch-1"): Promise<StoreHook> {
        let view!: StoreHook;
        await act(async () => {
            view = renderHook(({ branchId }: { branchId: string | null }) => useKeetaStoreState(branchId), {
                initialProps: { branchId: initialBranch },
            });
        });
        return view;
    }

    /** Delivers a frame the way the socket does (only the body is read), and lets the list it starts answer. */
    async function sendFrame(body: unknown, topic: string = TOPIC): Promise<void> {
        await act(async () => {
            // The hook reads `body` and nothing else of an IMessage; a whole STOMP message would test the library.
            handlers[topic]({ body: typeof body === "string" ? body : JSON.stringify(body) } as unknown as IMessage);
        });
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
        mockFetchShops.mockResolvedValue([]);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe("without a branch", () => {
        it("makes no request, no subscription and no registration with the socket", async () => {
            const view = await renderStore(null);

            expect(mockFetchShops).not.toHaveBeenCalled();
            expect(mockConnectSocket).not.toHaveBeenCalled();
            expect(mockSubscribe).not.toHaveBeenCalled();
            expect(view.result.current.shops).toEqual([]);
        });

        it("still hands out a replaceShop that changes nothing", async () => {
            const view = await renderStore(null);

            act(() => view.result.current.replaceShop(shop(101)));

            expect(view.result.current.shops).toEqual([]);
        });
    });

    describe("loading", () => {
        it("lists the branch's shops on mount", async () => {
            const seef = shop(101);
            const adliya = shop(202);
            mockFetchShops.mockResolvedValue([seef, adliya]);

            const view = await renderStore();

            expect(mockFetchShops).toHaveBeenCalledTimes(1);
            expect(mockFetchShops).toHaveBeenCalledWith("branch-1");
            expect(view.result.current.shops).toEqual([seef, adliya]);
        });

        it("shows no shops before the list answers", async () => {
            const pending = deferred<KeetaStoreStateTO[]>();
            mockFetchShops.mockReturnValue(pending.promise);

            const view = await renderStore();

            expect(view.result.current.shops).toEqual([]);
            await act(async () => pending.resolve([shop(101)]));
            expect(view.result.current.shops).toHaveLength(1);
        });

        it("has no shops to show when the list is empty, which is how an unmapped branch or the integration being off answers", async () => {
            mockFetchShops.mockResolvedValue([]);

            const view = await renderStore();

            expect(view.result.current.shops).toEqual([]);
        });

        it("has no shops to show when the list fails, and says so in the log", async () => {
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            mockFetchShops.mockRejectedValue(new KeetaApiError("Forbidden", 403));

            const view = await renderStore();

            expect(view.result.current.shops).toEqual([]);
            expect(warn).toHaveBeenCalledTimes(1);
        });

        it("empties the list when a later list fails, until a later one answers again", async () => {
            jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            connectWhenTold();
            mockFetchShops.mockResolvedValueOnce([shop(101)]);
            const view = await renderStore();
            await act(async () => connect());
            expect(view.result.current.shops).toHaveLength(1);

            mockFetchShops.mockRejectedValueOnce(new Error("Failed to fetch"));
            await act(async () => connect());
            expect(view.result.current.shops).toEqual([]);

            mockFetchShops.mockResolvedValueOnce([shop(101)]);
            await act(async () => connect());
            expect(view.result.current.shops).toHaveLength(1);
        });

        it("hands out the same object while nothing changes", async () => {
            mockFetchShops.mockResolvedValue([shop(101)]);
            const view = await renderStore();
            const settled = view.result.current;

            view.rerender({ branchId: "branch-1" });

            expect(view.result.current).toBe(settled);
        });
    });

    describe("the socket", () => {
        it("subscribes to the branch's keeta-store-state topic only inside the connect callback", async () => {
            connectWhenTold();

            await renderStore();
            expect(mockConnectSocket).toHaveBeenCalledTimes(1);
            expect(mockSubscribe).not.toHaveBeenCalled();

            act(() => connect());

            expect(mockSubscribe).toHaveBeenCalledTimes(1);
            expect(mockSubscribe).toHaveBeenCalledWith(TOPIC, expect.any(Function));
        });

        it("lists once when the socket connects for the first time, not a second time", async () => {
            connectWhenTold();
            await renderStore();

            await act(async () => connect());

            expect(mockFetchShops).toHaveBeenCalledTimes(1);
        });

        it("lists once when the socket is already up at mount", async () => {
            await renderStore();

            expect(mockSubscribe).toHaveBeenCalledTimes(1);
            expect(mockFetchShops).toHaveBeenCalledTimes(1);
        });

        it("subscribes again and then lists again on a reconnect, dropping the dead subscription", async () => {
            connectWhenTold();
            await renderStore();
            await act(async () => connect());

            await act(async () => connect());

            expect(subscriptions).toHaveLength(2);
            expect(subscriptions[0].unsubscribe).toHaveBeenCalledTimes(1);
            expect(mockFetchShops).toHaveBeenCalledTimes(2);
            const resubscribed = mockSubscribe.mock.invocationCallOrder[1];
            const relisted = mockFetchShops.mock.invocationCallOrder[1];
            expect(resubscribed).toBeLessThan(relisted);
        });

        it("shows what the list after a reconnect says", async () => {
            connectWhenTold();
            mockFetchShops.mockResolvedValueOnce([shop(101, { keetaOpen: true })]);
            const view = await renderStore();
            await act(async () => connect());
            const paused = shop(101, { pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-24T14:05:00" });
            mockFetchShops.mockResolvedValueOnce([paused]);

            await act(async () => connect());

            expect(view.result.current.shops).toEqual([paused]);
        });

        it("unsubscribes every handle and leaves the socket's registry on unmount", async () => {
            connectWhenTold();
            const view = await renderStore();
            await act(async () => connect());
            await act(async () => connect());

            view.unmount();

            subscriptions.forEach(subscription => expect(subscription.unsubscribe).toHaveBeenCalledTimes(1));
            expect(unregister).toHaveBeenCalledTimes(1);
        });

        it("ignores a connect that happens after unmount", async () => {
            connectWhenTold();
            const view = await renderStore();
            view.unmount();

            act(() => connect());

            expect(mockSubscribe).not.toHaveBeenCalled();
            expect(mockFetchShops).toHaveBeenCalledTimes(1);
        });

        it("publishes nothing to the socket", async () => {
            await renderStore();

            await sendFrame(push());

            expect(jest.mocked(socket.publish)).not.toHaveBeenCalled();
        });
    });

    describe("pushes", () => {
        it("lists again on a valid push, because the push carries no pausedAt, and shows what the list says", async () => {
            const view = await renderStore();
            const paused = shop(101, { pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-24T14:05:00" });
            mockFetchShops.mockResolvedValueOnce([paused]);

            await sendFrame(push({ pausedByUs: true, pausedBy: "amira" }));

            expect(mockFetchShops).toHaveBeenCalledTimes(2);
            expect(view.result.current.shops).toEqual([paused]);
        });

        it("lists again for a push of a shop it does not know", async () => {
            mockFetchShops.mockResolvedValue([shop(101)]);
            await renderStore();

            await sendFrame(push({ shopId: 999 }));

            expect(mockFetchShops).toHaveBeenCalledTimes(2);
        });

        it("accepts a push whose open state is not yet learned", async () => {
            await renderStore();

            await sendFrame(push({ keetaOpen: null }));

            expect(mockFetchShops).toHaveBeenCalledTimes(2);
        });

        it.each([
            ["a message that is not JSON", "not json"],
            ["JSON that is not an object", "[1,2]"],
            ["a push without a shop", { keetaOpen: true, pausedByUs: false, platformOverride: false }],
            ["a push with a shop that is not a number", { ...push(), shopId: "101" }],
            ["a push whose pausedByUs is not a boolean", { ...push(), pausedByUs: "yes" }],
            ["a push whose platformOverride is missing", { shopId: 101, keetaOpen: true, pausedByUs: false }],
            ["a push whose open state is neither a boolean nor null", { ...push(), keetaOpen: "open" }],
        ])("drops %s with a warning, and lists nothing", async (_name, body) => {
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            await renderStore();

            await sendFrame(body);

            expect(mockFetchShops).toHaveBeenCalledTimes(1);
            expect(warn).toHaveBeenCalledTimes(1);
        });

        it("ignores a push that arrives after unmount", async () => {
            const view = await renderStore();
            view.unmount();

            await sendFrame(push());

            expect(mockFetchShops).toHaveBeenCalledTimes(1);
        });
    });

    describe("answers that arrive late", () => {
        it("drops the answer of a list that was asked for before a newer one", async () => {
            const first = deferred<KeetaStoreStateTO[]>();
            mockFetchShops.mockReturnValueOnce(first.promise);
            const view = await renderStore();
            const fresh = shop(101, { pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-24T14:05:00" });
            mockFetchShops.mockResolvedValueOnce([fresh]);
            await sendFrame(push({ pausedByUs: true }));

            await act(async () => first.resolve([shop(101, { keetaOpen: true })]));

            expect(view.result.current.shops).toEqual([fresh]);
        });

        it("drops the answer of a list that fails after a newer one answered", async () => {
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            const first = deferred<KeetaStoreStateTO[]>();
            mockFetchShops.mockReturnValueOnce(first.promise);
            const view = await renderStore();
            const fresh = shop(101);
            mockFetchShops.mockResolvedValueOnce([fresh]);
            await sendFrame(push());

            await act(async () => first.reject(new Error("Failed to fetch")));

            expect(view.result.current.shops).toEqual([fresh]);
            expect(warn).not.toHaveBeenCalled();
        });

        it("drops an answer that arrives after unmount", async () => {
            const pending = deferred<KeetaStoreStateTO[]>();
            mockFetchShops.mockReturnValue(pending.promise);
            const view = await renderStore();
            view.unmount();

            await act(async () => pending.resolve([shop(101)]));

            expect(view.result.current.shops).toEqual([]);
        });

        it("drops a failure that arrives after unmount without logging it", async () => {
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            const pending = deferred<KeetaStoreStateTO[]>();
            mockFetchShops.mockReturnValue(pending.promise);
            const view = await renderStore();
            view.unmount();

            await act(async () => pending.reject(new Error("Failed to fetch")));

            expect(warn).not.toHaveBeenCalled();
        });
    });

    describe("a branch change", () => {
        it("lists the new branch's shops, subscribes to its topic and lets go of the old branch's", async () => {
            const seef = shop(101);
            const adliya = shop(202);
            mockFetchShops.mockResolvedValueOnce([seef]).mockResolvedValueOnce([adliya]);
            const view = await renderStore("branch-1");
            expect(view.result.current.shops).toEqual([seef]);

            await act(async () => view.rerender({ branchId: "branch-2" }));

            expect(mockFetchShops).toHaveBeenLastCalledWith("branch-2");
            expect(view.result.current.shops).toEqual([adliya]);
            expect(subscriptions.map(subscription => subscription.id)).toEqual([
                "/topic/branch-1/keeta-store-state",
                "/topic/branch-2/keeta-store-state",
            ]);
            expect(subscriptions[0].unsubscribe).toHaveBeenCalledTimes(1);
            expect(unregister).toHaveBeenCalledTimes(1);
        });

        it("shows nothing of the old branch while the new branch's list is on its way", async () => {
            mockFetchShops.mockResolvedValueOnce([shop(101)]);
            const view = await renderStore("branch-1");
            const pending = deferred<KeetaStoreStateTO[]>();
            mockFetchShops.mockReturnValueOnce(pending.promise);

            await act(async () => view.rerender({ branchId: "branch-2" }));

            expect(view.result.current.shops).toEqual([]);
        });

        it("drops the answer of the old branch when it arrives after the switch", async () => {
            const oldBranch = deferred<KeetaStoreStateTO[]>();
            mockFetchShops.mockReturnValueOnce(oldBranch.promise);
            const view = await renderStore("branch-1");
            const adliya = shop(202);
            mockFetchShops.mockResolvedValueOnce([adliya]);
            await act(async () => view.rerender({ branchId: "branch-2" }));

            await act(async () => oldBranch.resolve([shop(101)]));

            expect(view.result.current.shops).toEqual([adliya]);
        });

        it("goes quiet when the branch becomes null", async () => {
            mockFetchShops.mockResolvedValue([shop(101)]);
            const view = await renderStore("branch-1");

            await act(async () => view.rerender({ branchId: null }));

            expect(view.result.current.shops).toEqual([]);
            expect(mockFetchShops).toHaveBeenCalledTimes(1);
            expect(subscriptions[0].unsubscribe).toHaveBeenCalledTimes(1);
        });
    });

    describe("replaceShop", () => {
        it("puts the state an action answered with in place of that shop's row, keeping the order", async () => {
            const seef = shop(101);
            const adliya = shop(202);
            mockFetchShops.mockResolvedValue([seef, adliya]);
            const view = await renderStore();
            const paused = shop(101, { pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-24T14:05:00" });

            act(() => view.result.current.replaceShop(paused));

            expect(view.result.current.shops).toEqual([paused, adliya]);
        });

        it("does not add a shop the list does not hold", async () => {
            mockFetchShops.mockResolvedValue([shop(101)]);
            const view = await renderStore();
            const before = view.result.current;

            act(() => view.result.current.replaceShop(shop(999)));

            expect(view.result.current).toBe(before);
        });

        it("keeps the same replaceShop across renders and list changes", async () => {
            mockFetchShops.mockResolvedValue([shop(101)]);
            const view = await renderStore();
            const replace = view.result.current.replaceShop;

            act(() => replace(shop(101, { keetaOpen: false })));

            expect(view.result.current.replaceShop).toBe(replace);
        });
    });
});

describe("isKeetaStoreStatePush", () => {
    it("accepts a push, with or without a name and a time", () => {
        expect(isKeetaStoreStatePush(push())).toBe(true);
        expect(isKeetaStoreStatePush(push({ pausedByUs: true, pausedBy: "amira", at: "2026-10-24T14:05:00" }))).toBe(true);
    });

    it.each([true, false, null])("accepts an open state of %s", keetaOpen => {
        expect(isKeetaStoreStatePush(push({ keetaOpen }))).toBe(true);
    });

    it.each([undefined, null, "push", 7, [], [push()]])("refuses %j", value => {
        expect(isKeetaStoreStatePush(value)).toBe(false);
    });
});
