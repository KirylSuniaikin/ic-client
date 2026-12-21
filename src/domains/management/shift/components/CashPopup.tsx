import { logger } from "../../../../shared/utils/logger";
import {useEffect, useRef, useState} from "react";
import {
    Button,
    Typography,Drawer, Box, TextField, Alert, CircularProgress
} from "@mui/material";
import {sendShiftEvent} from "../../../../shared/api/public";
import type { ShiftEventType } from '../../../order/types';

type Props = {
    isOpen: boolean;
    onClose: () => void;
    stage: string;
    branchId: string;
    onCashWarning: (warning: string) => void;
    /** Runs after the count is saved, before the sheet closes: re-reads the stage from the server. */
    onSubmitted?: () => Promise<void> | void;
}

export const CASH_EVENT_FAILED_MESSAGE = "Could not save. Check the connection and try again.";

export default function CashPopup({isOpen, onClose, stage, branchId, onCashWarning, onSubmitted}: Props) {
    const [cash, setCash] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // The state above only disables the button on the next render; a second tap can land before
    // that. The ref is read synchronously, so it is what actually stops a double submit.
    const submittingRef = useRef(false);

    useEffect(() => {
        setError(null);
    }, [stage]);

    // The sheet stays open until the server has answered. Closing it first, as it used to, hid
    // a failed request completely: the count looked done and the button never changed.
    const handleSubmit = async () => {
        if (submittingRef.current) return;
        submittingRef.current = true;
        setSubmitting(true);
        setError(null);
        try {
            const data = await sendShiftEvent({
                type: stage as ShiftEventType,
                datetime: new Date().toISOString(),
                branch_id: branchId,
                cash_amount: parseFloat(cash),
                prep_plan: stage === "OPEN_SHIFT_CASH_CHECK" ?
                    "Open Shift Cash Check" : stage === "CLOSE_SHIFT_CASH_CHECK" ?
                        "Close Shift Cash Check" : null,
            });
            // sendShiftEvent does not throw: it answers undefined when the request never got
            // through and { error: true } when the server refused it.
            if (!data || (data as { error?: boolean }).error) {
                throw new Error('Cash check was not saved');
            }

            if (data.cashWarning) {
                onCashWarning(data.cashWarning.error);
                setTimeout(() => onCashWarning(null), 5000);
            } else {
                onCashWarning(null);
            }

            await onSubmitted?.();
            setCash('');
            onClose();
        } catch (err) {
            logger.error('Error occurred while sending an shift event:', err);
            setError(CASH_EVENT_FAILED_MESSAGE);
            // The request may still have reached the server with only the answer lost. Re-read
            // the stage so the button is right either way.
            void onSubmitted?.();
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    };

    const handleClose = (): void => {
        if (submittingRef.current) return;
        setError(null);
        onClose();
    };


    const getStageTitle = (stage: string) => {
        switch (stage) {
            case "OPEN_SHIFT_CASH_CHECK":
                return "Start Cash Balance";
            case "CLOSE_SHIFT_CASH_CHECK":
                return "End Cash Balance";
            default:
                return "Shift Step";
        }
    };

    return (

        <Drawer
            anchor="bottom"
            open={isOpen}
            onClose={handleClose}
            sx={{ zIndex: 1350 }}
            PaperProps={{
                sx: {
                    borderTopLeftRadius: 16,
                    borderTopRightRadius: 16,
                    p: 3,
                    backgroundColor: "#fff",
                    boxShadow: 6,
                    maxHeight: "85vh",
                    overflowY: "auto",
                },
            }}
        >
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 3 ,  textAlign: "center" }}>
                {getStageTitle(stage)}
            </Typography>
                <>
                    <Box sx={{ pb: 7 }}>

                        <TextField
                            label="Cash Amount"
                            type="number"
                            inputMode="decimal"
                            value={cash}
                            onChange={e => setCash(e.target.value)}
                            fullWidth
                            placeholder="Cash Amount"
                            sx={{
                                borderRadius: 2,
                                backgroundColor: "#fff",
                                border: "1px solid #ddd",
                                mb: 2,
                                "& .MuiOutlinedInput-root": {
                                    borderRadius: 2,
                                },
                            }}
                            InputProps={{ sx: { px: 2, py: 1.5 } }}
                        />
                    </Box>
                    <Box
                        sx={{
                            position: "fixed",
                            bottom: 0,
                            left: 0,
                            right: 0,
                            p: 2,
                            backgroundColor: "#fff",
                            borderTop: "1px solid #eee",
                            zIndex: 1301,
                        }}
                    >
                        {error && (
                            <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>
                        )}
                        <Button
                            onClick={handleSubmit}
                            variant="contained"
                            fullWidth
                            disabled={!cash || submitting}
                            aria-label={submitting ? "Saving" : undefined}
                            sx={{
                                backgroundColor: "#E44B4C",
                                borderRadius: "999px",
                                textTransform: "none",
                                fontWeight: "bold",
                                py: 1.25,
                                fontSize: "1rem",
                                '&:hover': {
                                    backgroundColor: '#c63b3c',
                                },
                            }}
                        >
                            {submitting ? <CircularProgress size={24} sx={{ color: "#fff" }} /> : "Submit"}
                        </Button>
                    </Box>
                </>
        </Drawer>
    );
}
