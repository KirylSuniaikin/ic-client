import React, { useState } from "react";
import { Box, Button, ButtonBase, Stack, Typography } from "@mui/material";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import type { ExtractedInvoiceTO } from "../types";
import { BRAND, FlowSheet, plainButtonSx, primaryButtonSx } from "./FlowSheet";

type Props = {
    open: boolean;
    invoices: ExtractedInvoiceTO[];
    onSave: (indexes: number[]) => void;
    onMerge: (indexes: number[]) => void;
    onClose: () => void;
};

function money(n: number | null): string {
    return n == null ? "—" : n.toFixed(3);
}

/** The AI saw more than one receipt in the photo: the user decides if that is really so. */
export function SeveralInvoicesStep({ open, invoices, onSave, onMerge, onClose }: Props) {
    const [selected, setSelected] = useState<Set<number>>(() => new Set(invoices.map((_, i) => i)));
    // A new photo means a new list: start with everything ticked again.
    React.useEffect(() => { setSelected(new Set(invoices.map((_, i) => i))); }, [invoices]);

    const toggle = (i: number) => setSelected(prev => {
        const next = new Set(prev);
        if (next.has(i)) next.delete(i); else next.add(i);
        return next;
    });
    const indexes = Array.from(selected).sort((a, b) => a - b);

    return (
        <FlowSheet open={open} onClose={onClose} ariaLabel="Several invoices found" testId="several-invoices">
            <Stack gap={1.5} sx={{ p: 2.5, overflowY: "auto" }}>
                <Typography variant="h6" component="h2" sx={{ fontWeight: 800 }}>
                    We found {invoices.length} invoices on this photo
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Is that right? Untick any that are not invoices, or merge them if it is really one receipt.
                </Typography>

                {invoices.map((inv, i) => {
                    const on = selected.has(i);
                    return (
                        <ButtonBase
                            key={i}
                            role="checkbox"
                            aria-checked={on}
                            data-testid={`found-invoice-${i}`}
                            onClick={() => toggle(i)}
                            sx={{
                                display: "flex", alignItems: "flex-start", gap: 1.5, textAlign: "left", p: 1.75, borderRadius: 4,
                                bgcolor: "background.paper", minHeight: 64, width: "100%",
                                border: "1.5px solid", borderColor: on ? BRAND : "rgba(0,0,0,0.1)",
                            }}
                        >
                            {on ? <CheckCircleRoundedIcon sx={{ color: BRAND }} /> : <RadioButtonUncheckedRoundedIcon sx={{ color: "text.disabled" }} />}
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                <Typography sx={{ fontWeight: 700 }} noWrap>{inv.vendorName ?? "Unknown vendor"}</Typography>
                                <Typography variant="body2" color="text.secondary">
                                    {[inv.invoiceNumber && `No. ${inv.invoiceNumber}`, inv.invoiceDate].filter(Boolean).join(" · ") || "No number or date"}
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    {inv.lines.length} {inv.lines.length === 1 ? "line" : "lines"}
                                </Typography>
                            </Box>
                            <Typography sx={{ fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{money(inv.total)}</Typography>
                        </ButtonBase>
                    );
                })}

                <Button
                    variant="contained"
                    disableElevation
                    disabled={indexes.length === 0}
                    onClick={() => onSave(indexes)}
                    sx={primaryButtonSx}
                >
                    Save as {indexes.length} {indexes.length === 1 ? "invoice" : "invoices"}
                </Button>
                <Button variant="outlined" disabled={indexes.length === 0} onClick={() => onMerge(indexes)} sx={plainButtonSx}>
                    It is one invoice, merge them
                </Button>
            </Stack>
        </FlowSheet>
    );
}
