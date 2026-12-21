import * as React from "react";
import { Box, Typography } from "@mui/material";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import type { Order } from "../../../../order/types";
import OrderCard from "../../../orders/components/OrderCard";
import { useKeetaOutForDelivery } from "./useKeetaOutForDelivery";

interface KeetaOutForDeliveryProps {
    branchId: string;
    onDeleteClick: (order: Order) => void;
}

/** The end of the orders grid: a red line, then the Keeta orders on their way to the customer. */
export function KeetaOutForDelivery({ branchId, onDeleteClick }: KeetaOutForDeliveryProps): React.JSX.Element | null {
    const orders = useKeetaOutForDelivery(branchId);
    if (orders.length === 0) return null;

    return (
        <>
            <Box
                data-testid="keeta-out-for-delivery"
                sx={{ gridColumn: "1 / -1", borderTop: `3px solid ${BRAND_RED}`, mt: 1, pt: 1 }}
            >
                <Typography fontWeight={700} color={BRAND_RED}>Out for delivery</Typography>
            </Box>
            {orders.map(order => <OrderCard key={order.id} order={order} isHistory onDeleteClick={onDeleteClick} />)}
        </>
    );
}
