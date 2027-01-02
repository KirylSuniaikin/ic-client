import React from "react";
import { Box, Typography, Switch } from "@mui/material";

import { setOrderSoundMuted, useOrderSoundMuted } from "../../_shared/utils/orderSound";

/**
 * The order sound of this device. Kept on the device, not on the branch: a kitchen with several
 * tablets wants one of them to ring, and the tablets share one branch and often one account.
 */
export default function OrderSoundSwitch(): JSX.Element {
    const muted = useOrderSoundMuted();

    return (
        <Box
            sx={{
                backgroundColor: "#fff",
                borderRadius: 2,
                boxShadow: "0 1px 4px rgba(0,0,0,0.1)",
                p: 2,
                mb: 2,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
            }}
        >
            <Typography variant="h6" fontWeight="bold" sx={{ pr: 2 }}>
                Order sound on this device
            </Typography>
            <Switch
                checked={!muted}
                onChange={(e) => setOrderSoundMuted(!e.target.checked)}
                slotProps={{ input: { "aria-label": "Order sound on this device" } }}
            />
        </Box>
    );
}
