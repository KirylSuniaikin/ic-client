import * as React from "react";
import { Box, Typography } from "@mui/material";
import { KEETA_CARD_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "./keetaStyles";

interface KeetaCardProps {
    title: string;
    subtitle?: string;
    actions?: React.ReactNode;
    testId?: string;
    children: React.ReactNode;
}

/** One white card of the Keeta screens: a title row (with optional actions) over its content. */
export function KeetaCard({ title, subtitle, actions, testId, children }: KeetaCardProps): React.JSX.Element {
    return (
        <Box component="section" data-testid={testId} sx={KEETA_CARD_SX}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: subtitle ? 0.5 : 1.5 }}>
                <Typography component="h2" sx={{ fontWeight: 700, fontSize: "1rem", color: KEETA_TEXT, flexGrow: 1 }}>
                    {title}
                </Typography>
                {actions}
            </Box>
            {subtitle && (
                <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mb: 1.5 }}>
                    {subtitle}
                </Typography>
            )}
            {children}
        </Box>
    );
}

interface KeetaFactProps {
    label: string;
    testId?: string;
    children: React.ReactNode;
}

/** A label over its value, for the fact grids inside a card. */
export function KeetaFact({ label, testId, children }: KeetaFactProps): React.JSX.Element {
    return (
        <Box data-testid={testId} sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", lineHeight: 1.3 }}>
                {label}
            </Typography>
            <Typography variant="body2" component="div" sx={{ color: KEETA_TEXT, fontWeight: 600, wordBreak: "break-word" }}>
                {children}
            </Typography>
        </Box>
    );
}

/** Responsive grid for a card's facts. */
export function KeetaFactGrid({ children }: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" }, gap: 1.5 }}>
            {children}
        </Box>
    );
}
