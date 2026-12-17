import { useState } from "react";
import { cancelKeetaOrder } from "../../../../../shared/api/keetaOrders";
import { logger } from "../../../../../shared/utils/logger";
import { useAuth } from "../../../../auth/context/AuthProvider";
import { isManagerRole } from "../../../../auth/types";
import type { Order } from "../../../../order/types";
import { describeError } from "../../utils/keetaFormat";
import { useKeetaOrderFeedContext } from "../KeetaOrderFeedContext";
import type { KeetaCancelRequest } from "../types";
import { describeKeetaActionResult, isKeetaActionDone } from "../utils/keetaOrderText";

export interface KeetaCancel {
    /** The reason sheet is on screen. */
    sheetOpen: boolean;
    /** The cancel is with Keeta. */
    busy: boolean;
    /** Why the last attempt did not take, kept on the sheet so staff read why the order stayed. */
    error: string | null;
    /** Someone who may not cancel tapped the trash: the card says so. */
    managerOnlyShown: boolean;
    /** The trash icon of an Open-API card. */
    begin: () => void;
    confirm: (request: KeetaCancelRequest) => void;
    closeSheet: () => void;
    dismissManagerOnly: () => void;
}

/**
 * Cancelling an Open-API Keeta order from its card. The backend refuses a plain delete of an order that is
 * still live on Keeta, so the card's trash comes here instead: a manager picks Keeta's reason and the cancel
 * goes through Keeta, anyone else is told it is a manager's job.
 *
 * The card leaves the board by the backend's own /order-cancelled frame. `onKeetaCancelled` is for a list that
 * no frame feeds (the history), which drops the card once Keeta has taken the cancel.
 */
export function useKeetaCancel(order: Order, onKeetaCancelled?: (order: Order) => void): KeetaCancel {
    const { role } = useAuth();
    const { applyState } = useKeetaOrderFeedContext();
    const [sheetOpen, setSheetOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [managerOnlyShown, setManagerOnlyShown] = useState(false);

    const begin = (): void => {
        if (!isManagerRole(role)) {
            setManagerOnlyShown(true);
            return;
        }
        setError(null);
        setSheetOpen(true);
    };

    const send = async (request: KeetaCancelRequest): Promise<void> => {
        setBusy(true);
        setError(null);
        try {
            const result = await cancelKeetaOrder(Number(order.id), request);
            if (result.state !== null) applyState(result.state);
            if (isKeetaActionDone(result.outcome)) {
                setSheetOpen(false);
                onKeetaCancelled?.(order);
            } else {
                setError(describeKeetaActionResult(result));
            }
        } catch (failure) {
            logger.warn("[KEETA] The cancel of an order could not be sent", failure);
            setError(describeError(failure, "Request failed"));
        } finally {
            setBusy(false);
        }
    };

    return {
        sheetOpen,
        busy,
        error,
        managerOnlyShown,
        begin,
        confirm: request => {
            void send(request);
        },
        closeSheet: () => setSheetOpen(false),
        dismissManagerOnly: () => setManagerOnlyShown(false),
    };
}
