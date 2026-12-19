import React from "react";
import { Box, Button, Chip, Stack } from "@mui/material";
import type { PurchaseInvoiceRow } from "../types";
import { checkTotal } from "../receiptAi/prefill";

const AMBER = "#b25e00";

type Props = {
    invoice: PurchaseInvoiceRow;
    /** Absent for a role that may not create vendors. */
    onRequestCreateVendor?: (invoiceId: string, name: string) => void;
};

/** Per-invoice AI notes in the strip: a vendor that is not in the list yet, and the total check. */
export function AiInvoiceHints({ invoice, onRequestCreateVendor }: Props) {
    const ai = invoice.ai;
    if (!ai) return null;
    const newVendor = invoice.vendorName?.trim() === "" ? ai.unmatchedVendorName : null;
    const check = checkTotal(invoice.lines, ai.total);
    if (!newVendor && !check) return null;
    return (
        <Stack direction="row" alignItems="center" gap={0.75} flexWrap="wrap" data-testid={`ai-hints-${invoice.id}`}>
            {newVendor && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color: AMBER, fontSize: 12.5, fontWeight: 600 }}>
                    <span>New vendor: “{newVendor}”</span>
                    {onRequestCreateVendor && (
                        <Button
                            size="small"
                            onClick={() => onRequestCreateVendor(invoice.id, newVendor)}
                            sx={{ textTransform: "none", fontWeight: 700, minHeight: 32, color: AMBER }}
                        >
                            Create
                        </Button>
                    )}
                </Box>
            )}
            {check && (
                <Chip
                    size="small"
                    data-testid={`total-check-${invoice.id}`}
                    label={check.matches ? "Matches receipt" : `Differs by ${check.difference.toFixed(3)}`}
                    color={check.matches ? "success" : "warning"}
                    variant="outlined"
                />
            )}
        </Stack>
    );
}
