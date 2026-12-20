import { useEffect, useState } from "react";
import type { StompSubscription } from "@stomp/stompjs";
import { getHistory } from "../../../../../shared/api/public";
import { connectSocket, socket } from "../../../../../shared/api/socket";
import { logger } from "../../../../../shared/utils/logger";
import { minutesSinceBahrain } from "../../../../../shared/utils/timeUtils";
import type { Order } from "../../../../order/types";
import { useKeetaOrderFeedContext } from "../KeetaOrderFeedContext";

const PAGE_SIZE = 50;
// Keeta never reports some orders as delivered; without a limit they would stay on the board for good.
const MAX_AGE_MINUTES = 12 * 60;

function isPickedUpFrame(body: string): boolean {
    try {
        return (JSON.parse(body) as { status?: unknown } | null)?.status === "Picked Up";
    } catch (error) {
        logger.warn("[KEETA] An order status message was not JSON", error);
        return false;
    }
}

/**
 * The branch's Keeta orders that have left the kitchen and that Keeta has not reported delivered. The orders come
 * from the history, read again whenever one is picked up; the live Keeta feed forgets an order once it is delivered
 * or cancelled, which is what takes it off this list.
 */
export function useKeetaOutForDelivery(branchId: string): Order[] {
    const { isOpenApiOrder } = useKeetaOrderFeedContext();
    const [pickedUp, setPickedUp] = useState<Order[]>([]);

    useEffect(() => {
        let latestRequest = 0;
        let subscription: StompSubscription | undefined;
        setPickedUp([]);

        const load = async (): Promise<void> => {
            const request = ++latestRequest;
            try {
                const { orders } = await getHistory({ branchId, page: 0, size: PAGE_SIZE });
                if (request !== latestRequest) return;
                setPickedUp(orders.filter(order => order.order_type === "Keeta"
                    && order.status === "Picked Up"
                    && minutesSinceBahrain(order.order_created) < MAX_AGE_MINUTES));
            } catch (error) {
                logger.warn("[KEETA] The orders out for delivery could not be read", error);
            }
        };

        // Runs on every (re)connection, and at once when the socket is already up.
        const unregister = connectSocket(() => {
            subscription?.unsubscribe();
            subscription = socket.subscribe(`/topic/${branchId}/order-status-updated`, frame => {
                if (isPickedUpFrame(frame.body)) void load();
            });
            void load();
        });

        return () => {
            latestRequest = -1;
            unregister();
            subscription?.unsubscribe();
        };
    }, [branchId]);

    return pickedUp.filter(order => isOpenApiOrder(order.id));
}
