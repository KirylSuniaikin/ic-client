import React from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import type { DuplicateInvoiceTO } from "../types";
import { plainButtonSx, primaryButtonSx } from "./FlowSheet";

type Props = {
    open: boolean;
    duplicates: DuplicateInvoiceTO[];
    onOpenExisting: (reportId: number) => void;
    onSaveAnyway: () => void;
    onCancel: () => void;
};

export function DuplicateInvoiceDialog({ open, duplicates, onOpenExisting, onSaveAnyway, onCancel }: Props) {
    const first = duplicates[0];
    return (
        <Dialog open={open} onClose={onCancel} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: 4 }, "data-testid": "duplicate-dialog" } as object}>
            <DialogTitle sx={{ fontWeight: 800 }}>This invoice may already exist</DialogTitle>
            <DialogContent>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                    We found a saved invoice with the same vendor, date and total.
                </Typography>
                <Stack gap={1}>
                    {duplicates.map(d => (
                        <Box key={d.invoiceId} sx={{ p: 1.5, borderRadius: 3, border: "1px solid rgba(0,0,0,0.1)" }}>
                            <Typography sx={{ fontWeight: 700 }}>{d.vendorName ?? "Unknown vendor"} · {Number(d.finalPrice).toFixed(3)}</Typography>
                            <Typography variant="body2" color="text.secondary">
                                {d.invoiceDate} · in {d.reportTitle} · {d.paid ? "paid" : "unpaid"}
                            </Typography>
                        </Box>
                    ))}
                </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1, flexWrap: "wrap" }}>
                <Button onClick={() => first && onOpenExisting(first.reportId)} variant="outlined" sx={plainButtonSx}>Open existing</Button>
                <Button onClick={onSaveAnyway} variant="contained" disableElevation sx={primaryButtonSx}>Save anyway</Button>
            </DialogActions>
        </Dialog>
    );
}
