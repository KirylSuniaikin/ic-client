import type { FC } from "react";
import { Box, Typography } from "@mui/material";
import HandoffCard from "./HandoffCard";
import type { HandoffStationProps } from "../types";

/** Orders ready at the pass. Board data (paid, courier, parts) is joined by id — flag F1. */
const HandoffStation: FC<HandoffStationProps> = ({ tickets, orders, onPay, onPickedUp }) => (
    <Box data-testid="handoff-station">
        {tickets.length === 0 && (
            <Typography data-testid="handoff-empty" sx={{ color: "#7a746d", p: 2, textAlign: "center" }}>
                Nothing waiting for hand-off
            </Typography>
        )}
        <Box
            sx={{
                display: "grid",
                gap: 1.25,
                // One column on a phone, as many ~190px cards as fit on a tablet / PC.
                gridTemplateColumns: { xs: "1fr", sm: "repeat(auto-fill, minmax(190px, 1fr))" },
            }}
        >
            {tickets.map(t => (
                <HandoffCard
                    key={t.orderId}
                    ticket={t}
                    order={orders.find(o => o.id === String(t.orderId))}
                    onPay={onPay}
                    onPickedUp={onPickedUp}
                />
            ))}
        </Box>
    </Box>
);

export default HandoffStation;
