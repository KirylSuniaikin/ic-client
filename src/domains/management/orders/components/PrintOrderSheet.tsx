import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, FormControlLabel, Switch, Typography } from "@mui/material";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import { BRAND_BUTTON_SX, BRAND_SWITCH_SX } from "../../_shared/components/roundedSelect";
import BluetoothPrinterService from "../../../../services/BluetoothPrinterService";
import { logger } from "../../../../shared/utils/logger";
import type { Order } from "../../../order/types";
import { useThisTabletPrints } from "../hooks/useThisTabletPrints";
import { PRINT_ORDER_SHEET_COPY } from "./printOrderSheetCopy";

export interface PrintOrderSheetProps {
    open: boolean;
    order: Order;
    onClose: () => void;
}

type PrintOrderBodyProps = Pick<PrintOrderSheetProps, "order">;

/**
 * "This tablet prints" switch plus a one-off manual print, opened from the order card's print
 * button inside the Kitchen shell. Bottom sheet on a phone, dialog on a wider screen.
 */
export default function PrintOrderSheet({ open, order, onClose }: PrintOrderSheetProps): React.JSX.Element {
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={PRINT_ORDER_SHEET_COPY.title}
            subtitle={`#${order.order_no}`}
            testId="print-order-sheet"
        >
            {/* Body mounts only while open, so nothing subscribes to the setting while closed. */}
            <PrintOrderBody order={order} />
        </ResponsiveSheet>
    );
}

function PrintOrderBody({ order }: PrintOrderBodyProps): React.JSX.Element {
    const [enabled, setEnabled] = useThisTabletPrints();
    const [printing, setPrinting] = useState<boolean>(false);
    const [failed, setFailed] = useState<boolean>(false);

    const handlePrint = async (): Promise<void> => {
        setPrinting(true);
        setFailed(false);
        try {
            const ok = await BluetoothPrinterService.printOrderManually(order);
            setFailed(!ok);
        } catch (err) {
            logger.error("Manual print failed:", err);
            setFailed(true);
        } finally {
            setPrinting(false);
        }
    };

    return (
        <Box>
            <FormControlLabel
                control={
                    <Switch
                        checked={enabled}
                        onChange={(e) => setEnabled(e.target.checked)}
                        sx={BRAND_SWITCH_SX}
                    />
                }
                data-testid="print-order-switch"
                label={PRINT_ORDER_SHEET_COPY.switchLabel}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                {PRINT_ORDER_SHEET_COPY.explanation}
            </Typography>

            {failed && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="print-order-error">
                    {PRINT_ORDER_SHEET_COPY.failed}
                </Alert>
            )}

            <Button
                fullWidth
                variant="contained"
                disableElevation
                onClick={() => { void handlePrint(); }}
                disabled={printing}
                sx={BRAND_BUTTON_SX}
                data-testid="print-order-submit"
            >
                {printing ? PRINT_ORDER_SHEET_COPY.printing : PRINT_ORDER_SHEET_COPY.printButton}
            </Button>
        </Box>
    );
}
