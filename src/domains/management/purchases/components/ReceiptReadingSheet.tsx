import React, { useEffect, useState } from "react";
import { Box, Button, CircularProgress, Stack, Typography } from "@mui/material";
import { keyframes } from "@mui/system";
import { BRAND, FlowSheet, plainButtonSx } from "./FlowSheet";

const scan = keyframes`
    0% { top: 0%; }
    50% { top: calc(100% - 3px); }
    100% { top: 0%; }
`;

const STEPS = ["Reading the receipt", "Finding vendor and date", "Matching products"];

type Props = { open: boolean; photoUrl: string | null; onCancel: () => void };

/** Shown while the photo is compressed and the AI reads it. Cancel aborts the request. */
export function ReceiptReadingSheet({ open, photoUrl, onCancel }: Props) {
    const [step, setStep] = useState(0);
    useEffect(() => {
        if (!open) { setStep(0); return; }
        const t = window.setInterval(() => setStep(s => Math.min(s + 1, STEPS.length - 1)), 2500);
        return () => window.clearInterval(t);
    }, [open]);

    return (
        <FlowSheet open={open} testId="receipt-reading" ariaLabel="Reading the receipt">
            <Stack alignItems="center" gap={2} sx={{ p: 3 }} role="status" aria-live="polite">
                <Box
                    sx={{
                        position: "relative", width: 140, height: 180, borderRadius: 3, overflow: "hidden",
                        bgcolor: "rgba(0,0,0,0.06)", border: "1px solid rgba(0,0,0,0.08)",
                    }}
                >
                    {photoUrl && <img src={photoUrl} alt="Your receipt" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                    <Box
                        sx={{
                            position: "absolute", left: 0, right: 0, height: 3, bgcolor: BRAND,
                            boxShadow: `0 0 12px 2px ${BRAND}`, animation: `${scan} 2.4s ease-in-out infinite`,
                            "@media (prefers-reduced-motion: reduce)": { animation: "none", top: "50%" },
                        }}
                    />
                </Box>
                <Stack direction="row" alignItems="center" gap={1.25}>
                    <CircularProgress size={20} sx={{ color: BRAND }} />
                    <Typography sx={{ fontWeight: 700 }}>{STEPS[step]}…</Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary" align="center">
                    This usually takes a few seconds.
                </Typography>
                <Button onClick={onCancel} variant="outlined" data-testid="reading-cancel" sx={{ ...plainButtonSx, minWidth: 140 }}>
                    Cancel
                </Button>
            </Stack>
        </FlowSheet>
    );
}
