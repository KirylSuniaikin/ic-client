// Assumed: "N item(s)" in the unrecognised-items warning is the literal copy, not a plural to inflect.
import { Alert, Box, Button, CircularProgress, Paper, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import CancelIcon from "@mui/icons-material/Cancel";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { KEETA_TEXT_MUTED } from "../../components/keetaStyles";
import type { KeetaOrderStateTO } from "../types";
import { KeetaIntakeCountdown } from "./KeetaIntakeCountdown";
import { KeetaIntakeLines } from "./KeetaIntakeLines";
import { keetaNumber } from "./keetaNumber";

// The look of the Jahez alert (ExternalOrderAlert), so staff meet one kind of popup for every aggregator's new order.
const ALERT_RED = "#E44B4C";

const CARD_SX = {
    borderRadius: 3,
    p: 2,
    px: 3,
    backgroundColor: "#fff",
    boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
    // The panel scrolls when its cards are taller than the screen; they must not be squeezed to fit it.
    flexShrink: 0,
} satisfies SxProps<Theme>;

const ACCEPT_BUTTON_SX = {
    borderRadius: 4,
    textTransform: "none",
    flex: 1,
    backgroundColor: ALERT_RED,
    color: "white",
    borderColor: "white",
    "&:hover": { backgroundColor: "#c73c3d", borderColor: "white" },
} satisfies SxProps<Theme>;

const REJECT_BUTTON_SX = {
    borderRadius: 4,
    textTransform: "none",
    flex: 1,
    borderColor: ALERT_RED,
    color: ALERT_RED,
    "&:hover": { borderColor: ALERT_RED },
} satisfies SxProps<Theme>;

interface KeetaIntakeCardProps {
    state: KeetaOrderStateTO;
    /** A call of this card (an accept, or a reject from its sheet) is running. */
    busy: boolean;
    /** Why the last attempt on this order did not work, shown until the next tap. */
    failure: string | null;
    onAccept: (state: KeetaOrderStateTO) => void;
    onReject: (state: KeetaOrderStateTO) => void;
}

/**
 * One New Keeta order waiting for staff: what was ordered, what it costs, how long until Keeta or the server
 * decides for them, and the two ways to decide. It shows only what the state it is given says; the panel
 * decides when the order leaves.
 */
export function KeetaIntakeCard({ state, busy, failure, onAccept, onReject }: KeetaIntakeCardProps): JSX.Element {
    const id = state.orderViewId;
    // Either a call of ours or one the backend already holds (an auto-accept, a retry): a second one would
    // only be answered "in progress".
    const sending = busy || state.pendingAction !== null;
    // An order without its row cannot be accepted or rejected: both endpoints take our order id.
    const locked = sending || state.orderId === null;

    return (
        <Paper elevation={3} data-testid={`keeta-intake-card-${id}`} sx={CARD_SX}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                {`Keeta Order: ${keetaNumber(id)}`}
            </Typography>
            {state.total && (
                <Typography variant="body2" data-testid={`keeta-intake-total-${id}`}>
                    {`Total price: ${state.total} BHD`}
                </Typography>
            )}

            {state.autoAcceptAt && (
                <KeetaIntakeCountdown
                    endsAt={state.autoAcceptAt}
                    counting="Auto-accept in"
                    over="Auto-accepting…"
                    testId={`keeta-intake-auto-accept-${id}`}
                />
            )}
            {state.confirmDeadline && (
                <KeetaIntakeCountdown
                    endsAt={state.confirmDeadline}
                    counting="Keeta cancels in"
                    over="Past Keeta's deadline"
                    testId={`keeta-intake-deadline-${id}`}
                />
            )}

            <Box sx={{ mt: 2 }}>
                <KeetaIntakeLines lines={state.lines} />
            </Box>

            {state.unmappedLines > 0 && (
                <Alert severity="warning" data-testid={`keeta-intake-unmapped-${id}`} sx={{ mt: 1, borderRadius: 3 }}>
                    {`${state.unmappedLines} item(s) not recognised, check before accepting`}
                </Alert>
            )}

            {sending && (
                <Box
                    data-testid={`keeta-intake-sending-${id}`}
                    sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1.5, color: KEETA_TEXT_MUTED }}
                >
                    <CircularProgress size={14} color="inherit" />
                    <Typography variant="body2">Sending to Keeta…</Typography>
                </Box>
            )}

            {failure !== null && (
                <Alert severity="error" data-testid={`keeta-intake-failure-${id}`} sx={{ mt: 1.5, borderRadius: 3 }}>
                    {failure}
                </Alert>
            )}

            <Box sx={{ display: "flex", gap: 2, mt: 1 }}>
                <Button
                    variant="outlined"
                    startIcon={<CheckCircleIcon />}
                    disabled={locked}
                    onClick={() => onAccept(state)}
                    sx={ACCEPT_BUTTON_SX}
                    data-testid={`keeta-intake-accept-${id}`}
                >
                    Accept
                </Button>
                <Button
                    variant="outlined"
                    startIcon={<CancelIcon />}
                    disabled={locked}
                    onClick={() => onReject(state)}
                    sx={REJECT_BUTTON_SX}
                    data-testid={`keeta-intake-reject-${id}`}
                >
                    Reject
                </Button>
            </Box>
        </Paper>
    );
}
