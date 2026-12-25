import { useCallback, useEffect, useRef, useState } from "react";
import type { StompSubscription } from "@stomp/stompjs";
import { connectSocket, socket } from "../../../../shared/api/socket";
import { fetchStationView, StationForbiddenError } from "../../../../shared/api/stations";
import { logger } from "../../../../shared/utils/logger";
import { parseStationEventBody } from "../parsers";
import type { StationEvent, StationOrder, StationSettings } from "../types";

// Statuses after which an order is no longer on any station. "Out for delivery" is deliberately
// absent: for a split delivery order it fires at the FIRST part's departure while other parts still
// await hand-over. The backend's ORDER_REMOVED / gated order-cancelled frames remove it at the right time.
const NOT_LIVE_STATUSES: ReadonlySet<string> = new Set([
    "Picked Up", "Delivered", "Returned Undelivered", "Cancelled",
]);

type LoadGuard = { touched: Set<number>; dropped: Set<number> };

export type UseStationViewResult = {
    orders: StationOrder[];
    settings: StationSettings;
    loading: boolean;
    error: string | null;
    /** Applies an order returned by an action (or a 409) with the same revision rule as a frame. */
    applyOrder: (order: StationOrder) => void;
    reload: () => Promise<void>;
};

// Off until a view has loaded: the branch switch is unknown before that, and a flag-off branch must never flash the widget.
const DEFAULT_SETTINGS: StationSettings = { doughWidgetEnabled: false };

function readOrderId(payload: unknown): number | null {
    if (typeof payload !== "object" || payload === null) return null;
    // Narrowed to a non-null object above; fields are validated below.
    const rec = payload as Record<string, unknown>;
    const raw = rec["orderId"] ?? rec["id"];
    const id = Number(raw);
    return raw !== undefined && raw !== null && Number.isInteger(id) ? id : null;
}

function readStatus(payload: unknown): string | null {
    if (typeof payload !== "object" || payload === null) return null;
    // Narrowed to a non-null object above; the field is type-checked below.
    const status = (payload as Record<string, unknown>)["status"];
    return typeof status === "string" ? status : null;
}

export function useStationView(branchId: string | null, enabled: boolean, onForbidden?: () => void): UseStationViewResult {
    const [orders, setOrders] = useState<StationOrder[]>([]);
    const [settings, setSettings] = useState<StationSettings>(DEFAULT_SETTINGS);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const ordersRef = useRef<Map<number, StationOrder>>(new Map());
    // Highest revision seen per order. Never reset: a retried frame older than a removal must
    // still lose after a reload has emptied the tombstones.
    const revisionsRef = useRef<Map<number, number>>(new Map());
    const tombstonesRef = useRef<Set<number>>(new Set());
    const loadGuardRef = useRef<LoadGuard | null>(null);
    const isFirstConnectRef = useRef<boolean>(true);
    const branchRef = useRef<string | null>(branchId);
    branchRef.current = branchId;
    // Ref so a new callback identity never re-creates `reload` (and so never re-runs the subscribe effect).
    const onForbiddenRef = useRef<(() => void) | undefined>(onForbidden);
    onForbiddenRef.current = onForbidden;

    const commit = useCallback((): void => {
        setOrders(Array.from(ordersRef.current.values()));
    }, []);

    const raiseRevision = useCallback((orderId: number, revision: number): void => {
        const held = revisionsRef.current.get(orderId);
        if (held === undefined || revision > held) revisionsRef.current.set(orderId, revision);
    }, []);

    const applyOrder = useCallback((order: StationOrder): void => {
        if (tombstonesRef.current.has(order.orderId)) return;
        const held = revisionsRef.current.get(order.orderId);
        if (held !== undefined && order.revision <= held) return;
        revisionsRef.current.set(order.orderId, order.revision);
        ordersRef.current.set(order.orderId, order);
        loadGuardRef.current?.touched.add(order.orderId);
        commit();
    }, [commit]);

    const removeOrder = useCallback((orderId: number, revision: number): void => {
        tombstonesRef.current.add(orderId);
        raiseRevision(orderId, revision);
        ordersRef.current.delete(orderId);
        loadGuardRef.current?.dropped.add(orderId);
        commit();
    }, [commit, raiseRevision]);

    // No tombstone: a cancelled order with crossed-out lines legitimately comes back through a
    // later station frame with a higher revision.
    // A cancel signal keeps an order that already shows crossed-out (REMOVED) lines: the server's
    // station frame (which can land before the cancel frames) decides when it leaves, via dismiss.
    const dropLocally = useCallback((orderId: number, isCancel: boolean): void => {
        const held = ordersRef.current.get(orderId);
        if (held === undefined) return;
        if (isCancel && held.units.some(u => u.stage === "REMOVED")) return;
        ordersRef.current.delete(orderId);
        loadGuardRef.current?.dropped.add(orderId);
        commit();
    }, [commit]);

    const reload = useCallback(async (): Promise<void> => {
        const id = branchRef.current;
        if (id === null) return;
        const guard: LoadGuard = { touched: new Set(), dropped: new Set() };
        loadGuardRef.current = guard;
        try {
            const view = await fetchStationView(id);
            if (loadGuardRef.current !== guard || branchRef.current !== id) return;
            const next = new Map<number, StationOrder>();
            for (const incoming of view.orders) {
                if (tombstonesRef.current.has(incoming.orderId) || guard.dropped.has(incoming.orderId)) continue;
                const current = ordersRef.current.get(incoming.orderId);
                // Revisions come from one global sequence, so the higher one is the newer state.
                if (current !== undefined && current.revision >= incoming.revision) {
                    next.set(incoming.orderId, current);
                } else {
                    next.set(incoming.orderId, incoming);
                    raiseRevision(incoming.orderId, incoming.revision);
                }
            }
            // A frame that landed while the request was in flight can describe an order the
            // snapshot predates; keep it rather than lose it until the next reload.
            guard.touched.forEach(orderId => {
                const current = ordersRef.current.get(orderId);
                if (current !== undefined && !next.has(orderId) && !tombstonesRef.current.has(orderId)) next.set(orderId, current);
            });
            ordersRef.current = next;
            tombstonesRef.current = new Set();
            setSettings(view.settings);
            setError(null);
            commit();
        } catch (e) {
            logger.error("Station view load failed:", e);
            if (loadGuardRef.current === guard) {
                setError("Could not load the station view");
                if (e instanceof StationForbiddenError) onForbiddenRef.current?.();
            }
        } finally {
            if (loadGuardRef.current === guard) {
                loadGuardRef.current = null;
                setLoading(false);
            }
        }
    }, [commit, raiseRevision]);

    useEffect(() => {
        if (!enabled || branchId === null) return;
        isFirstConnectRef.current = true;
        ordersRef.current = new Map();
        tombstonesRef.current = new Set();
        setOrders([]);
        setLoading(true);
        void reload();

        const subscriptions: StompSubscription[] = [];
        let cancelled = false;

        const unregister = connectSocket(() => {
            if (cancelled) return;
            // Runs on every (re)connection: drop the dead handles of the previous session first.
            subscriptions.forEach(sub => sub.unsubscribe());
            subscriptions.length = 0;

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/station-updates`, frame => {
                    let event: StationEvent;
                    try {
                        event = parseStationEventBody(frame.body);
                    } catch (e) {
                        logger.error("Unreadable station frame:", e);
                        return;
                    }
                    if (event.type === "ORDER_REMOVED" || event.order === null) {
                        removeOrder(event.orderId, event.revision);
                    } else {
                        applyOrder(event.order);
                    }
                    socket.publish({
                        destination: "/app/orders/ack",
                        body: JSON.stringify({ orderId: event.ackKey }),
                    });
                })
            );

            // Not acked here: useAdminOrders acks these same frames, and the retry map is keyed by order id.
            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/order-status-updated`, frame => {
                    let payload: unknown;
                    try {
                        payload = JSON.parse(frame.body);
                    } catch (e) {
                        logger.error("Unreadable status frame:", e);
                        return;
                    }
                    const status = readStatus(payload);
                    const orderId = readOrderId(payload);
                    if (orderId !== null && status !== null && NOT_LIVE_STATUSES.has(status)) dropLocally(orderId, status === "Cancelled");
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/order-cancelled`, frame => {
                    let payload: unknown;
                    try {
                        payload = JSON.parse(frame.body);
                    } catch (e) {
                        logger.error("Unreadable cancel frame:", e);
                        return;
                    }
                    const orderId = readOrderId(payload) ?? readOrderId({ orderId: payload });
                    if (orderId !== null) dropLocally(orderId, true);
                })
            );

            // Topics are not durable: frames sent while the tablet was offline are gone, so a
            // RECONNECT re-hydrates the view. Subscribed first, reloaded second, so nothing
            // published after the snapshot is missed. The first connect is covered by the load above.
            if (isFirstConnectRef.current) {
                isFirstConnectRef.current = false;
            } else {
                void reload();
            }
        });

        return () => {
            cancelled = true;
            unregister();
            subscriptions.forEach(sub => sub.unsubscribe());
            loadGuardRef.current = null;
        };
    }, [branchId, enabled, reload, applyOrder, removeOrder, dropLocally]);

    return { orders, settings, loading, error, applyOrder, reload };
}
