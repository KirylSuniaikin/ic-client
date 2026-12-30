// Assumed: the intake panel's z-index band is 1300 up to the sheets' 1350, and the column takes the first step above the full-screen dialogs (MUI Dialogs at 1300, which portal after the page and would otherwise paint over it).
import * as React from "react";
import { Box } from "@mui/material";
import { useIntakeBottom } from "../orders/intake/intakeFootprint";
import { TOP_CENTER_ALERT_SX } from "../shared/topCenterAlert";
import { KeetaNoticeAlert } from "./KeetaNoticeAlert";
import { useKeetaOrderNotices } from "./useKeetaOrderNotices";

/**
 * Below the admin top bar's bottom edge (about 73 px unscrolled: 16 px page padding + the 57 px bar), with an 8 px
 * gap, on every width. A single number, not a breakpoint map, so it clears the Keeta pill and the menu button
 * wherever they wrap.
 */
export const KEETA_NOTICES_TOP_PX = 80;
export const KEETA_NOTICES_GAP_PX = 12;
const COLUMN_BOTTOM_GAP_PX = 16;

interface KeetaOrderNoticesProps {
    /** The branch whose working-hours changes are announced too; null announces none. */
    branchId?: string | null;
}

/**
 * What staff must read about a Keeta order that is not theirs to decide on the spot: Keeta cancelled it, a
 * cancel or a ready did not reach Keeta, the rider's delivery was cancelled, a refund waits for the portal.
 * Mounted once, at the top of the admin page: on every screen of the kitchen tablet, and for a personal account
 * only while its order desk is on screen.
 *
 * A column at the top centre, newest on top, in the family and the band of the new-order panel: below the top
 * bar, and below that panel when it is showing. Above the page and the full-screen dialogs, below the sheets, so a
 * reason sheet opened from a card is never covered by it.
 */
export function KeetaOrderNotices({ branchId = null }: KeetaOrderNoticesProps): React.JSX.Element | null {
    const { notices, dismiss } = useKeetaOrderNotices(branchId);
    const intakeBottom = useIntakeBottom();
    if (notices.length === 0) return null;

    const top = Math.max(KEETA_NOTICES_TOP_PX, intakeBottom > 0 ? intakeBottom + KEETA_NOTICES_GAP_PX : 0);
    return (
        <Box
            data-testid="keeta-notices"
            sx={{
                ...TOP_CENTER_ALERT_SX,
                top: `${top}px`,
                // The column scrolls rather than leaving the screen; it floors at 0 when the panel fills the screen.
                maxHeight: `calc(100dvh - ${top}px - ${COLUMN_BOTTOM_GAP_PX}px)`,
                gap: 1,
                pointerEvents: "none",
            }}
        >
            {notices.map(notice => (
                <KeetaNoticeAlert key={notice.id} notice={notice} onClose={dismiss} />
            ))}
        </Box>
    );
}
