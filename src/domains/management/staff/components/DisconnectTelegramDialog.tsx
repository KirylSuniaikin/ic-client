import React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Typography } from "@mui/material";
import type { StaffAdminTO } from "../types";

export interface DisconnectTelegramDialogProps {
    open: boolean;
    target: StaffAdminTO | null;
    submitting: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}

// Same shape as DeactivateStaffDialog: unlinking silences their task notifications until a new
// Telegram is connected, so it is confirmed rather than fired straight from the menu.
export default function DisconnectTelegramDialog({
    open,
    target,
    submitting,
    onConfirm,
    onCancel,
}: DisconnectTelegramDialogProps): React.JSX.Element {
    return (
        <Dialog
            open={open}
            onClose={onCancel}
            PaperProps={{ sx: { borderRadius: "14px", width: 270, m: 2 } }}
        >
            <DialogTitle sx={{ fontSize: "13px", fontWeight: 600, textAlign: "center", pb: 0.5, pt: 2.5 }}>
                Disconnect Telegram
            </DialogTitle>
            <DialogContent sx={{ textAlign: "center", pb: 1.5 }} data-testid="disconnect-telegram-dialog">
                <Typography fontSize="13px" color="text.secondary">
                    Disconnect Telegram for {target?.fullName ?? target?.username}? They will stop
                    getting notifications until a new Telegram is connected.
                </Typography>
            </DialogContent>
            <Divider />
            <DialogActions sx={{ p: 0 }}>
                <Button
                    fullWidth
                    onClick={onCancel}
                    disabled={submitting}
                    sx={{
                        borderRadius: 0,
                        py: 1.4,
                        fontSize: "13px",
                        color: "text.secondary",
                        fontWeight: 400,
                        borderRight: "0.5px solid",
                        borderColor: "divider",
                    }}
                >
                    Cancel
                </Button>
                <Button
                    fullWidth
                    onClick={onConfirm}
                    disabled={submitting}
                    sx={{ borderRadius: 0, py: 1.4, fontSize: "13px", color: "#E44B4C", fontWeight: 600 }}
                    data-testid="disconnect-telegram-confirm"
                >
                    Disconnect
                </Button>
            </DialogActions>
        </Dialog>
    );
}
