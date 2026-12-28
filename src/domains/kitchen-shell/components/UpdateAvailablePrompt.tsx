import React, { useState } from "react";
import { Box, Button, Paper, Snackbar, Typography } from "@mui/material";
import SystemUpdateRoundedIcon from "@mui/icons-material/SystemUpdateRounded";
import { BRAND_RED } from "../../../shared/utils/theme";
import { getStaffShell } from "../../../shared/platform/staffShell";
import { KITCHEN_SHELL_COPY } from "../copy";
import { isHttpsUrl } from "../storeLink";

interface UpdateAvailablePromptProps {
    latestVersion: string | null;
    /** The store page for this device, already chosen by useVersionGate. */
    storeUrl: string | null;
}

// In memory on purpose: "Later" lasts until the app is restarted, then the prompt may show once more.
let dismissedFor: string | null = null;

const dismissKey = (latestVersion: string | null): string => latestVersion ?? "unknown";

/** Test seam: forget an earlier "Later". */
export function resetUpdatePromptDismissal(): void {
    dismissedFor = null;
}

// A snackbar, not a dialog: it must never stand between the kitchen and an incoming order.
export function UpdateAvailablePrompt({ latestVersion, storeUrl }: UpdateAvailablePromptProps): React.JSX.Element | null {
    const key = dismissKey(latestVersion);
    const [dismissed, setDismissed] = useState<boolean>(dismissedFor === key);
    const copy = KITCHEN_SHELL_COPY.updateAvailable;
    const shell = getStaffShell() ?? "kitchen";

    const dismiss = (): void => {
        dismissedFor = key;
        setDismissed(true);
    };

    if (dismissed || dismissedFor === key) return null;
    return (
        <Snackbar open anchorOrigin={{ vertical: "bottom", horizontal: "center" }} sx={{ zIndex: (theme) => theme.zIndex.snackbar }}>
            <Paper
                translate="no"
                role="status"
                data-testid="update-available-prompt"
                elevation={6}
                sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 1.5, borderRadius: 3, width: { xs: "100%", sm: 440 }, bgcolor: "#fff" }}
            >
                <SystemUpdateRoundedIcon sx={{ fontSize: 32, color: BRAND_RED, flexShrink: 0 }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, color: "#3b352c", lineHeight: 1.3 }}>{copy.title}</Typography>
                    <Typography variant="body2" sx={{ color: "#8a807a" }}>
                        {shell === "crew" ? copy.crewBody : copy.body}
                        {latestVersion ? ` ${copy.versionLabel}: ${latestVersion}.` : ""}
                    </Typography>
                    <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 1 }}>
                        <Button onClick={dismiss} sx={{ color: "#8a807a", textTransform: "none", fontWeight: 600 }}>
                            {copy.later}
                        </Button>
                        {isHttpsUrl(storeUrl) && (
                            <Button
                                href={storeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                variant="contained"
                                disableElevation
                                sx={{ borderRadius: 999, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED, "&:hover": { bgcolor: BRAND_RED } }}
                            >
                                {copy.update}
                            </Button>
                        )}
                    </Box>
                </Box>
            </Paper>
        </Snackbar>
    );
}
