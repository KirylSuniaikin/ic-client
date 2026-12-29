import * as React from "react";
import { Box, Typography } from "@mui/material";

/** The small upper-case heading over a block of an info window. */
export function InfoSectionTitle({ children }: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Typography
            component="h3"
            sx={{
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "text.secondary",
                mt: 2.5,
                mb: 1,
            }}
        >
            {children}
        </Typography>
    );
}

/** A list of label/value pairs: the label on the left, the value against the right edge. */
export function InfoRows({ children }: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Box
            component="dl"
            sx={{
                m: 0,
                display: "grid",
                gridTemplateColumns: "auto minmax(0, 1fr)",
                columnGap: 2,
                rowGap: 0.5,
                fontVariantNumeric: "tabular-nums",
            }}
        >
            {children}
        </Box>
    );
}

interface InfoRowProps {
    label: string;
    testId?: string;
    children: React.ReactNode;
}

export function InfoRow({ label, testId, children }: InfoRowProps): React.JSX.Element {
    return (
        <>
            <Typography component="dt" variant="body2" sx={{ color: "text.secondary" }}>
                {label}
            </Typography>
            <Typography
                component="dd"
                variant="body2"
                data-testid={testId}
                sx={{ m: 0, textAlign: "right", overflowWrap: "anywhere" }}
            >
                {children}
            </Typography>
        </>
    );
}
