import React from "react";
import { Box, Link, Typography } from "@mui/material";
import SystemUpdateRoundedIcon from "@mui/icons-material/SystemUpdateRounded";
import { BRAND_RED } from "../../../shared/utils/theme";
import { getStaffShell, STAFF_SHELL_VERSION } from "../../../shared/platform/staffShell";
import { KITCHEN_SHELL_COPY } from "../copy";

interface UpdateRequiredScreenProps {
    minSupportedVersion: string | null;
    storeUrl: string | null;
}

function isHttpsUrl(value: string | null): value is string {
    if (!value) return false;
    try {
        return new URL(value).protocol === "https:";
    } catch (error) {
        // An unparsable URL from the backend simply means "no store link".
        return false;
    }
}

// Full screen, deliberately no dismiss control.
export function UpdateRequiredScreen({ minSupportedVersion, storeUrl }: UpdateRequiredScreenProps): React.JSX.Element {
    const copy = KITCHEN_SHELL_COPY.updateRequired;
    const shell = getStaffShell() ?? "kitchen";
    return (
        <Box
            translate="no"
            data-testid="update-required-screen"
            sx={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", p: 2, bgcolor: "#fbfaf6" }}
        >
            <Box sx={{ width: "100%", maxWidth: { xs: 360, sm: 480 }, textAlign: "center" }}>
                <SystemUpdateRoundedIcon sx={{ fontSize: 56, color: BRAND_RED, mb: 2 }} />
                <Typography variant="h5" component="h1" sx={{ fontWeight: 700, color: "#3b352c", mb: 1.5 }}>
                    {copy.title}
                </Typography>
                <Typography sx={{ color: "#8a807a", mb: 2 }}>{shell === "crew" ? copy.crewBody : copy.body}</Typography>
                <Typography sx={{ color: "#3b352c" }}>
                    {copy.installedLabel}: {STAFF_SHELL_VERSION[shell]}
                </Typography>
                <Typography sx={{ color: "#3b352c", mb: 3 }}>
                    {copy.minimumLabel}: {minSupportedVersion ?? "—"}
                </Typography>
                {isHttpsUrl(storeUrl) ? (
                    <Link
                        href={storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        underline="none"
                        sx={{ display: "block", borderRadius: 999, py: 1.5, fontWeight: 700, color: "#fff", bgcolor: BRAND_RED }}
                    >
                        {copy.openStore}
                    </Link>
                ) : (
                    <Typography sx={{ color: "#8a807a" }}>{copy.contactSupport}</Typography>
                )}
            </Box>
        </Box>
    );
}
