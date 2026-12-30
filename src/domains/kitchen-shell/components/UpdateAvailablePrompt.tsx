import React, { useState } from "react";
import { Box, Button, Dialog, Drawer, useMediaQuery } from "@mui/material";
import theme from "../../../shared/utils/theme";
import { KITCHEN_SHELL_COPY } from "../copy";
import { UPDATE_PROMPT_GROUND, UpdatePrompt } from "./UpdatePrompt";

interface UpdateAvailablePromptProps {
    latestVersion: string | null;
    whatsNew: string[];
    /** The store page for this device, already chosen by useVersionGate. */
    storeUrl: string | null;
}

// In memory on purpose: "Not now" lasts until the app is restarted, then the prompt may show once more.
let dismissedFor: string | null = null;

const dismissKey = (latestVersion: string | null): string => latestVersion ?? "unknown";

/** Test seam: forget an earlier "Not now". */
export function resetUpdatePromptDismissal(): void {
    dismissedFor = null;
}

/** A bottom sheet on a phone, a centred card on a tablet. */
export function UpdateAvailablePrompt({ latestVersion, whatsNew, storeUrl }: UpdateAvailablePromptProps): React.JSX.Element | null {
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    const key = dismissKey(latestVersion);
    const [dismissed, setDismissed] = useState<boolean>(dismissedFor === key);

    const dismiss = (): void => {
        dismissedFor = key;
        setDismissed(true);
    };

    if (dismissed || dismissedFor === key) return null;

    const content = (
        <Box
            translate="no"
            data-testid="update-available-prompt"
            sx={{ px: "24px", pt: isPhone ? "12px" : "28px", pb: isPhone ? "calc(16px + env(safe-area-inset-bottom))" : "12px" }}
        >
            {isPhone && <Box sx={{ width: 44, height: 4, borderRadius: 2, bgcolor: "#D0C5AF", mx: "auto", mb: "22px" }} />}
            <UpdatePrompt kind="optional" latestVersion={latestVersion} whatsNew={whatsNew} storeUrl={storeUrl} />
            <Button
                fullWidth
                onClick={dismiss}
                sx={{
                    mt: "3px",
                    height: 48,
                    fontFamily: "'Baloo Bhaijaan 2', sans-serif",
                    fontSize: 16,
                    fontWeight: 600,
                    color: "#0D0D0D",
                    textTransform: "none",
                    textDecoration: "underline",
                }}
            >
                {KITCHEN_SHELL_COPY.update.later}
            </Button>
        </Box>
    );
    const zIndex = theme.zIndex.snackbar;

    if (isPhone) {
        return (
            <Drawer
                anchor="bottom"
                open
                onClose={dismiss}
                sx={{ zIndex }}
                PaperProps={{ sx: { bgcolor: UPDATE_PROMPT_GROUND, borderTopLeftRadius: 28, borderTopRightRadius: 28 } }}
            >
                {content}
            </Drawer>
        );
    }
    return (
        <Dialog
            open
            onClose={dismiss}
            fullWidth
            sx={{ zIndex }}
            slotProps={{ paper: { sx: { bgcolor: UPDATE_PROMPT_GROUND, borderRadius: "28px", maxWidth: 440 } } }}
        >
            {content}
        </Dialog>
    );
}
