import * as React from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { KEETA_PILL_BUTTON_SX, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT } from "../keetaStyles";

interface KeetaConfirmSheetProps {
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    busy: boolean;
    /** The server's refusal, kept on the sheet so the owner reads why the row stayed. */
    error: string | null;
    onConfirm: () => void;
    onCancel: () => void;
    testId: string;
}

/** Asks before something is removed. There is no shared confirm dialog in the app; this one is Keeta's. */
export function KeetaConfirmSheet({
    open,
    title,
    message,
    confirmLabel,
    busy,
    error,
    onConfirm,
    onCancel,
    testId,
}: KeetaConfirmSheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <ResponsiveSheet open={open} onClose={busy ? () => undefined : onCancel} title={title} maxWidth={420} testId={testId}>
            <Typography variant="body2" sx={{ color: KEETA_TEXT, mb: 2 }}>
                {message}
            </Typography>
            {error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid={`${testId}-error`}>
                    {error}
                </Alert>
            )}
            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                <Button onClick={onCancel} disabled={busy} sx={KEETA_PILL_BUTTON_SX} data-testid={`${testId}-cancel`}>
                    {t("common.cancel")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={onConfirm}
                    disabled={busy}
                    startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={KEETA_PRIMARY_BUTTON_SX}
                    data-testid={`${testId}-confirm`}
                >
                    {confirmLabel}
                </Button>
            </Box>
        </ResponsiveSheet>
    );
}
