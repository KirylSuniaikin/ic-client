import * as React from "react";
import { Box } from "@mui/material";
import { ADMIN_HAIRLINE } from "./adminStyles";
import { SHEET_PHONE_BOTTOM_PADDING } from "./ResponsiveSheet";

interface SheetFooterProps {
    /** What stays readable beside the buttons, e.g. the cost. */
    summary?: React.ReactNode;
    /** The buttons. */
    children: React.ReactNode;
    testId?: string;
}

/**
 * The bar pinned to the bottom of a ResponsiveSheet while its body scrolls, so Save is never out of reach. Render it
 * last in the sheet's body: it cancels the sheet's own side and bottom padding to sit flush with the edges.
 */
export function SheetFooter({ summary, children, testId }: SheetFooterProps): React.JSX.Element {
    return (
        <Box
            data-testid={testId}
            sx={{
                position: "sticky",
                bottom: 0,
                zIndex: 2,
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                mt: 2,
                mx: -3,
                mb: { xs: `calc(-1 * ${SHEET_PHONE_BOTTOM_PADDING})`, sm: -3 },
                px: 3,
                pt: 1.5,
                pb: { xs: "calc(12px + env(safe-area-inset-bottom))", sm: 1.5 },
                backgroundColor: "#fff",
                borderTop: `1px solid ${ADMIN_HAIRLINE}`,
            }}
        >
            <Box sx={{ flex: 1, minWidth: 0 }}>{summary}</Box>
            <Box sx={{ display: "flex", gap: 1, flexShrink: 0 }}>{children}</Box>
        </Box>
    );
}
