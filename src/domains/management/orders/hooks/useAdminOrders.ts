import { logger } from "../../../../shared/utils/logger";
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StompSubscription } from '@stomp/stompjs';
import { connectSocket, socket } from '../../../../shared/api/socket';
import { getBaseAdminInfo, getAllActiveOrders } from '../../../../shared/api/public';
import type { Order, WorkloadLevel, ShiftEventType } from '../../../order/types';
import type { DoughStatus } from '../../dough/types';
import { isDoughAlert } from '../../dough/types';
import { autoPrintOrder } from '../../../../services/printing/OrderPrinter';
import { CASH_STAGE_FLOW, EVENT_STAGE_FLOW } from '../../shift/utils/shiftStage';

export interface UseAdminOrdersResult {
    orders: Order[];
    setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
    alertOrder: Order | null;
    setAlertOrder: React.Dispatch<React.SetStateAction<Order | null>>;
    editedOrder: Order | null;
    setEditedOrder: React.Dispatch<React.SetStateAction<Order | null>>;
    workloadLevel: WorkloadLevel;
    setWorkloadLevel: React.Dispatch<React.SetStateAction<WorkloadLevel>>;
    /** Undefined until read from the server for this branch: never guess which step comes next. */
    cashStage: ShiftEventType | undefined;
    eventStage: ShiftEventType | undefined;
    doughStatus: DoughStatus | null;
    setDoughStatus: React.Dispatch<React.SetStateAction<DoughStatus | null>>;
    doughAlertOpen: boolean;
    doughAlertMessage: string;
    clearDoughAlert: () => void;
    loading: boolean;
    refreshOrderParts: (orderId: string) => Promise<void>;
    /** Re-reads the workload level and both shift buttons from the server. Never rejects. */
    refreshBaseInfo: () => Promise<void>;
}

const SUPPRESS_KEY = 'suppressSoundIds';
// Ids of orders THIS tablet just edited: their order-updates frame refreshes the card without the
// "order was edited" alert and sound. Written by the route-based edit mode and the edit popup.
export const EDITED_ORDER_ID_KEY = 'editedOrderId';

// Forward-only ranking of the kitchen status flow. Used to ignore stale/out-of-order
// status frames (e.g. a backend-retried "Oven" landing after "Ready") that would move
// an order's status backward on the board. Statuses not listed (e.g. "Cancelled") are
// treated as applicable.
//
// Kept in sync with the copy in customer-auth/hooks/useOrderLiveStatus.ts, which carries
// the full reasoning. One map covers BOTH fulfilment ladders, because the delivery ladder
// EXTENDS the pickup one rather than branching away from it:
//   pickup:   Kitchen Phase → Oven → Ready → Picked Up            (ends here)
//   delivery: Kitchen Phase → Oven → Ready → Picked Up → Out for delivery
//             → Delivered | Returned Undelivered
// On a delivery order "Picked Up" means the COURIER collected the food from the kitchen and
// the order only THEN goes out (CourierDeliveryService.markPickedUp writes OrderStatus.O),
// which is also why OrderStatus.CUSTOMER_ACTIVE_EXCLUDED_DELIVERY_LABELS deliberately omits
// "Picked Up". So the two are NOT mutually-exclusive branches out of "Ready", as the shared
// rank 3 here used to claim.
//
// "Delivered" and "Returned Undelivered" are terminal SIBLINGS — different endings, neither
// further along than the other — so they share a rank, and the guard below refuses a
// DIFFERENT status at an equal rank so a late "Delivered" frame cannot overwrite a card that
// already came back undelivered.
const STATUS_RANK: Record<string, number> = {
    'Kitchen Phase': 0,
    'Oven': 1,
    'Ready': 2,
    'Picked Up': 3,
    'Out for delivery': 4,
    'Delivered': 5,
    'Returned Undelivered': 5,
};

// The two /topic/{branchId}/delivery-alert types this board acts on. Both are published by
// DeliveryAlertPublisher on the real transition only: arrivedAtKitchen when the rider is standing
// at the pass, and offerAccepted when the order gains a rider at all — every assignment path
// funnels through that one method (the rider tapping Alright, a manager's manual assign, and the
// server-side auto-accept that still exists but ships disabled), which is why one frame type
// covers all of them.
const COURIER_AT_KITCHEN = 'COURIER_AT_KITCHEN';
const COURIER_ASSIGNED = 'COURIER_ASSIGNED';

function normalizeId(x: unknown): string {
    return String(x);
}

function getStringId(o: unknown): string {
    const obj = o as { id?: unknown; orderId?: unknown; order_no?: unknown } | null;
    return String(obj?.id ?? obj?.orderId ?? obj?.order_no ?? o ?? '');
}

// Runtime response wraps orders in an object; cast to access .orders, falling back
// to the raw array shape.
async function fetchActiveOrders(branchId: string): Promise<Order[]> {
    const response = await getAllActiveOrders(String(branchId));
    return (response as unknown as { orders?: Order[] }).orders
        ?? (response as unknown as Order[]);
}

/**
 * @param isKeetaOpenApiOrder says whether an order arriving on the board is one the Keeta Open API feed
 *        already shows staff (in its own intake panel, with its own sound). Such an order is still added
 *        and printed, but does not raise this board's alert; without it every order does, as before.
 */
export function useAdminOrders(
    branchId: string | null,
    stopSound: () => void,
    enabled: boolean = true,
    // Off for the roles that only watch the board (MANAGER, SUPER_MANAGER, OWNER): printing the
    // ticket and raising the new-order alarm belong to the kitchen tablet, not a manager's screen.
    printAndAlert: boolean = true,
    isKeetaOpenApiOrder?: (orderId: string) => boolean,
): UseAdminOrdersResult {
    const [orders, setOrders] = useState<Order[]>([]);
    const [alertOrder, setAlertOrder] = useState<Order | null>(null);
    const [editedOrder, setEditedOrder] = useState<Order | null>(null);
    const [workloadLevel, setWorkloadLevel] = useState<WorkloadLevel>('IDLE');
    const [cashStage, setCashStage] = useState<ShiftEventType | undefined>(undefined);
    const [eventStage, setEventStage] = useState<ShiftEventType | undefined>(undefined);
    const [doughStatus, setDoughStatus] = useState<DoughStatus | null>(null);
    const [doughAlertOpen, setDoughAlertOpen] = useState(false);
    const [doughAlertMessage, setDoughAlertMessage] = useState('');
    const [loading, setLoading] = useState(enabled);

    useEffect(() => {
        if (!enabled || !branchId) return;
        void (async (): Promise<void> => {
            try {
                setLoading(true);
                setOrders(await fetchActiveOrders(branchId));
            } finally { setLoading(false); }
        })();
    }, [branchId, enabled]);

    const suppressedIdsRef = useRef(new Set<string>());
    const ordersRef = useRef<Order[]>([]);
    ordersRef.current = orders;

    // A newly assigned/reassigned rider's name is not in any live frame, so a split order's part
    // buttons are re-read from REST. Patches `parts` and `courier_assigned` of that one order only.
    const refreshOrderParts = async (orderId: string): Promise<void> => {
        if (!branchId) return;
        try {
            const fresh = (await fetchActiveOrders(branchId)).find(o => getStringId(o) === orderId);
            if (!fresh) return;
            setOrders(prev => prev.map(o => getStringId(o) === orderId
                ? { ...o, parts: fresh.parts, courier_assigned: fresh.courier_assigned }
                : o));
        } catch (err) {
            logger.error('Order parts refresh failed:', err);
        }
    };
    const refreshOrderPartsRef = useRef(refreshOrderParts);
    refreshOrderPartsRef.current = refreshOrderParts;

    const stopSoundRef = useRef(stopSound);
    stopSoundRef.current = stopSound;
    const isKeetaOpenApiOrderRef = useRef(isKeetaOpenApiOrder);
    isKeetaOpenApiOrderRef.current = isKeetaOpenApiOrder;
    const alertOrderRef = useRef<Order | null>(null);
    alertOrderRef.current = alertOrder;

    const isFirstConnectRef = useRef(true);

    // The workload level and the two shift buttons. A live frame is the fast path, but STOMP
    // topics are not durable: a tablet that was asleep or offline when the frame went out never
    // gets it, and used to keep offering "Open shift" for a shift that was already open. So the
    // same state is also re-read over REST on every reconnect, whenever the page comes back into
    // view, and after this tablet sends a shift step itself.
    //
    // baseInfoSeqRef orders the two sources: a REST answer is dropped if anything newer (a live
    // frame or a later read) was applied or started while it was in flight.
    const baseInfoSeqRef = useRef(0);
    const applyBaseInfo = (info: { level?: unknown; cashStage?: unknown; checklistStage?: unknown }): void => {
        const cash = String(info.cashStage ?? '');
        const checklist = String(info.checklistStage ?? '');
        setWorkloadLevel(info.level as WorkloadLevel);
        setCashStage((CASH_STAGE_FLOW[cash] || cash) as ShiftEventType);
        setEventStage((EVENT_STAGE_FLOW[checklist] || checklist) as ShiftEventType);
    };
    const applyBaseInfoRef = useRef(applyBaseInfo);
    applyBaseInfoRef.current = applyBaseInfo;

    const refreshBaseInfo = useCallback(async (): Promise<void> => {
        if (!branchId) return;
        const seq = ++baseInfoSeqRef.current;
        try {
            const response = await getBaseAdminInfo(branchId);
            if (!response || seq !== baseInfoSeqRef.current) return;
            applyBaseInfoRef.current(response as Record<string, unknown>);
        } catch (err) {
            logger.error('Ошибка загрузки stage:', err);
        }
    }, [branchId]);

    // Another branch's stage says nothing about this one. An answer still in flight for the branch
    // left behind is dropped too.
    useEffect(() => {
        baseInfoSeqRef.current++;
        setCashStage(undefined);
        setEventStage(undefined);
    }, [branchId]);

    // A tablet that slept through a shift step wakes up with the old button. The socket usually
    // reconnects too, but not always (a short sleep can leave it open), so the page becoming
    // visible is its own trigger.
    useEffect(() => {
        if (!enabled || !branchId) return;
        const onVisibilityChange = (): void => {
            if (document.visibilityState === 'visible') void refreshBaseInfo();
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => document.removeEventListener('visibilitychange', onVisibilityChange);
    }, [branchId, enabled, refreshBaseInfo]);

    useEffect(() => {
        if (!enabled || !branchId) return;
        isFirstConnectRef.current = true;

        // Fetch initial admin base info via REST (same state as admin-base-info subscription)
        void refreshBaseInfo();

        const subscriptions: StompSubscription[] = [];
        let cancelled = false;

        // The backend keys retries on orderId alone, so a passive viewer's ack would cancel the
        // retry meant for the kitchen tablet. Only the printing/alerting tablet confirms delivery.
        const ack = (orderId: unknown): void => {
            if (!printAndAlert) return;
            socket.publish({
                destination: '/app/orders/ack',
                body: JSON.stringify({ orderId }),
            });
        };

        const unregister = connectSocket(() => {
            if (cancelled) return;

            // Runs on every (re)connection. Drop any handles from the previous
            // connection before re-subscribing so reconnects don't accumulate
            // dead subscriptions.
            subscriptions.forEach(sub => sub.unsubscribe());
            subscriptions.length = 0;

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/orders`, async (frame) => {
                    const newOrder = JSON.parse(frame.body) as Order;
                    const id = normalizeId(newOrder?.id ?? newOrder);

                    try {
                        const arr = JSON.parse(localStorage.getItem(SUPPRESS_KEY) || '[]') as unknown[];
                        suppressedIdsRef.current = new Set(arr.map(String));
                    } catch {
                        suppressedIdsRef.current = new Set();
                    }

                    if (printAndAlert) {
                        autoPrintOrder(newOrder)
                            .then(() => logger.debug('🖨️ Auto print success'))
                            .catch(e => logger.warn('⚠️ Auto print error:', e));
                    }

                    const alreadyExists = ordersRef.current.some(o => normalizeId(o.id) === id);
                    if (!alreadyExists) {
                        setOrders(prev => {
                            if (prev.some(o => normalizeId(o.id) === id)) return prev;
                            return [...prev, newOrder];
                        });

                        if (suppressedIdsRef.current.has(id)) {
                            suppressedIdsRef.current.delete(id);
                            localStorage.setItem(SUPPRESS_KEY, JSON.stringify([...suppressedIdsRef.current]));
                        } else if (printAndAlert && !isKeetaOpenApiOrderRef.current?.(id)) {
                            setAlertOrder(newOrder);
                        }
                    }

                    ack(newOrder.id);
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/order-updates`, async (frame) => {
                    const updatedOrder = JSON.parse(frame.body) as Order;
                    const id = normalizeId(String(updatedOrder.id));

                    ack(updatedOrder.id);

                    if (printAndAlert) {
                        autoPrintOrder(updatedOrder)
                            .then(() => logger.debug('🖨️ Auto print success'))
                            .catch(e => logger.warn('⚠️ Auto print error:', e));
                    }

                    setOrders(prev => prev.map(o => o.id === updatedOrder.id ? updatedOrder : o));

                    try {
                        const arr = JSON.parse(localStorage.getItem(EDITED_ORDER_ID_KEY) || '[]') as unknown[];
                        suppressedIdsRef.current = new Set(arr.map(String));
                    } catch {
                        suppressedIdsRef.current = new Set();
                    }

                    if (suppressedIdsRef.current.has(id)) {
                        suppressedIdsRef.current.delete(id);
                        localStorage.setItem(EDITED_ORDER_ID_KEY, JSON.stringify([...suppressedIdsRef.current]));
                    } else if (printAndAlert) {
                        setEditedOrder(updatedOrder);
                    }
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/order-paid`, (frame) => {
                    const payload = JSON.parse(frame.body) as { orderId?: unknown; id?: unknown };
                    const paidOrderId = getStringId(payload?.orderId ?? payload?.id ?? payload);

                    setOrders(prev =>
                        prev.map(o =>
                            getStringId(o) === paidOrderId ? { ...o, isPaid: true } : o
                        )
                    );

                    ack(paidOrderId);
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/order-accepted`, (frame) => {
                    const payload = JSON.parse(frame.body) as { orderId?: unknown; id?: unknown };
                    const acceptedOrderId = getStringId(payload?.orderId ?? payload?.id ?? payload);

                    stopSoundRef.current();
                    setAlertOrder(null);

                    ack(acceptedOrderId);
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/order-cancelled`, (frame) => {
                    const payload = JSON.parse(frame.body) as { orderId?: unknown; id?: unknown };
                    const cancelledOrderId = normalizeId(payload?.orderId ?? payload?.id ?? payload);

                    // Only silence the alarm if it is THIS order's. Staff deletes now push here
                    // too, so an unconditional stop would kill a live alarm for a different,
                    // still-unacknowledged order.
                    if (alertOrderRef.current && getStringId(alertOrderRef.current) === cancelledOrderId) {
                        stopSoundRef.current();
                        setAlertOrder(null);
                    }
                    setOrders(prev => prev.filter(o => getStringId(o) !== cancelledOrderId));

                    ack(cancelledOrderId);
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/order-status-updated`, (frame) => {
                    const payload = JSON.parse(frame.body) as { orderId?: unknown; id?: unknown; status?: string };
                    const orderId = getStringId(payload?.orderId ?? payload?.id);
                    const status = payload.status;

                    if (status === 'Picked Up') {
                        setOrders(prev => prev.filter(o => getStringId(o) !== orderId));
                    } else if (status === 'Delivered' && ordersRef.current.some(o => getStringId(o) === orderId && o.order_type === 'Keeta')) {
                        // Keeta can report an order delivered without a pick-up before it.
                        setOrders(prev => prev.filter(o => getStringId(o) !== orderId));
                    } else {
                        setOrders(prev =>
                            prev.map(o => {
                                if (getStringId(o) !== orderId) return o;
                                // Forward-only guard: ignore a stale/out-of-order frame that
                                // would move the status backward (e.g. a retried "Oven" landing
                                // after "Ready"). Unknown statuses fall through and are applied.
                                // Recomputed from o.status every frame — nothing is remembered
                                // across frames, so an unknown status cannot poison later ones.
                                const currentRank = STATUS_RANK[o.status as string] ?? -1;
                                const incomingRank = STATUS_RANK[status as string] ?? Number.MAX_SAFE_INTEGER;
                                if (incomingRank < currentRank) return o;
                                // Equal rank only ever happens between the terminal siblings
                                // "Delivered" and "Returned Undelivered": a different status at
                                // the same rank is a different ending, never forward progress.
                                // Duplicate frames of the SAME status still pass, as before.
                                if (incomingRank === currentRank && status !== o.status) return o;
                                return { ...o, status: status as Order['status'] };
                            })
                        );
                    }

                    ack(orderId);
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/delivery-alert`, (frame) => {
                    const payload = JSON.parse(frame.body) as {
                        type?: string;
                        orderId?: unknown;
                        allPartsAssigned?: boolean;
                    };
                    // The branch delivery channel is a discriminated union: NO_COURIER_AVAILABLE,
                    // PICKUP_OVERDUE and GEOFENCE_WARNING land here too and are the dispatcher's
                    // business, not the kitchen's. Anything but the two types above is dropped, so
                    // the channel can grow further without this board reacting to it.
                    const isArrival = payload.type === COURIER_AT_KITCHEN;
                    const isAssignment = payload.type === COURIER_ASSIGNED;
                    if (!isArrival && !isAssignment) return;
                    const alertedOrderId = getStringId(payload?.orderId ?? payload);

                    // Courier-capacity Phase 5 (task-spec.md §5.7): a COURIER_ASSIGNED frame only
                    // enables hand-over once EVERY part of the order has a courier — `allPartsAssigned`
                    // omitted entirely (an old backend build, or the single-part legacy case) is
                    // read as true, so a stale bundle/backend keeps today's behaviour unchanged.
                    const allPartsAssigned = payload.allPartsAssigned !== false;

                    // Patches the same two facts ActiveOrdersTO already reports rather than adding
                    // second copies, so a REST re-hydrate and a live frame can never disagree.
                    //
                    // The two are set separately and never together: `courier_assigned` is what
                    // gates the hand-over button (it mirrors the condition the endpoint 409s on),
                    // while `courier_at_kitchen` is the advisory badge alone. Conflating them would
                    // enable hand-over for an order whose rider merely walked into the branch.
                    //
                    // Neither needs a rank guard, for different reasons. `courierAtKitchenAt` is
                    // only ever stamped and never cleared, so a repeat frame is a no-op.
                    // `courier_assigned` CAN return to false — a manager releasing the order — but
                    // that release is published to the courier's own topic, never to this one, so
                    // no frame on this channel can contradict a later one. A release reaches this
                    // board through the reconnect REST re-hydrate alone.
                    setOrders(prev =>
                        prev.map(o => {
                            if (getStringId(o) !== alertedOrderId) return o;
                            if (isArrival) return { ...o, courier_at_kitchen: true };
                            // A part still lacking its own courier: leave courier_assigned as it
                            // was (never a premature true, and never a regression to false either
                            // — this frame is silent on that other part's own eventual assignment).
                            if (!allPartsAssigned) return o;
                            return { ...o, courier_assigned: true };
                        })
                    );
                    const alertedOrder = ordersRef.current.find(o => getStringId(o) === alertedOrderId);
                    if (isAssignment && (alertedOrder?.partsTotal ?? 1) > 1) {
                        void refreshOrderPartsRef.current(alertedOrderId);
                    }

                    // Deliberately NOT acked. This topic has no OrderEvents retry behind it, and
                    // that ACK map is keyed by orderId ALONE — an ack published from here would
                    // cancel a genuinely pending order push for the same order.
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/admin-base-info`, (frame) => {
                    const payload = JSON.parse(frame.body) as {
                        branchId: unknown;
                        level: WorkloadLevel;
                        cashStage: string;
                        checklistStage: string;
                    };
                    if (String(payload.branchId) === String(branchId)) {
                        baseInfoSeqRef.current++;
                        applyBaseInfoRef.current(payload);
                    }
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/${branchId}/dough-inventory`, (msg) => {
                    try {
                        const parsed = JSON.parse(msg.body) as DoughStatus;
                        setDoughStatus(parsed);
                    } catch {
                        // silently ignore unparseable frames
                    }
                })
            );

            subscriptions.push(
                socket.subscribe(`/topic/dough-alert/${branchId}`, (msg) => {
                    const parsed: unknown = JSON.parse(msg.body);
                    if (isDoughAlert(parsed)) {
                        setDoughAlertMessage(`${parsed.doughType} dough low: ${parsed.currentAmount} left`);
                        setDoughAlertOpen(true);
                    }
                })
            );

            // STOMP topics are not durable: any frame published while this tablet was
            // briefly disconnected (wifi blip, screen sleep) is lost — the cooks' board
            // would keep showing a stale status. Re-hydrate the full board after every
            // RECONNECT (subscriptions are already re-established above, so nothing sent
            // after this fetch is missed). The first connect is skipped — the initial
            // [branchId] effect already loaded the board. The base info (workload level and
            // the shift buttons) is re-read for the same reason.
            if (isFirstConnectRef.current) {
                isFirstConnectRef.current = false;
            } else {
                fetchActiveOrders(branchId)
                    .then(resynced => { if (!cancelled) setOrders(resynced); })
                    .catch(err => logger.error('Order resync on reconnect failed:', err));
                void refreshBaseInfo();
            }
        });

        return () => {
            cancelled = true;
            unregister();
            subscriptions.forEach(sub => sub.unsubscribe());
        };
    }, [branchId, enabled, printAndAlert, refreshBaseInfo]);

    const clearDoughAlert = (): void => {
        setDoughAlertOpen(false);
        setDoughAlertMessage('');
    };

    return {
        orders,
        setOrders,
        alertOrder,
        setAlertOrder,
        editedOrder,
        setEditedOrder,
        workloadLevel,
        setWorkloadLevel,
        cashStage,
        eventStage,
        doughStatus,
        setDoughStatus,
        doughAlertOpen,
        doughAlertMessage,
        clearDoughAlert,
        loading,
        refreshOrderParts,
        refreshBaseInfo,
    };
}
