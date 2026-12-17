import type { SxProps, Theme } from "@mui/material";

/**
 * The horizontal placement and band shared by the new-order panel and the notices column, so both sit in the
 * same top-centre family without a second copy of the numbers. Each adds its own `top`, height and gap.
 *
 * The z-index is one above the full-screen management dialogs, which MUI portals after the page at exactly
 * theme.zIndex.modal (1300), and below the sheets (1350), so a reason sheet opens above both.
 */
export const TOP_CENTER_ALERT_SX = {
    position: "fixed",
    left: "50%",
    transform: "translateX(-50%)",
    // The Jahez alert's width.
    width: "85vw",
    maxWidth: 600,
    overflowY: "auto",
    zIndex: (theme: Theme) => theme.zIndex.modal + 1,
    display: "flex",
    flexDirection: "column",
} satisfies SxProps<Theme>;
