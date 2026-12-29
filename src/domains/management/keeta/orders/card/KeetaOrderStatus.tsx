import * as React from "react";
import { useEffect, useState } from "react";
import { Typography } from "@mui/material";
import type { Order } from "../../../../order/types";
import { useKeetaOrderFeedContext } from "../KeetaOrderFeedContext";

interface KeetaOrderStatusProps {
    order: Order;
}

/**
 * The order's status as its history shows it. The history list is read once, so Keeta's "delivered" is also taken
 * from the live feed: it usually arrives while the order is already on screen.
 */
export function useKeetaOrderStatusLabel(order: Order): string {
    const { onPush, isOpenApiOrder } = useKeetaOrderFeedContext();
    const [delivered, setDelivered] = useState(false);

    useEffect(() => onPush(({ state }) => {
        if (String(state.orderId) === String(order.id) && state.state === "DELIVERED") setDelivered(true);
    }), [onPush, order.id]);

    // The feed holds an order until Keeta reports it delivered or cancelled.
    const outForDelivery = order.status === "Picked Up" && isOpenApiOrder(order.id);
    if (delivered) return "Delivered";
    return outForDelivery ? "Out for delivery" : order.status;
}

export function KeetaOrderStatus({ order }: KeetaOrderStatusProps): React.JSX.Element {
    const status = useKeetaOrderStatusLabel(order);

    return (
        <Typography variant="body2" data-testid="keeta-order-status">
            <strong>Status:</strong> {status}
        </Typography>
    );
}
