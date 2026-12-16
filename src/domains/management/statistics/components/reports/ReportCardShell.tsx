import React from "react";
import {Box, Card, Typography} from "@mui/material";
import type {SxProps, Theme} from "@mui/material";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import {BRAND_RED} from "../../../../../shared/utils/theme";

// DESIGN.md's pressed end of the brand CTA gradient.
const BRAND_PRESSED = "#D0393A";

// DESIGN.md's primary CTA. Defined here rather than imported: the identical gradient in the
// customer checkout (CardPaymentDrawer) is module-private and carries no disabled state.
export const REPORT_CTA_SX = {
    borderRadius: 999,
    py: 1.5,
    textTransform: "none",
    fontWeight: 700,
    color: "#fff",
    background: `linear-gradient(135deg, ${BRAND_RED} 0%, ${BRAND_PRESSED} 100%)`,
    boxShadow: "0 10px 24px rgba(228,75,76,0.30)",
    "&:hover": {
        background: `linear-gradient(135deg, ${BRAND_RED} 0%, ${BRAND_PRESSED} 100%)`,
        boxShadow: "0 10px 24px rgba(228,75,76,0.30)",
        filter: "brightness(0.94)",
    },
    "&.Mui-disabled": {
        background: "#e9dedb",
        boxShadow: "none",
        color: "#fff",
    },
} satisfies SxProps<Theme>;

const CARD_SX = {
    mb: 2,
    p: 2,
    borderRadius: 4,
    border: "1px solid #f1eae4",
    backgroundColor: "#fff",
    backgroundImage: "none",
    boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
} satisfies SxProps<Theme>;

export interface ReportCardShellProps {
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    children: React.ReactNode;
}

export function ReportCardShell({icon, title, subtitle, children}: ReportCardShellProps): JSX.Element {
    return (
        <Card elevation={0} sx={CARD_SX}>
            <Box sx={{display: "flex", alignItems: "center", gap: 1.5, mb: 2}}>
                <Box
                    aria-hidden
                    sx={{
                        width: 40,
                        height: 40,
                        flexShrink: 0,
                        borderRadius: "50%",
                        backgroundColor: "#FCE9E9",
                        color: BRAND_RED,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    {icon}
                </Box>
                <Box sx={{minWidth: 0}}>
                    <Typography variant="subtitle1" fontWeight="bold" sx={{color: "#3b352c", lineHeight: 1.3}}>
                        {title}
                    </Typography>
                    <Typography variant="caption" sx={{display: "block", color: "#8a807a"}}>
                        {subtitle}
                    </Typography>
                </Box>
            </Box>
            {children}
        </Card>
    );
}

export function ReportInlineError({message}: { message: string }): JSX.Element {
    return (
        <Box role="alert" sx={{display: "flex", alignItems: "center", gap: 0.75, mt: 1, color: BRAND_RED}}>
            <ErrorOutlineRoundedIcon sx={{fontSize: 18}}/>
            <Typography variant="body2">{message}</Typography>
        </Box>
    );
}
