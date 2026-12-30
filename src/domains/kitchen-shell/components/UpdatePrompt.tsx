import React from "react";
import { Box, Link, Typography } from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import logo from "../../../assets/logo-slice.png";
import { BRAND_RED } from "../../../shared/utils/theme";
import { KITCHEN_SHELL_COPY } from "../copy";
import { isHttpsUrl } from "../storeLink";

/** The cream of the app icon. */
export const UPDATE_PROMPT_GROUND = "#FDF5DE";

const FONT = "'Baloo Bhaijaan 2', sans-serif";

export interface UpdatePromptProps {
    kind: "optional" | "required";
    latestVersion: string | null;
    /** What the new version brings, one line per tick; empty shows the general one. */
    whatsNew: string[];
    /** The store page for this device, already chosen by useVersionGate. */
    storeUrl: string | null;
}

/** What both update prompts share with the other IC Pizza apps: logo, title, version, what's new, Update. */
export function UpdatePrompt({ kind, latestVersion, whatsNew, storeUrl }: UpdatePromptProps): React.JSX.Element {
    const copy = KITCHEN_SHELL_COPY.update;
    const lines = whatsNew.length > 0 ? whatsNew : [copy.fixes];
    return (
        <>
            <Box sx={{ display: "flex", alignItems: "center", gap: "14px" }}>
                <Box component="img" src={logo} alt="" sx={{ width: 56, height: 56, objectFit: "contain", flexShrink: 0 }} />
                <Box sx={{ minWidth: 0 }}>
                    <Typography component="h1" sx={{ fontFamily: FONT, fontSize: 26, lineHeight: "32px", fontWeight: 700, color: "#0D0D0D" }}>
                        {copy.title[kind]}
                    </Typography>
                    {latestVersion && (
                        <Typography sx={{ fontFamily: FONT, fontSize: 14, lineHeight: "20px", color: "#6A6A6A" }}>
                            {`Version ${latestVersion} · ${kind}`}
                        </Typography>
                    )}
                </Box>
            </Box>
            <Box sx={{ mt: "18px", display: "flex", flexDirection: "column", gap: "10px" }}>
                {lines.map((line) => (
                    <Box key={line} sx={{ display: "flex", gap: "10px" }}>
                        <CheckRoundedIcon sx={{ fontSize: 20, mt: "1px", color: BRAND_RED, flexShrink: 0 }} />
                        <Typography sx={{ fontFamily: FONT, fontSize: 16, lineHeight: "22px", color: "#0D0D0D" }}>{line}</Typography>
                    </Box>
                ))}
            </Box>
            {isHttpsUrl(storeUrl) && (
                <Link
                    href={storeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    underline="none"
                    sx={{
                        mt: "20px",
                        height: 60,
                        boxSizing: "border-box",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: "18px",
                        borderBottom: "4px solid #b83a3b",
                        bgcolor: BRAND_RED,
                        color: "#fff",
                        fontFamily: FONT,
                        fontSize: 18,
                        fontWeight: 700,
                        "&:active": { opacity: 0.8 },
                    }}
                >
                    {copy.action}
                </Link>
            )}
        </>
    );
}
