import React from "react";
import { Box, Button, Typography } from "@mui/material";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import { BRAND_RED } from "../../../shared/utils/theme";
import { KITCHEN_SHELL_COPY } from "../copy";

interface WorkstationOnlyScreenProps {
    onBackToSignIn: () => void;
    copy?: { title: string; body: string; button: string };
}

// Layout follows AuthPage (staff surface): centred column, translate="no", brand-red CTA.
export function WorkstationOnlyScreen({
    onBackToSignIn,
    copy = KITCHEN_SHELL_COPY.workstationOnly,
}: WorkstationOnlyScreenProps): React.JSX.Element {
    return (
        <Box
            translate="no"
            data-testid="workstation-only-screen"
            sx={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", p: 2, bgcolor: "#fbfaf6" }}
        >
            <Box sx={{ width: "100%", maxWidth: { xs: 360, sm: 480 }, textAlign: "center" }}>
                <BlockRoundedIcon sx={{ fontSize: 56, color: BRAND_RED, mb: 2 }} />
                <Typography variant="h5" component="h1" sx={{ fontWeight: 700, color: "#3b352c", mb: 1.5 }}>
                    {copy.title}
                </Typography>
                <Typography sx={{ color: "#8a807a", mb: 3 }}>{copy.body}</Typography>
                <Button
                    fullWidth
                    variant="contained"
                    onClick={onBackToSignIn}
                    sx={{ borderRadius: 999, py: 1.5, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED }}
                >
                    {copy.button}
                </Button>
            </Box>
        </Box>
    );
}
