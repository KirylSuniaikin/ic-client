import * as React from "react";
import { Box, Button, Typography } from "@mui/material";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ResponsiveSheet from "../../management/_shared/components/ResponsiveSheet";
import {
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../management/_shared/components/adminStyles";

interface LessonCompleteSheetProps {
    open: boolean;
    title: string;
    message: string;
    primaryLabel: string;
    onPrimary: () => void;
    secondaryLabel?: string;
    onSecondary?: () => void;
    onClose: () => void;
}

/** The moment a lesson is finished: a tick, one line and where to go next. */
export function LessonCompleteSheet({
    open,
    title,
    message,
    primaryLabel,
    onPrimary,
    secondaryLabel,
    onSecondary,
    onClose,
}: LessonCompleteSheetProps): React.JSX.Element {
    return (
        <ResponsiveSheet open={open} onClose={onClose} maxWidth={420} testId="learn-complete-sheet">
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5, textAlign: "center" }}>
                <CheckCircleRoundedIcon sx={{ fontSize: 72, color: "success.main" }} />
                <Typography component="h2" sx={{ fontSize: 22, fontWeight: 700, color: ADMIN_TEXT }}>
                    {title}
                </Typography>
                <Typography dir="auto" sx={{ color: ADMIN_TEXT_MUTED, overflowWrap: "anywhere" }}>
                    {message}
                </Typography>
                <Button
                    fullWidth
                    variant="contained"
                    disableElevation
                    onClick={onPrimary}
                    sx={{ ...ADMIN_PRIMARY_BUTTON_SX, mt: 1, minHeight: 48 }}
                    data-testid="learn-complete-primary"
                >
                    {primaryLabel}
                </Button>
                {secondaryLabel !== undefined && onSecondary !== undefined && (
                    <Button
                        fullWidth
                        onClick={onSecondary}
                        sx={{ ...ADMIN_PILL_BUTTON_SX, color: ADMIN_TEXT }}
                        data-testid="learn-complete-back"
                    >
                        {secondaryLabel}
                    </Button>
                )}
            </Box>
        </ResponsiveSheet>
    );
}
