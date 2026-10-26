import * as React from "react";
import { Box, Switch, Typography } from "@mui/material";
import { ADMIN_HAIRLINE, ADMIN_TEXT } from "../../../_shared/components/adminStyles";
import { BRAND_SWITCH_SX } from "../../../_shared/components/roundedSelect";

interface ItemSwitchRowProps {
    label: string;
    /** The switch's accessible name, when it says more than the visible label. */
    ariaLabel?: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
    /** On the switch's own `<input>`. */
    testId: string;
    /** Sits between the label and the switch (a branch's status chip). */
    children?: React.ReactNode;
}

/** A bordered row of the item editor: a label, optionally something about it, and a switch. */
export function ItemSwitchRow({ label, ariaLabel, checked, disabled, onChange, testId, children }: ItemSwitchRowProps): React.JSX.Element {
    // A variable, not an inline literal: the typed slot has no index signature, so a literal would refuse data-testid.
    const inputProps = { role: "switch", "aria-label": ariaLabel ?? label, "data-testid": testId };
    return (
        <Box
            sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                border: `1px solid ${ADMIN_HAIRLINE}`,
                borderRadius: 3,
                px: 2,
                py: 0.5,
            }}
        >
            <Typography sx={{ fontWeight: 600, fontSize: "0.95rem", color: ADMIN_TEXT, flexGrow: 1, minWidth: 0, wordBreak: "break-word" }}>
                {label}
            </Typography>
            {children}
            <Switch
                checked={checked}
                disabled={disabled}
                onChange={(_, next) => onChange(next)}
                // Passing slotProps.input replaces MUI's own role="switch", so it is restated.
                slotProps={{ input: inputProps }}
                sx={BRAND_SWITCH_SX}
            />
        </Box>
    );
}
