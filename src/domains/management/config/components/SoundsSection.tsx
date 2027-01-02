import React from "react";
import { Box, Typography, Switch } from "@mui/material";

import { closingReminderSound, orderSound } from "../../_shared/utils/deviceSounds";
import type { DeviceSound } from "../../_shared/utils/deviceSounds";

function SoundSwitch({ label, sound }: { label: string; sound: DeviceSound }): JSX.Element {
    const muted = sound.useMuted();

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
                {label}
            </Typography>
            <Switch
                checked={!muted}
                onChange={(e) => sound.setMuted(!e.target.checked)}
                slotProps={{ input: { "aria-label": label } }}
            />
        </Box>
    );
}

/**
 * The sounds of this device. Kept on the device, not on the branch: a kitchen with several tablets
 * wants one of them to ring, and the tablets share one branch and often one account.
 */
export default function SoundsSection(): JSX.Element {
    return (
        <>
            <SoundSwitch label="Order sound" sound={orderSound} />
            <SoundSwitch label="Closing reminder" sound={closingReminderSound} />
        </>
    );
}
