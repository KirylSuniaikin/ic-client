import React from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import { FlowSheet, plainButtonSx, primaryButtonSx } from "./FlowSheet";

type Props = {
    open: boolean;
    /** unreadable: the AI answered but found no receipt. unavailable: it did not answer. */
    kind: "unreadable" | "unavailable";
    onRetake: () => void;
    onRetry: () => void;
    onChooseAnother: () => void;
    onManual: () => void;
};

const TIPS = [
    "The photo is blurry or too dark",
    "Part of the receipt is cut off",
    "Lay the receipt flat and shoot straight on",
];

/** The two ways reading can fail. In both, the photo is kept and can be pinned for manual entry. */
export function ReceiptFailedPanel({ open, kind, onRetake, onRetry, onChooseAnother, onManual }: Props) {
    const unreadable = kind === "unreadable";
    return (
        <FlowSheet open={open} ariaLabel={unreadable ? "Couldn't read this receipt" : "The AI service didn't respond"} testId={`receipt-failed-${kind}`}>
            <Stack gap={1.5} sx={{ p: 3 }}>
                <Box sx={{ color: "warning.main" }}>
                    {unreadable ? <ErrorOutlineRoundedIcon sx={{ fontSize: 40 }} /> : <CloudOffRoundedIcon sx={{ fontSize: 40 }} />}
                </Box>
                <Typography variant="h6" component="h2" sx={{ fontWeight: 800 }}>
                    {unreadable ? "Couldn't read this receipt" : "The AI service didn't respond"}
                </Typography>
                {unreadable ? (
                    <>
                        <Typography variant="body2" color="text.secondary">This can happen when:</Typography>
                        <Box component="ul" sx={{ m: 0, pl: 2.5, color: "text.secondary", typography: "body2" }}>
                            {TIPS.map(t => <li key={t}>{t}</li>)}
                        </Box>
                    </>
                ) : (
                    <Typography variant="body2" color="text.secondary">
                        Nothing was lost. Check your connection and try again.
                    </Typography>
                )}
                <Typography variant="body2" color="text.secondary">Your photo is kept, so you won't have to take it again.</Typography>

                <Stack gap={1} sx={{ mt: 1 }}>
                    {unreadable ? (
                        <Button variant="contained" disableElevation onClick={onRetake} sx={primaryButtonSx}>Retake photo</Button>
                    ) : (
                        <>
                            <Button variant="contained" disableElevation onClick={onRetry} sx={primaryButtonSx}>Try again</Button>
                            <Button variant="outlined" onClick={onChooseAnother} sx={plainButtonSx}>Choose another file</Button>
                        </>
                    )}
                    <Button variant="outlined" onClick={onManual} sx={plainButtonSx}>Enter manually</Button>
                </Stack>
            </Stack>
        </FlowSheet>
    );
}
