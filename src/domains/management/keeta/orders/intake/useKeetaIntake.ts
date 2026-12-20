// Assumed: tapping Reject (opening its sheet) clears the failure text of that card as well as tapping Accept does: both are "its next tap".
import { useCallback, useEffect, useRef, useState } from "react";
import { acceptKeetaOrder, rejectKeetaOrder } from "../../../../../shared/api/keetaOrders";
import { describeError } from "../../utils/keetaFormat";
import type { KeetaCancelRequest, KeetaOrderFeed, KeetaOrderPushTO, KeetaOrderStateTO } from "../types";
import { describeKeetaActionResult } from "../utils/keetaOrderText";
import { describeFailedPush } from "./intakeText";
import { keetaNumber } from "./keetaNumber";

/** How long "auto-accepted" stays in the panel after the order has left it. */
const AUTO_ACCEPT_NOTICE_MS = 8000;

const REQUEST_FAILED = "Request failed";

export interface KeetaIntakeNotice {
    orderViewId: string;
    text: string;
}

/**
 * The reject sheet of the order it was opened for. It keeps that order while it closes, so that its title
 * does not change under the closing animation, and it holds its own refusal: an answer that comes back after
 * the sheet has moved on to another order must not be written onto that one.
 */
export interface KeetaRejectSheetState {
    orderViewId: string;
    orderId: number;
    open: boolean;
    error: string | null;
}

export interface KeetaIntake {
    /** Orders, by Keeta's order id, with an accept or a reject on its way from this screen. */
    busy: ReadonlySet<string>;
    /** What went wrong with the last attempt on an order, by Keeta's order id; gone with the next tap. */
    failures: ReadonlyMap<string, string>;
    /** "Auto-accepted" notices still to show, oldest first. */
    notices: readonly KeetaIntakeNotice[];
    sheet: KeetaRejectSheetState | null;
    accept: (state: KeetaOrderStateTO) => Promise<void>;
    openReject: (state: KeetaOrderStateTO) => void;
    closeReject: () => void;
    confirmReject: (request: KeetaCancelRequest) => Promise<void>;
}

/**
 * The calls the intake panel makes and what it remembers about them, one order at a time: which orders have a
 * call running, why the last one did not work, the reject sheet, and the notices of orders the server accepted
 * by itself. The panel never removes an order: an order leaves the stack when the feed says it is no longer New.
 * Nor does an answer add one: a state that still says New reaches the feed only while the panel shows its order.
 *
 * @param newOrders the stack as the panel shows it
 * @param applyState from the feed: hands it the state an action answered with
 * @param onPush from the feed: registers a listener for the keeta-orders pushes
 */
export function useKeetaIntake(
    newOrders: readonly KeetaOrderStateTO[],
    applyState: KeetaOrderFeed["applyState"],
    onPush: KeetaOrderFeed["onPush"]
): KeetaIntake {
    const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());
    const [failures, setFailures] = useState<ReadonlyMap<string, string>>(() => new Map());
    const [notices, setNotices] = useState<readonly KeetaIntakeNotice[]>([]);
    const [sheet, setSheet] = useState<KeetaRejectSheetState | null>(null);
    // The calls running, kept in a ref as well as in `busy`: a second tap before the next render must see the first.
    const inFlight = useRef<Set<string>>(new Set());
    const noticeTimers = useRef<Map<string, number>>(new Map());
    // Read by the push listener, which is registered once, and by the calls, which outlive the render that made
    // them: both must see the stack as it is when the push or the answer arrives.
    const newOrdersRef = useRef(newOrders);
    newOrdersRef.current = newOrders;

    // The sheet is closed the moment its order is no longer waiting (accepted by the server, cancelled by Keeta,
    // rejected from another tablet): it has nothing left to ask about. Adjusted while rendering, as
    // KeetaReasonSheet does, so that no frame shows a sheet for an order that is gone.
    if (sheet !== null && sheet.open && !newOrders.some(order => order.orderViewId === sheet.orderViewId)) {
        setSheet({ ...sheet, open: false });
    }

    useEffect(() => {
        const waiting = new Set(newOrders.map(order => order.orderViewId));
        setFailures(previous => {
            const gone = [...previous.keys()].filter(orderViewId => !waiting.has(orderViewId));
            if (gone.length === 0) return previous;
            const next = new Map(previous);
            gone.forEach(orderViewId => next.delete(orderViewId));
            return next;
        });
    }, [newOrders]);

    const setFailure = useCallback((orderViewId: string, text: string): void => {
        setFailures(previous => new Map(previous).set(orderViewId, text));
    }, []);

    const clearFailure = useCallback((orderViewId: string): void => {
        setFailures(previous => {
            if (!previous.has(orderViewId)) return previous;
            const next = new Map(previous);
            next.delete(orderViewId);
            return next;
        });
    }, []);

    const patchSheet = useCallback((orderViewId: string, patch: Partial<Pick<KeetaRejectSheetState, "open" | "error">>): void => {
        setSheet(previous => (previous !== null && previous.orderViewId === orderViewId ? { ...previous, ...patch } : previous));
    }, []);

    // Read when an answer or a push arrives, not when the tap was made: the stack may have moved on since.
    const isWaiting = useCallback((orderViewId: string): boolean => {
        return newOrdersRef.current.some(order => order.orderViewId === orderViewId);
    }, []);

    /**
     * Hands the feed the state an action answered with, which is how an accepted or rejected order leaves the
     * stack at once. A state that still says New is news only for an order the panel still shows. The answer of
     * a tap can come back after a branch switch, when the feed follows another branch and would store the old
     * branch's order as a New order of the new one, or after a reconnect list dropped the order: either way
     * the card would have no push left to take it off.
     */
    const applyAnswer = useCallback((answered: KeetaOrderStateTO | null): void => {
        if (answered === null) return;
        if (answered.state === "NEW" && !isWaiting(answered.orderViewId)) return;
        applyState(answered);
    }, [applyState, isWaiting]);

    const beginCall = useCallback((orderViewId: string): boolean => {
        if (inFlight.current.has(orderViewId)) return false;
        inFlight.current.add(orderViewId);
        setBusy(new Set(inFlight.current));
        return true;
    }, []);

    const endCall = useCallback((orderViewId: string): void => {
        inFlight.current.delete(orderViewId);
        setBusy(new Set(inFlight.current));
    }, []);

    const accept = useCallback(async (state: KeetaOrderStateTO): Promise<void> => {
        const { orderId, orderViewId } = state;
        if (orderId === null || !beginCall(orderViewId)) return;
        clearFailure(orderViewId);
        try {
            const result = await acceptKeetaOrder(orderId);
            applyAnswer(result.state);
            // Nothing more to do for DONE and ALREADY_DONE: the order leaves the stack by its new state.
            const text = describeKeetaActionResult(result);
            if (text !== null) setFailure(orderViewId, text);
        } catch (failure) {
            setFailure(orderViewId, describeError(failure, REQUEST_FAILED));
        } finally {
            endCall(orderViewId);
        }
    }, [applyAnswer, beginCall, clearFailure, endCall, setFailure]);

    const openReject = useCallback((state: KeetaOrderStateTO): void => {
        if (state.orderId === null) return;
        clearFailure(state.orderViewId);
        setSheet({ orderViewId: state.orderViewId, orderId: state.orderId, open: true, error: null });
    }, [clearFailure]);

    const closeReject = useCallback((): void => {
        setSheet(previous => (previous === null ? null : { ...previous, open: false }));
    }, []);

    const confirmReject = useCallback(async (request: KeetaCancelRequest): Promise<void> => {
        if (sheet === null || !sheet.open || !beginCall(sheet.orderViewId)) return;
        const { orderId, orderViewId } = sheet;
        patchSheet(orderViewId, { error: null });
        try {
            const result = await rejectKeetaOrder(orderId, request);
            applyAnswer(result.state);
            const text = describeKeetaActionResult(result);
            patchSheet(orderViewId, text === null ? { open: false } : { error: text });
        } catch (failure) {
            patchSheet(orderViewId, { error: describeError(failure, REQUEST_FAILED) });
        } finally {
            endCall(orderViewId);
        }
    }, [applyAnswer, beginCall, endCall, patchSheet, sheet]);

    const showAutoAccepted = useCallback((orderViewId: string): void => {
        const text = `Keeta ${keetaNumber(orderViewId)} auto-accepted`;
        setNotices(previous => [...previous.filter(notice => notice.orderViewId !== orderViewId), { orderViewId, text }]);
        const running = noticeTimers.current.get(orderViewId);
        if (running !== undefined) window.clearTimeout(running);
        noticeTimers.current.set(
            orderViewId,
            window.setTimeout(() => {
                noticeTimers.current.delete(orderViewId);
                setNotices(previous => previous.filter(notice => notice.orderViewId !== orderViewId));
            }, AUTO_ACCEPT_NOTICE_MS)
        );
    }, []);

    const handlePush = useCallback((push: KeetaOrderPushTO): void => {
        const { orderViewId } = push.state;
        switch (push.event) {
            case "ACCEPT_FAILED":
            case "CANCEL_FAILED":
                if (isWaiting(orderViewId)) setFailure(orderViewId, describeFailedPush(push));
                break;
            case "AUTO_ACCEPTED":
                showAutoAccepted(orderViewId);
                break;
            default:
                // Every other push either leaves the stack alone or carries a state that takes its order off it.
                break;
        }
    }, [isWaiting, setFailure, showAutoAccepted]);

    useEffect(() => onPush(handlePush), [onPush, handlePush]);

    useEffect(() => {
        const timers = noticeTimers.current;
        return () => {
            timers.forEach(timer => window.clearTimeout(timer));
            timers.clear();
        };
    }, []);

    return { busy, failures, notices, sheet, accept, openReject, closeReject, confirmReject };
}
