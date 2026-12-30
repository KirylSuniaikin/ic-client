// Assumed: the first list is asked for right after the connect callback is registered, not before it, so that a socket which is already up is subscribed before the list is read.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StompSubscription } from "@stomp/stompjs";
import { connectSocket, socket } from "../../../../../shared/api/socket";
import { fetchKeetaOrders } from "../../../../../shared/api/keetaOrders";
import { logger } from "../../../../../shared/utils/logger";
import { KeetaApiError } from "../../types";
import { isKeetaOrderPush } from "../types";
import type {
    KeetaOrderFeed,
    KeetaOrderPushListener,
    KeetaOrderPushTO,
    KeetaOrderState,
    KeetaOrderStateTO,
} from "../types";

/**
 * What the screen reads, for one branch: whether the integration answered, and the Open-API orders that are
 * still live, by Keeta's order id. A snapshot: the session below holds the same facts while they change.
 */
interface FeedView {
    branchId: string | null;
    enabled: boolean | null;
    orders: ReadonlyMap<string, KeetaOrderStateTO>;
}

/** Everything the feed remembers about one branch; a branch switch starts a new one. */
interface Session {
    readonly branchId: string;
    cancelled: boolean;
    enabled: boolean | null;
    readonly orders: Map<string, KeetaOrderStateTO>;
    /** Orders that reached DELIVERED, REJECTED or CANCELLED: a frame or a list that still names one is stale. */
    readonly finished: Set<string>;
    /** How many times an order has been stored, and, for each order held, the count when it last was. */
    writes: number;
    readonly writtenAt: Map<string, number>;
}

/** What a branch's view is before anything has been learned for it. */
function freshView(branchId: string | null): FeedView {
    return { branchId, enabled: null, orders: new Map() };
}

function isFresh(view: FeedView, branchId: string): boolean {
    return view.branchId === branchId && view.enabled === null && view.orders.size === 0;
}

function newSession(branchId: string): Session {
    return {
        branchId,
        cancelled: false,
        enabled: null,
        orders: new Map(),
        finished: new Set(),
        writes: 0,
        writtenAt: new Map(),
    };
}

function viewOf(session: Session): FeedView {
    return { branchId: session.branchId, enabled: session.enabled, orders: new Map(session.orders) };
}

function isFinished(state: KeetaOrderState): boolean {
    return state === "DELIVERED" || state === "REJECTED" || state === "CANCELLED";
}

/** How far a live order has got; a state with a lower rank never replaces one with a higher rank. */
function liveRank(state: KeetaOrderState): number {
    switch (state) {
        case "NEW":
            return 0;
        case "ACCEPTED":
            return 1;
        default:
            return 2;
    }
}

/**
 * Applies one state, the same way for a frame and for an action's answer. A finished order is forgotten and
 * remembered as finished; any other state is stored unless its order is finished or is further along than
 * the state (frames are not ordered across the retries of the backend and the answer of a tap).
 *
 * @return whether the orders the screen sees changed
 */
function storeState(session: Session, state: KeetaOrderStateTO): boolean {
    const key = state.orderViewId;
    if (isFinished(state.state)) {
        session.finished.add(key);
        session.writtenAt.delete(key);
        return session.orders.delete(key);
    }
    const held = session.orders.get(key);
    if (session.finished.has(key) || (held !== undefined && liveRank(held.state) > liveRank(state.state))) {
        return false;
    }
    session.writes += 1;
    session.orders.set(key, state);
    session.writtenAt.set(key, session.writes);
    return true;
}

/**
 * Makes the listed orders the orders held, except for what the feed itself stored after the list was asked
 * for: those are newer than the list, whether it names them or not. An order the list names that is finished
 * is left out, and an order held that was not stored since and is not listed has gone.
 */
function replaceWithList(session: Session, listed: KeetaOrderStateTO[], writesAtRequest: number): void {
    const storedSince = (key: string): boolean => (session.writtenAt.get(key) ?? 0) > writesAtRequest;
    const next = new Map<string, KeetaOrderStateTO>();
    listed.forEach(state => {
        const key = state.orderViewId;
        if (session.finished.has(key)) return;
        next.set(key, (storedSince(key) ? session.orders.get(key) : undefined) ?? state);
    });
    session.orders.forEach((held, key) => {
        if (!next.has(key) && storedSince(key)) next.set(key, held);
    });
    session.orders.clear();
    next.forEach((state, key) => session.orders.set(key, state));
    session.writtenAt.forEach((_writes, key) => {
        if (!next.has(key)) session.writtenAt.delete(key);
    });
    session.enabled = true;
}

function parsePush(body: string): KeetaOrderPushTO | null {
    try {
        const parsed: unknown = JSON.parse(body);
        return isKeetaOrderPush(parsed) ? parsed : null;
    } catch {
        // Not JSON: the caller drops the frame with a warning, the same as one that is JSON but not a push.
        return null;
    }
}

/** Oldest first; Keeta's ids are all digits, so a shorter one is the smaller before the characters are compared. */
function byArrival(a: KeetaOrderStateTO, b: KeetaOrderStateTO): number {
    if (a.receivedAt !== b.receivedAt) return a.receivedAt < b.receivedAt ? -1 : 1;
    if (a.orderViewId.length !== b.orderViewId.length) return a.orderViewId.length - b.orderViewId.length;
    if (a.orderViewId === b.orderViewId) return 0;
    return a.orderViewId < b.orderViewId ? -1 : 1;
}

type FeedReads = Pick<KeetaOrderFeed, "enabled" | "newOrders" | "stateForOrder" | "isOpenApiOrder">;

const INERT_FEED_READS: FeedReads = {
    enabled: null,
    newOrders: [],
    stateForOrder: () => undefined,
    isOpenApiOrder: () => false,
};

function readsOf(view: FeedView): FeedReads {
    const states = [...view.orders.values()];
    const byOrderId = new Map<string, KeetaOrderStateTO>();
    states.forEach(state => {
        if (state.orderId !== null) byOrderId.set(String(state.orderId), state);
    });
    return {
        enabled: view.enabled,
        newOrders: states.filter(state => state.state === "NEW").sort(byArrival),
        stateForOrder: orderId => byOrderId.get(String(orderId)),
        isOpenApiOrder: orderId => byOrderId.has(String(orderId)),
    };
}

interface ListenerEntry {
    listener: KeetaOrderPushListener;
}

/**
 * The POS's one view of the Keeta Open-API orders of a branch: the orders still waiting for Accept, which
 * of the board's orders are Keeta's (and where they stand), and a stream of the pushes for notices. Mounted
 * once, at the top of the admin page, which decides when it follows a branch.
 *
 * It lists the orders on mount and after every reconnect (topics are not durable), and keeps them current
 * from `/topic/{branchId}/keeta-orders`. While the integration is off the list answers 409: that is "nothing
 * to show", never an error, and no state of this feed is an error. Orders are keyed by Keeta's order id,
 * because our own order id is cleared once an order is rejected or cancelled.
 *
 * @param branchId the branch to follow; null (no branch yet, or a role that may not read the list) does
 *                 nothing at all
 */
export function useKeetaOrderFeed(branchId: string | null): KeetaOrderFeed {
    const [view, setView] = useState<FeedView>(() => freshView(branchId));
    const sessionRef = useRef<Session | null>(null);
    const listenersRef = useRef<ListenerEntry[]>([]);

    const publish = useCallback((session: Session): void => setView(viewOf(session)), []);

    const applyState = useCallback((state: KeetaOrderStateTO): void => {
        const session = sessionRef.current;
        if (session !== null && storeState(session, state)) publish(session);
    }, [publish]);

    const onPush = useCallback((listener: KeetaOrderPushListener): (() => void) => {
        const entry: ListenerEntry = { listener };
        listenersRef.current = [...listenersRef.current, entry];
        return (): void => {
            listenersRef.current = listenersRef.current.filter(registered => registered !== entry);
        };
    }, []);

    useEffect(() => {
        if (branchId === null) return undefined;

        const session = newSession(branchId);
        sessionRef.current = session;
        // The view of a branch this hook followed before, or of the last one, must not be read for this one.
        setView(held => (isFresh(held, branchId) ? held : freshView(branchId)));

        const deliver = (push: KeetaOrderPushTO): void => {
            listenersRef.current.forEach(entry => {
                if (!listenersRef.current.includes(entry)) return;
                try {
                    entry.listener(push);
                } catch (failure) {
                    logger.warn("[KEETA] A listener of the keeta-orders topic failed", failure);
                }
            });
        };

        const handleFrame = (body: string): void => {
            if (session.cancelled) return;
            const push = parsePush(body);
            if (push === null) {
                logger.warn("[KEETA] A keeta-orders message was dropped: it is not a push the POS knows");
                return;
            }
            const wasEnabled = session.enabled === true;
            session.enabled = true;
            if (storeState(session, push.state) || !wasEnabled) publish(session);
            deliver(push);
        };

        const load = (): void => {
            const writesAtRequest = session.writes;
            fetchKeetaOrders(branchId)
                .then(listed => {
                    if (session.cancelled) return;
                    replaceWithList(session, listed, writesAtRequest);
                    publish(session);
                })
                .catch((failure: unknown) => {
                    if (session.cancelled) return;
                    if (failure instanceof KeetaApiError && failure.status === 409) {
                        session.enabled = false;
                        session.orders.clear();
                        session.writtenAt.clear();
                        publish(session);
                        return;
                    }
                    logger.warn("[KEETA] The list of Keeta orders could not be read", failure);
                });
        };

        const subscriptions: StompSubscription[] = [];
        let isFirstConnect = true;

        // Runs on every (re)connection, and at once when the socket is already up.
        const unregister = connectSocket(() => {
            if (session.cancelled) return;
            subscriptions.forEach(subscription => subscription.unsubscribe());
            subscriptions.length = 0;
            subscriptions.push(socket.subscribe(`/topic/${branchId}/keeta-orders`, frame => handleFrame(frame.body)));
            if (isFirstConnect) {
                isFirstConnect = false;
            } else {
                load();
            }
        });

        // After the subscription when the socket was up: nothing published from here on is missed.
        load();

        return () => {
            session.cancelled = true;
            if (sessionRef.current === session) sessionRef.current = null;
            unregister();
            subscriptions.forEach(subscription => subscription.unsubscribe());
        };
    }, [branchId, publish]);

    const reads = useMemo(
        () => (branchId !== null && view.branchId === branchId ? readsOf(view) : INERT_FEED_READS),
        [branchId, view]
    );

    return useMemo(() => ({ ...reads, applyState, onPush }), [reads, applyState, onPush]);
}
