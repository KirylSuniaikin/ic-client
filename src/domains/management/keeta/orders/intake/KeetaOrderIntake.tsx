// Assumed: the panel sits at theme.zIndex.modal + 1, not at exactly 1300: the full-screen dialogs it must stay above are portaled after the page at exactly 1300.
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Alert, Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { useAlertAudio } from "../../../_shared/hooks/useAlertAudio";
import { KeetaReasonSheet } from "../components/KeetaReasonSheet";
import { useKeetaOrderFeedContext } from "../KeetaOrderFeedContext";
import { TOP_CENTER_ALERT_SX } from "../../shared/topCenterAlert";
import type { KeetaOrderStateTO } from "../types";
import { KeetaIntakeCard } from "./KeetaIntakeCard";
import { publishIntakeBottom } from "./intakeFootprint";
import { newestOf, oldestFirst } from "./intakeStack";
import { keetaNumber } from "./keetaNumber";
import { useKeetaIntake } from "./useKeetaIntake";

/**
 * Where the panel starts: the top of the screen, as the Jahez alert (ExternalOrderAlert, an MUI Snackbar at the
 * top centre) does, so a new order is an alert over the top bar and not a card in a corner.
 */
const PANEL_TOP_PX = { xs: 8, sm: 24 };
const PANEL_BOTTOM_GAP_PX = 32;

const PANEL_SX = {
    ...TOP_CENTER_ALERT_SX,
    top: PANEL_TOP_PX,
    maxHeight: `calc(100dvh - ${PANEL_BOTTOM_GAP_PX}px)`,
    gap: 1.5,
} satisfies SxProps<Theme>;

const NOTICE_SX = { flexShrink: 0, borderRadius: 3, boxShadow: "0 4px 12px rgba(0,0,0,0.12)" } satisfies SxProps<Theme>;

const NO_ORDERS: KeetaOrderStateTO[] = [];

/**
 * The New Keeta orders that wait for staff (D2): a panel of cards, oldest first, wherever the page follows orders, each with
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

    // Tells the notices column where the panel ends, so it stacks below. A callback ref: it fires with null when the
    // panel unmounts or the component renders null, which is when 0 must be published.
    const observerRef = useRef<ResizeObserver | null>(null);
    const measurePanel = useCallback((panel: HTMLElement | null): void => {
        observerRef.current?.disconnect();
        observerRef.current = null;
        if (panel === null) {
            publishIntakeBottom(0);
            return;
        }
        const measure = (): void => publishIntakeBottom(panel.getBoundingClientRect().bottom);
        measure();
        if (typeof ResizeObserver === "undefined") return;
        observerRef.current = new ResizeObserver(measure);
        observerRef.current.observe(panel);
    }, []);

    if (enabled !== true || (stack.length === 0 && intake.notices.length === 0)) return null;

    const sheet = intake.sheet;
    return (
        <>
            <Box role="region" aria-label="New Keeta orders" data-testid="keeta-intake-panel" sx={PANEL_SX} ref={measurePanel}>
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
