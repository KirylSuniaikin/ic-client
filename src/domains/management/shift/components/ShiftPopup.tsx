import { logger } from "../../../../shared/utils/logger";
import React, {useEffect, useRef, useState} from "react";
import {
    Button,
    FormGroup, Checkbox, Typography, Card, Drawer, Box, Alert, CircularProgress
} from "@mui/material";
import {sendShiftEvent} from "../../../../shared/api/public";
import type { ShiftEventType } from "../../../order/types";

interface ChecklistItem {
    text: string;
    done: boolean;
}

interface ShiftPopupProps {
    isOpen: boolean;
    onClose: () => void;
    stage: ShiftEventType;
    branchId: string;
    /** Runs after the step is saved, before the sheet closes: re-reads the stage from the server. */
    onSubmitted?: () => Promise<void> | void;
}

export const SHIFT_EVENT_FAILED_MESSAGE = "Could not save. Check the connection and try again.";

const CHECKLISTS = {
    OPENING: [
        "1. Visually Inspect the entrance and customer area for dirty or damaged spots (If there are clean it up after step 4,5,6 are done)",
        "2. Turn on the lower deck (380 degrees Celsius) wait 30 seconds to make sure gas is flowing",
        "3. Turn On the Jahez Device, Talabat Device & Our POS (make sure menu items are on)",
        "4. Change to work uniform",
        "5. Make sure refrigerators temperature are in the safe zone (1-4 degrees) before opening",
        "6. Start executing prep list",
        "7. Set AC to 16°C"
    ],

    CLOSING: [
        "1. Shift Manager needs to start drafting prep list for the next shift 2 hours before closing (see the reference in SOP doc)",
        "2. Update prep list for tomorrow & draft purchase list if needed, place water bottles outside",
        "3. 30 minutes before closing start cleaning processes:\n- Place the ingredients inside the refrigerator\n- Wash The dishes\n- Clean up the surfaces (tables, tiles, refrigerators, oven exterior, shelves, devices, door handles)\n***TURN OFF THE SIGBOARD ONCE CLOSED***",
        "4. Sweep & mop the floor",
        "5. Throw the trash out",
        "6. Turn off the lights & hall AC",
        "7. Set AC to 23°C"
    ]
};

export default function ShiftPopup({isOpen, onClose, stage, branchId, onSubmitted}: ShiftPopupProps): JSX.Element {
    const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // The state above only disables the button on the next render; a second tap can land before
    // that. The ref is read synchronously, so it is what actually stops a double submit.
    const submittingRef = useRef(false);

    const handleCheck = (index: number) => { const updated = [...checklist]; updated[index].done = !updated[index].done; setChecklist(updated); };

    const mapToChecklistItems = (list: string[]): ChecklistItem[] => { return list.map((text) => ({ text, done: false })); };

    useEffect(() => {
        if (stage === "OPEN_SHIFT_EVENT") {
            setChecklist(mapToChecklistItems(CHECKLISTS.OPENING));
        } else if (stage === "CLOSE_SHIFT_EVENT") {
            setChecklist(mapToChecklistItems(CHECKLISTS.CLOSING));
        } else {
            setChecklist([]);
        }
        setError(null);
    }, [stage]);

    const allChecked = Array.isArray(checklist) && checklist.every(item => item.done);

    // The sheet stays open until the server has answered. Closing it first, as it used to, hid
    // a failed request completely: the step looked done and the button never changed.
    const handleSubmit = async (): Promise<void> => {
        if (submittingRef.current) return;
        submittingRef.current = true;
        setSubmitting(true);
        setError(null);
        try {
            const data = await sendShiftEvent({
                type: stage,
                datetime: new Date().toISOString(),
                branch_id: branchId,
                cash_amount: null,
                prep_plan: null,
            });
            // sendShiftEvent does not throw: it answers undefined when the request never got
            // through and { error: true } when the server refused it.
            if (!data || (data as { error?: boolean }).error) {
                throw new Error('Shift event was not saved');
            }
            await onSubmitted?.();
            onClose();
        } catch (err) {
            logger.error('Error occurred while sending an shift event:', err);
            setError(SHIFT_EVENT_FAILED_MESSAGE);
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

    const getStageTitle = (stageValue: ShiftEventType): JSX.Element | string => {
        switch (stageValue) {
            case "OPEN_SHIFT_EVENT":
                return (
                    <>
                        Opening Checklist
                        <Typography variant="caption" sx={{ display: "block", fontSize: "0.875rem", fontWeight: "bold", mt: 0.5 }}>
                            Responsible: Omar
                        </Typography>
                    </>
                );
            case "CLOSE_SHIFT_EVENT":
                return (
                    <>
                        Closing Checklist
                        <Typography variant="caption" sx={{ display: "block", fontSize: "0.875rem", fontWeight: "bold", mt: 0.5 }}>
                            Responsible: Omar
                        </Typography>
                    </>
                );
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
                    <Box sx={{ pb: 10 }}>
                        <FormGroup sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                            {checklist.map((item, idx) => (
                                <Card
                                    key={idx}
                                    variant="outlined"
                                    onClick={() => handleCheck(idx)}
                                    sx={{
                                        borderRadius: 3,
                                        display: "flex",
                                        alignItems: "center",
                                        cursor: "pointer",
                                        backgroundColor: item.done ? "#f9f9f9" : "white",
                                        borderColor: item.done ? "#E44B4C" : "#ccc",
                                        boxShadow: "none",
                                        px: 2,
                                        py: 2,
                                    }}
                                >
                                    <Checkbox
                                        checked={item.done}
                                        tabIndex={-1}
                                        disableRipple
                                        sx={{
                                            color: "#E44B4C",
                                            "&.Mui-checked": { color: "#E44B4C" },
                                            mr: 2,
                                        }}
                                    />
                                    <Typography
                                        variant="body2"
                                        sx=
                                            {{
                                                whiteSpace: "pre-line",
                                                lineHeight: 1.4,
                                            }}
                                    >
                                        {item.text}
                                    </Typography>
                                </Card>
                            ))}
                        </FormGroup>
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
                            disabled={!allChecked || submitting}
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
                            }}>
                            {submitting ? <CircularProgress size={24} sx={{ color: "#fff" }} /> : "Submit"}
                        </Button>
                    </Box>
                </>
        </Drawer>
    );
}
