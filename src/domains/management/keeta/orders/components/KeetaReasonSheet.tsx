// Assumed: the sheet's own close button, its backdrop and Escape are the only ways to dismiss it; the spec lists no separate Cancel button.
import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, CircularProgress, FormControlLabel, Radio, RadioGroup, TextField } from "@mui/material";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { KEETA_PRIMARY_BUTTON_SX } from "../../components/keetaStyles";
import type { KeetaCancelCode, KeetaCancelRequest } from "../types";
import { KEETA_CANCEL_REASONS, KEETA_OTHER_REASON_CODE } from "../utils/keetaOrderText";

/** What the backend accepts of the words behind Keeta's "other" (KeetaClient.MAX_CANCEL_REASON_LENGTH). */
const MAX_REASON_LENGTH = 255;

interface KeetaReasonSheetProps {
    open: boolean;
    title: string;
    confirmLabel: string;
    busy: boolean;
    /** The refusal of the last attempt, kept on the sheet so staff read why the order stayed. */
    error: string | null;
    onConfirm: (request: KeetaCancelRequest) => void;
    onClose: () => void;
    /**
     * Test ids derived from it: `<testId>` the sheet, `<testId>-reason-<code>` each choice (its label),
     * `<testId>-reason-text` the words of "other", `<testId>-error` and `<testId>-confirm`.
     */
    testId: string;
}

/**
 * Asks why an order is being turned away, in Keeta's terms: one of its fixed reasons, or "other" with words
 * of the staff member's own. Shared by the intake's reject and the order card's cancel, which differ only in
 * the title, the label of the confirm and what the caller does with the request.
 */
export function KeetaReasonSheet({
    open,
    title,
    confirmLabel,
    busy,
    error,
    onConfirm,
    onClose,
    testId,
}: KeetaReasonSheetProps): React.JSX.Element {
    const [code, setCode] = useState<KeetaCancelCode | null>(null);
    const [reason, setReason] = useState("");
    const [wasOpen, setWasOpen] = useState(open);

    // Every opening starts with no choice and no words. Adjusted while rendering, not in an effect, so that
    // the first frame of an opening is never the last choice. (The sheet's body outlives its closing
    // transition, so waiting for it to unmount would not do.)
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) {
            setCode(null);
            setReason("");
        }
    }

    const wordsNeeded = code === KEETA_OTHER_REASON_CODE;
    const words = reason.trim();
    const canConfirm = code !== null && (!wordsNeeded || words.length > 0) && !busy;

    const choose = (value: string): void => {
        setCode(KEETA_CANCEL_REASONS.find(option => String(option.code) === value)?.code ?? null);
    };

    const confirm = (): void => {
        if (code === null || !canConfirm) return;
        onConfirm(wordsNeeded ? { cancelCode: code, reason: words } : { cancelCode: code });
    };

    return (
        <ResponsiveSheet open={open} onClose={busy ? () => undefined : onClose} title={title} maxWidth={420} testId={testId}>
            <RadioGroup value={code === null ? "" : String(code)} onChange={(_event, value) => choose(value)}>
                {KEETA_CANCEL_REASONS.map(option => (
                    <FormControlLabel
                        key={option.code}
                        value={String(option.code)}
                        control={<Radio disabled={busy} />}
                        label={option.label}
                        data-testid={`${testId}-reason-${option.code}`}
                    />
                ))}
            </RadioGroup>
            {wordsNeeded && (
                <TextField
                    label="Reason"
                    multiline
                    minRows={2}
                    fullWidth
                    value={reason}
                    onChange={event => setReason(event.target.value.slice(0, MAX_REASON_LENGTH))}
                    disabled={busy}
                    inputProps={{ maxLength: MAX_REASON_LENGTH, "data-testid": `${testId}-reason-text` }}
                    sx={{ mt: 1 }}
                />
            )}
            {error && (
                <Alert severity="error" sx={{ mt: 2 }} data-testid={`${testId}-error`}>
                    {error}
                </Alert>
            )}
            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 2 }}>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={confirm}
                    disabled={!canConfirm}
                    startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={KEETA_PRIMARY_BUTTON_SX}
                    data-testid={`${testId}-confirm`}
                >
                    {confirmLabel}
                </Button>
            </Box>
        </ResponsiveSheet>
    );
}
