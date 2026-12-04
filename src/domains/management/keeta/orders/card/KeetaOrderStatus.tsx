import * as React from "react";
import { useEffect, useState } from "react";
import { Typography } from "@mui/material";
import type { Order } from "../../../../order/types";
import { useKeetaOrderFeedContext } from "../KeetaOrderFeedContext";

interface KeetaOrderStatusProps {
    order: Order;
}

/**
 * The order's status on its history card. The history list is read once, so Keeta's "delivered" is also taken
 * from the live feed: it usually arrives while the card is already on screen.
 */
export function KeetaOrderStatus({ order }: KeetaOrderStatusProps): React.JSX.Element {
    const { onPush } = useKeetaOrderFeedContext();
    const [delivered, setDelivered] = useState(false);

    useEffect(() => onPush(({ state }) => {
        if (String(state.orderId) === String(order.id) && state.state === "DELIVERED") setDelivered(true);
    }), [onPush, order.id]);

    return (
        <Typography variant="body2" data-testid="keeta-order-status">
            <strong>Status:</strong> {delivered ? "Delivered" : order.status}
        </Typography>
    );
}
