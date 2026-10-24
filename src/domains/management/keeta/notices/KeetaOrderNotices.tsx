// Assumed: the intake's z-index band is 1300 up to the sheets' 1350, and the column takes the first step above the full-screen dialogs (MUI Dialogs at 1300, which portal after the page and would otherwise paint over it).
import * as React from "react";
import { Box } from "@mui/material";
import { KeetaNoticeAlert } from "./KeetaNoticeAlert";
import { useKeetaOrderNotices } from "./useKeetaOrderNotices";

/**
 * What staff must read about a Keeta order that is not theirs to decide on the spot: Keeta cancelled it, a
 * cancel or a ready did not reach Keeta, the rider's delivery was cancelled, a refund waits for the portal.
 * Mounted once, at the top of the admin page, so a notice reaches staff on every tab.
 *
 * A column at the bottom left, newest on top, in the band of the new-order panel: above the page and the
 * full-screen dialogs, below the sheets, so a reason sheet opened from a card is never covered by it.
 */
export function KeetaOrderNotices(): React.JSX.Element | null {
    const { notices, dismiss } = useKeetaOrderNotices();
    if (notices.length === 0) return null;

    return (
        <Box
            data-testid="keeta-notices"
            sx={{
                position: "fixed",
                left: 0,
                bottom: 0,
                right: { xs: 0, sm: "auto" },
                width: { sm: 452 },
                maxHeight: "100dvh",
                overflowY: "auto",
                boxSizing: "border-box",
                // The 16 px gutter lives in the column, so the alerts' shadows are not clipped by its scroll.
                p: 2,
                display: "flex",
                flexDirection: "column",
                gap: 1,
                pointerEvents: "none",
                zIndex: theme => theme.zIndex.modal + 1,
            }}
        >
            {notices.map(notice => (
                <KeetaNoticeAlert key={notice.id} notice={notice} onClose={dismiss} />
            ))}
        </Box>
    );
}
