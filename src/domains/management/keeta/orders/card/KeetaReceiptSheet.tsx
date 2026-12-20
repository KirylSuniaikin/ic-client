import * as React from "react";
import { useEffect, useState } from "react";
import { Box } from "@mui/material";
import BluetoothPrinterService, { loadKeetaReceiptFees } from "../../../../../services/BluetoothPrinterService";
import type { KeetaOrderFeesTO } from "../types";
import type { Order } from "../../../../order/types";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { parseReceipt } from "./receiptLines";

interface KeetaReceiptSheetProps {
    order: Order;
    onClose: () => void;
}

/** The receipt that goes out with a Keeta order, shown as the printer prints it. */
export function KeetaReceiptSheet({ order, onClose }: KeetaReceiptSheetProps): React.JSX.Element {
    const [fees, setFees] = useState<KeetaOrderFeesTO | null>(null);

    useEffect(() => {
        let active = true;
        loadKeetaReceiptFees(order).then(loaded => {
            if (active) setFees(loaded);
        });
        return () => {
            active = false;
        };
    }, [order]);

    const lines = parseReceipt(BluetoothPrinterService.formatOrderTicket(order, fees));

    return (
        <ResponsiveSheet open onClose={onClose} title="Receipt" maxWidth={400} testId="keeta-receipt-sheet">
            <Box
                data-testid="keeta-receipt"
                dir="ltr"
                sx={{
                    maxWidth: 300,
                    mx: "auto",
                    px: 2,
                    py: 2.5,
                    bgcolor: "#fff",
                    color: "#000",
                    border: "1px solid #e3e1db",
                    boxShadow: "0 4px 14px rgba(15,23,42,0.10)",
                    fontFamily: "Menlo, Consolas, 'Courier New', monospace",
                    fontSize: 13,
                    lineHeight: 1.45,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                }}
            >
                {lines.map((line, index) => (
                    <Box
                        key={index}
                        sx={{
                            minHeight: "1.45em",
                            fontWeight: line.bold ? 700 : 400,
                            ...(line.large && { fontSize: 26, lineHeight: 1.2, minHeight: 0 }),
                        }}
                    >
                        {line.segments.map((segment, part) => (
                            <Box
                                key={part}
                                component="span"
                                sx={segment.inverted ? { bgcolor: "#000", color: "#fff" } : undefined}
                            >
                                {segment.text}
                            </Box>
                        ))}
                    </Box>
                ))}
            </Box>
        </ResponsiveSheet>
    );
}
