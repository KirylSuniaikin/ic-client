import { useEffect, useState } from "react";
import { getOrderHistoryDetails } from "../../../../shared/api/public";
import { logger } from "../../../../shared/utils/logger";
import type { OrderHistoryDetails } from "../../../order/types";

export type OrderHistoryDetailsLoad =
    | { kind: "loading" }
    | { kind: "loaded"; details: OrderHistoryDetails }
    | { kind: "failed" };

/** Loads an order's versions and delivery facts once, when the info window that shows them mounts. */
export function useOrderHistoryDetails(orderId: string): OrderHistoryDetailsLoad {
    const [load, setLoad] = useState<OrderHistoryDetailsLoad>({ kind: "loading" });

    useEffect(() => {
        let active = true;
        setLoad({ kind: "loading" });
        (async (): Promise<void> => {
            try {
                const details = await getOrderHistoryDetails(orderId);
                if (active) setLoad({ kind: "loaded", details });
            } catch (error: unknown) {
                if (!active) return;
                logger.error("Order history details could not be loaded for order", orderId, error);
                setLoad({ kind: "failed" });
            }
        })();
        return () => {
            active = false;
        };
    }, [orderId]);

    return load;
}
