// Assumed: the panel sits at theme.zIndex.modal + 1, not at exactly 1300: the full-screen dialogs it must stay above are portaled after the page at exactly 1300.
import { useEffect, useMemo, useRef } from "react";
import { Alert, Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { useAlertAudio } from "../../../_shared/hooks/useAlertAudio";
import { KeetaReasonSheet } from "../components/KeetaReasonSheet";
import { useKeetaOrderFeedContext } from "../KeetaOrderFeedContext";
import type { KeetaOrderStateTO } from "../types";
import { KeetaIntakeCard } from "./KeetaIntakeCard";
import { newestOf, oldestFirst } from "./intakeStack";
import { keetaNumber } from "./keetaNumber";
import { useKeetaIntake } from "./useKeetaIntake";

/**
 * Where the panel starts. The admin top bar is about 57 px tall and starts 16 px down the page (the page's own
 * padding), so this clears it with its menu and branch controls both when the page is at the top and when the
 * bar has stuck to the top of the screen.
 */
const PANEL_TOP_PX = 80;
const PANEL_GUTTER_PX = 8;

const PANEL_SX = {
    position: "fixed",
    top: PANEL_TOP_PX,
    // Phones: the whole width less a gutter on each side. Wider screens: a column against the right edge.
    left: { xs: PANEL_GUTTER_PX, sm: "auto" },
    right: { xs: PANEL_GUTTER_PX, sm: 16 },
    width: { sm: 380 },
    maxHeight: `calc(100dvh - ${PANEL_TOP_PX + PANEL_GUTTER_PX}px)`,
    overflowY: "auto",
    // One above the full-screen management dialogs, which MUI portals after the page at exactly
    // theme.zIndex.modal (1300) and which would cover a panel at the same level, and below the sheets
    // (SHEET_Z_INDEX, 1350), so that the reject sheet and the nav drawer open above it.
    zIndex: (theme: Theme) => theme.zIndex.modal + 1,
    display: "flex",
    flexDirection: "column",
    gap: 1.5,
} satisfies SxProps<Theme>;

const NOTICE_SX = { flexShrink: 0, borderRadius: 3, boxShadow: "0 4px 12px rgba(0,0,0,0.12)" } satisfies SxProps<Theme>;

const NO_ORDERS: KeetaOrderStateTO[] = [];

/**
 * The New Keeta orders that wait for staff (D2): a panel of cards, oldest first, on every admin tab, each with
 * its items, its total, the countdowns, and Accept and Reject (D6). It renders nothing while the integration is
 * off or nothing waits, and it makes its own sound, separate from the board's.
 */
export function KeetaOrderIntake(): JSX.Element | null {
    const { enabled, newOrders, applyState, onPush } = useKeetaOrderFeedContext();
    // A panel that is not shown is not heard either, whatever list it was handed.
    const waiting = enabled === true ? newOrders : NO_ORDERS;
    const stack = useMemo(() => oldestFirst(waiting), [waiting]);
    const newest = useMemo(() => newestOf(stack), [stack]);
    const intake = useKeetaIntake(stack, applyState, onPush);

    // The sound starts from the beginning whenever the newest order changes, and loops until nothing waits.
    const { stopSound } = useAlertAudio(newest, null);
    const stopSoundRef = useRef(stopSound);
    stopSoundRef.current = stopSound;
    const somethingWaits = newest !== null;
    useEffect(() => {
        if (!somethingWaits) return undefined;
        // Runs when the stack empties, and when the panel goes away while orders wait (the page blanks itself
        // while it loads): either way the loop must not outlive the orders it announces, and a looping sound
        // nobody holds a handle to could never be stopped.
        return () => stopSoundRef.current();
    }, [somethingWaits]);

    if (enabled !== true || (stack.length === 0 && intake.notices.length === 0)) return null;

    const sheet = intake.sheet;
    return (
        <>
            <Box role="region" aria-label="New Keeta orders" data-testid="keeta-intake-panel" sx={PANEL_SX}>
                {stack.map(order => (
                    <KeetaIntakeCard
                        key={order.orderViewId}
                        state={order}
                        busy={intake.busy.has(order.orderViewId)}
                        failure={intake.failures.get(order.orderViewId) ?? null}
                        onAccept={state => {
                            void intake.accept(state);
                        }}
                        onReject={intake.openReject}
                    />
                ))}
                {intake.notices.map(notice => (
                    <Alert key={notice.orderViewId} severity="success" data-testid="keeta-intake-notice" sx={NOTICE_SX}>
                        {notice.text}
                    </Alert>
                ))}
            </Box>
            <KeetaReasonSheet
                open={sheet !== null && sheet.open}
                title={sheet === null ? "Reject Keeta order" : `Reject Keeta order ${keetaNumber(sheet.orderViewId)}`}
                confirmLabel="Reject order"
                busy={sheet !== null && intake.busy.has(sheet.orderViewId)}
                error={sheet === null ? null : sheet.error}
                onConfirm={request => {
                    void intake.confirmReject(request);
                }}
                onClose={intake.closeReject}
                testId="keeta-intake-reject-sheet"
            />
        </>
    );
}
