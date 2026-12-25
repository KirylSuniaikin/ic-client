import { useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import { fetchMySalarySlips } from "../../../../shared/api/management";
import type { MySalarySlipTO } from "../../../../shared/api/management";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { useAsyncResource } from "../../discipline/hooks/useAsyncResource";
import { formatIssuedLabel, formatMonthLabel } from "../format";
import { useMySalarySlipDownload } from "../hooks/useMySalarySlipDownload";
import MySalarySlipsSheet from "./MySalarySlipsSheet";

const SLIPS_KEY = "me-salary-slips-latest";

// The server's order is not relied on: the slip issued last wins.
function latestSlip(slips: MySalarySlipTO[]): MySalarySlipTO | null {
    let latest: MySalarySlipTO | null = null;
    for (const slip of slips) {
        if (latest === null || new Date(slip.issuedAt).getTime() > new Date(latest.issuedAt).getTime()) latest = slip;
    }
    return latest;
}

// Hidden while loading and when nothing was issued yet. Owns the "All slips" sheet it opens.
export default function LatestSalarySlipCard(): JSX.Element | null {
    const { data, loading, error } = useAsyncResource<MySalarySlipTO[]>(SLIPS_KEY, fetchMySalarySlips);
    const { downloading, error: downloadError, canDownload, download } = useMySalarySlipDownload();
    const [sheetOpen, setSheetOpen] = useState<boolean>(false);

    if (error !== null) {
        return (
            <Box data-testid="latest-salary-slip-card" sx={cardSx}>
                <Typography role="alert" variant="body2" color="error">
                    {`Could not load salary slips: ${error}`}
                </Typography>
            </Box>
        );
    }
    if (loading && data === null) return null;
    const slip = latestSlip(data ?? []);
    if (slip === null) return null;

    return (
        <Box data-testid="latest-salary-slip-card" sx={cardSx}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Box
                    sx={{
                        width: 48, height: 48, borderRadius: "50%", bgcolor: "#FCE9E9", color: BRAND_RED,
                        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                    }}
                >
                    <ReceiptLongRoundedIcon />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ color: "#8a807a" }}>Latest salary slip</Typography>
                    <Typography sx={{ color: "#3b352c", fontWeight: 700 }}>{formatMonthLabel(slip.yearMonth)}</Typography>
                    <Typography variant="body2" sx={{ color: "#8a807a" }}>{formatIssuedLabel(slip.issuedAt)}</Typography>
                </Box>
                {canDownload && (
                    <Button
                        onClick={() => { void download(slip.yearMonth); }}
                        disabled={downloading !== null}
                        aria-label={`Download ${formatMonthLabel(slip.yearMonth)} salary slip`}
                        sx={{ textTransform: "none", fontWeight: 700, color: BRAND_RED, bgcolor: "#FCE9E9", borderRadius: 3, flexShrink: 0 }}
                    >
                        {downloading === slip.yearMonth ? "Downloading…" : "Download"}
                    </Button>
                )}
            </Box>
            {downloadError !== null && (
                <Typography role="alert" variant="body2" color="error" sx={{ mt: 1 }}>{downloadError}</Typography>
            )}
            <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 0.5 }}>
                <Button
                    onClick={() => setSheetOpen(true)}
                    size="small"
                    sx={{ textTransform: "none", fontWeight: 700, color: "#8a807a" }}
                >
                    All slips ›
                </Button>
            </Box>
            <MySalarySlipsSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
        </Box>
    );
}

const cardSx = {
    borderRadius: 4, border: "1px solid #f1eae4", bgcolor: "#ffffff",
    boxShadow: "0 2px 12px rgba(0,0,0,0.08)", p: 2,
} as const;
