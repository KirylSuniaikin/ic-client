// Assumed: "N item(s)" in the unrecognised-items warning is the literal copy, not a plural to inflect.
import { Alert, Box, Button, CircularProgress, Divider, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import {
    KEETA_CARD_SX,
    KEETA_PILL_BUTTON_SX,
    KEETA_PRIMARY_BUTTON_SX,
    KEETA_TEXT,
    KEETA_TEXT_MUTED,
} from "../../components/keetaStyles";
import type { KeetaOrderStateTO } from "../types";
import { KeetaIntakeCountdown } from "./KeetaIntakeCountdown";
import { KeetaIntakeLines } from "./KeetaIntakeLines";
import { keetaNumber } from "./keetaNumber";

// DESIGN.md's card (16 px corners, hairline, p 2) with the shadow of ExternalOrderAlert, the popup this stands
// next to: the card floats over whatever screen is open.
const CARD_SX = {
    ...KEETA_CARD_SX,
    // The panel scrolls when its cards are taller than the screen; they must not be squeezed to fit it.
    flexShrink: 0,
    boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
} satisfies SxProps<Theme>;

const REJECT_BUTTON_SX = {
    ...KEETA_PILL_BUTTON_SX,
    flex: 1,
    py: 1.25,
    borderColor: BRAND_RED,
    color: BRAND_RED,
    "&:hover": { borderColor: BRAND_RED, bgcolor: alpha(BRAND_RED, 0.08) },
} satisfies SxProps<Theme>;

const ACCEPT_BUTTON_SX = { ...KEETA_PRIMARY_BUTTON_SX, flex: 1, py: 1.25 } satisfies SxProps<Theme>;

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
        <Box data-testid={`keeta-intake-card-${id}`} sx={CARD_SX}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 1 }}>
                <Typography variant="h6" sx={{ fontWeight: 800, color: KEETA_TEXT }}>
                    {`Keeta ${keetaNumber(id)}`}
                </Typography>
                {state.total && (
                    <Typography
                        variant="subtitle1"
                        component="span"
                        data-testid={`keeta-intake-total-${id}`}
                        sx={{ fontWeight: 700, color: KEETA_TEXT }}
                    >
                        {`${state.total} BHD`}
                    </Typography>
                )}
            </Box>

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

            <Divider sx={{ my: 1.5 }} />

            <KeetaIntakeLines lines={state.lines} />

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

            <Box sx={{ display: "flex", gap: 1, mt: 1.5 }}>
                <Button
                    variant="outlined"
                    disabled={locked}
                    onClick={() => onReject(state)}
                    sx={REJECT_BUTTON_SX}
                    data-testid={`keeta-intake-reject-${id}`}
                >
                    Reject
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    disabled={locked}
                    onClick={() => onAccept(state)}
                    sx={ACCEPT_BUTTON_SX}
                    data-testid={`keeta-intake-accept-${id}`}
                >
                    Accept
                </Button>
            </Box>
        </Box>
    );
}
