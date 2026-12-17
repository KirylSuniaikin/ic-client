import * as React from "react";
import { Box, Switch, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { ADMIN_CONTROL_OFF, ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "./adminStyles";

export type AdminSwitchSize = "medium" | "small";

export interface AdminSwitchProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    /** Accessible name of the <input role="switch">. Required unless the switch sits inside a <label>. */
    ariaLabel?: string;
    /** On the <input>. */
    testId?: string;
    /** medium 44×24 (default), small 36×20 (toolbars, grid cells). */
    size?: AdminSwitchSize;
}

export interface AdminSwitchRowProps {
    label: string;
    /** Defaults to `label`. */
    ariaLabel?: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
    /** On the <input>; the row itself gets `${testId}-row`. */
    testId: string;
    /** Rendered between the label and the switch (e.g. a branch status chip). */
    children?: React.ReactNode;
}

const DIMENSIONS = {
    medium: { width: 44, height: 24, thumb: 20 },
    small: { width: 36, height: 20, thumb: 16 },
} satisfies Record<AdminSwitchSize, { width: number; height: number; thumb: number }>;

const THUMB_INSET = 2;

function switchSx(size: AdminSwitchSize, disabled: boolean): SxProps<Theme> {
    const { width, height, thumb } = DIMENSIONS[size];
    const travel = width - thumb - THUMB_INSET * 2;
    return (theme: Theme) => {
        const motion = { duration: 180, easing: theme.transitions.easing.easeInOut };
        return {
            width,
            height,
            padding: 0,
            m: 0,
            overflow: "visible",
            display: "inline-flex",
            flexShrink: 0,
            alignSelf: "center",
            ...(disabled ? { opacity: 0.45, cursor: "not-allowed" } : {}),
            "& .MuiSwitch-switchBase": {
                padding: 0,
                top: THUMB_INSET,
                left: THUMB_INSET,
                color: "#fff",
                transition: theme.transitions.create(["transform"], motion),
                "&:hover": { backgroundColor: "transparent" },
                "&.Mui-checked": {
                    color: "#fff",
                    // Physical on purpose: under Arabic, stylis-plugin-rtl mirrors both this travel and the `left`
                    // inset, so the thumb ends at the inline end with no direction code here.
                    transform: `translateX(${travel}px)`,
                    "&:hover": { backgroundColor: "transparent" },
                },
                "&.Mui-checked + .MuiSwitch-track": {
                    backgroundColor: theme.palette.primary.main,
                    opacity: 1,
                },
                // MUI fades a disabled thumb and track; the root's own opacity does that here, so the colours hold.
                "&.Mui-disabled": { color: "#fff" },
                "&.Mui-disabled + .MuiSwitch-track": { opacity: 1 },
                "&.Mui-focusVisible + .MuiSwitch-track": { boxShadow: `0 0 0 3px ${alpha(BRAND_RED, 0.3)}` },
                "@media (prefers-reduced-motion: reduce)": { transition: "none" },
            },
            "& .MuiSwitch-input": { cursor: disabled ? "not-allowed" : "pointer" },
            "& .MuiSwitch-thumb": {
                width: thumb,
                height: thumb,
                backgroundColor: "#fff",
                boxShadow: "0 1px 3px rgba(15,23,42,0.25)",
            },
            "& .MuiSwitch-track": {
                borderRadius: 999,
                opacity: 1,
                backgroundColor: ADMIN_CONTROL_OFF,
                transition: theme.transitions.create(["background-color", "filter"], motion),
                "@media (prefers-reduced-motion: reduce)": { transition: "none" },
            },
            ...(disabled ? {} : { "&:hover .MuiSwitch-track": { filter: "brightness(0.94)" } }),
        };
    };
}

/** The admin's iOS-style switch: brand red when on, a clear neutral grey when off, white thumb. */
export function AdminSwitch({ checked, onChange, disabled = false, ariaLabel, testId, size = "medium" }: AdminSwitchProps): React.JSX.Element {
    // A variable, not an inline literal: the typed slot has no index signature, so a literal would refuse
    // data-testid. Passing slotProps.input replaces MUI's own role="switch", so it is restated.
    const inputProps = { role: "switch", "aria-label": ariaLabel, "data-testid": testId };
    return (
        <Switch
            checked={checked}
            disabled={disabled}
            disableRipple
            // A disabled input never changes in a browser, but a synthetic click (jsdom, scripted events) still flips it.
            onChange={(_, next) => {
                if (!disabled) onChange(next);
            }}
            slotProps={{ input: inputProps }}
            sx={switchSx(size, disabled)}
        />
    );
}

/** A bordered row whose whole surface is the switch's label: clicking the text toggles it. */
export function AdminSwitchRow({ label, ariaLabel, checked, disabled = false, onChange, testId, children }: AdminSwitchRowProps): React.JSX.Element {
    return (
        <Box
            component="label"
            data-testid={`${testId}-row`}
            sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1.5,
                minHeight: 48,
                px: 2,
                py: 1,
                border: `1px solid ${ADMIN_HAIRLINE}`,
                borderRadius: 3,
                bgcolor: "#fff",
                cursor: disabled ? "default" : "pointer",
                ...(disabled ? {} : { "&:hover": { borderColor: ADMIN_CONTROL_OFF } }),
            }}
        >
            <Typography
                component="span"
                sx={{
                    fontWeight: 600,
                    fontSize: "0.95rem",
                    color: disabled ? ADMIN_TEXT_MUTED : ADMIN_TEXT,
                    flexGrow: 1,
                    minWidth: 0,
                    overflowWrap: "anywhere",
                    textAlign: "start",
                }}
            >
                {label}
            </Typography>
            {children}
            <AdminSwitch checked={checked} onChange={onChange} disabled={disabled} ariaLabel={ariaLabel ?? label} testId={testId} />
        </Box>
    );
}
