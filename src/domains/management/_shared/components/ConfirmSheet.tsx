import * as React from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import ResponsiveSheet from "./ResponsiveSheet";
import { ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT } from "./adminStyles";

export interface ConfirmSheetProps {
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    busy: boolean;
    /** The server's refusal, kept on the sheet so the owner reads why nothing changed. */
    error: string | null;
    onConfirm: () => void;
    onCancel: () => void;
    testId: string;
}

/** The admin screens' confirm sheet: asks before something is removed. */
export function ConfirmSheet({
    open,
    title,
    message,
    confirmLabel,
    cancelLabel,
    busy,
    error,
    onConfirm,
    onCancel,
    testId,
}: ConfirmSheetProps): React.JSX.Element {
    return (
        <ResponsiveSheet open={open} onClose={busy ? () => undefined : onCancel} title={title} maxWidth={420} testId={testId}>
            <Typography variant="body2" sx={{ color: ADMIN_TEXT, mb: 2 }}>
                {message}
            </Typography>
            {error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid={`${testId}-error`}>
                    {error}
                </Alert>
            )}
            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                <Button onClick={onCancel} disabled={busy} sx={ADMIN_PILL_BUTTON_SX} data-testid={`${testId}-cancel`}>
                    {cancelLabel}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={onConfirm}
                    disabled={busy}
                    startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid={`${testId}-confirm`}
                >
                    {confirmLabel}
                </Button>
            </Box>
        </ResponsiveSheet>
    );
}
