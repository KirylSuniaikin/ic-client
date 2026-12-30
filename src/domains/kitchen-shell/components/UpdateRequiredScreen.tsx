import React from "react";
import { Box, Typography } from "@mui/material";
import { BRAND_RED } from "../../../shared/utils/theme";
import { KITCHEN_SHELL_COPY } from "../copy";
import { isHttpsUrl } from "../storeLink";
import { UPDATE_PROMPT_GROUND, UpdatePrompt } from "./UpdatePrompt";

interface UpdateRequiredScreenProps {
    latestVersion: string | null;
    whatsNew: string[];
    /** The store page for this device, already chosen by useVersionGate. */
    storeUrl: string | null;
}

// Full screen, deliberately no dismiss control. A bottom sheet on a phone, a centred card on a tablet.
export function UpdateRequiredScreen({ latestVersion, whatsNew, storeUrl }: UpdateRequiredScreenProps): React.JSX.Element {
    return (
        <Box
            translate="no"
            data-testid="update-required-screen"
            sx={{
                display: "flex",
                minHeight: "100vh",
                alignItems: { xs: "flex-end", sm: "center" },
                justifyContent: "center",
                bgcolor: BRAND_RED,
            }}
        >
            <Box
                sx={{
                    boxSizing: "border-box",
                    width: "100%",
                    maxWidth: { sm: 440 },
                    bgcolor: UPDATE_PROMPT_GROUND,
                    borderRadius: { xs: "28px 28px 0 0", sm: "28px" },
                    px: "24px",
                    pt: "28px",
                    pb: { xs: "calc(28px + env(safe-area-inset-bottom))", sm: "28px" },
                }}
            >
                <UpdatePrompt kind="required" latestVersion={latestVersion} whatsNew={whatsNew} storeUrl={storeUrl} />
                {!isHttpsUrl(storeUrl) && (
                    <Typography sx={{ mt: "20px", textAlign: "center", color: "#6A6A6A" }}>
                        {KITCHEN_SHELL_COPY.update.contactSupport}
                    </Typography>
                )}
            </Box>
        </Box>
    );
}
