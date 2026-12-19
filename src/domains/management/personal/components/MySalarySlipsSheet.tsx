import React, { useCallback, useState } from "react";
import { Box, Button, CircularProgress, Typography } from "@mui/material";
import { Capacitor } from "@capacitor/core";
import { downloadMySalarySlip, fetchMySalarySlips } from "../../../../shared/api/management";
import type { MySalarySlipTO } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { BRAND_RED } from "../../../../shared/utils/theme";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import { useAsyncResource } from "../../discipline/hooks/useAsyncResource";
import { downloadBlob } from "../../discipline/utils/downloadBlob";

type Props = {
    open: boolean;
    onClose: () => void;
};

const SLIPS_KEY = "me-salary-slips";

function monthLabel(yearMonth: string): string {
    const [year, month] = yearMonth.split("-").map(Number);
    if (!year || !month) return yearMonth;
    return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
        month: "long", year: "numeric", timeZone: "UTC",
    });
}

function issuedLabel(issuedAt: string): string {
    const date = new Date(issuedAt);
    return Number.isNaN(date.getTime())
        ? ""
        : `Issued ${date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}`;
}

// The caller's own issued slips only. The list is whatever the owner actually issued, so an empty
// list is a normal state ("No salary slips yet"), not an error.
export default function MySalarySlipsSheet({ open, onClose }: Props): JSX.Element {
    // Closed sheets must not fetch; reopening flips the key null -> set, which refetches.
    const { data, loading, error } = useAsyncResource<MySalarySlipTO[]>(open ? SLIPS_KEY : null, fetchMySalarySlips);
    const [downloading, setDownloading] = useState<string | null>(null);
    const [downloadError, setDownloadError] = useState<string | null>(null);
    // A blob cannot be saved from the Android WebView shell.
    const canDownload = !Capacitor.isNativePlatform();
    const slips = data ?? [];

    const handleDownload = useCallback(async (yearMonth: string): Promise<void> => {
        setDownloading(yearMonth);
        setDownloadError(null);
        try {
            const { blob, filename } = await downloadMySalarySlip(yearMonth);
            downloadBlob(blob, filename);
        } catch (err) {
            logger.error("Failed to download own salary slip:", err);
            setDownloadError("Could not download the salary slip. Please try again.");
        } finally {
            setDownloading(null);
        }
    }, []);

    return (
        <ResponsiveSheet open={open} onClose={onClose} title="My salary slips" testId="my-salary-slips-sheet">
            {loading && slips.length === 0 && error === null && (
                <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                    <CircularProgress size={24} aria-label="Loading salary slips" />
                </Box>
            )}
            {error !== null && (
                <Typography role="alert" variant="body2" color="error" sx={{ mb: 1 }}>
                    {`Could not load salary slips: ${error}`}
                </Typography>
            )}
            {downloadError !== null && (
                <Typography role="alert" variant="body2" color="error" sx={{ mb: 1 }}>{downloadError}</Typography>
            )}
            {!loading && error === null && slips.length === 0 && (
                <Typography variant="body2" sx={{ color: "#8a807a", py: 1 }}>No salary slips yet</Typography>
            )}
            {slips.map((slip) => (
                <Box
                    key={slip.yearMonth}
                    data-testid={`my-salary-slip-${slip.yearMonth}`}
                    sx={{
                        display: "flex", alignItems: "center", gap: 1, py: 1.25,
                        borderBottom: "1px solid #f1eae4",
                    }}
                >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ color: "#3b352c", fontWeight: 600 }}>{monthLabel(slip.yearMonth)}</Typography>
                        <Typography variant="body2" sx={{ color: "#8a807a" }}>{issuedLabel(slip.issuedAt)}</Typography>
                    </Box>
                    {canDownload && (
                        <Button
                            onClick={() => { void handleDownload(slip.yearMonth); }}
                            disabled={downloading !== null}
                            aria-label={`Download ${monthLabel(slip.yearMonth)} salary slip`}
                            sx={{ textTransform: "none", fontWeight: 700, color: BRAND_RED, flexShrink: 0 }}
                        >
                            {downloading === slip.yearMonth ? "Downloading…" : "Download PDF"}
                        </Button>
                    )}
                </Box>
            ))}
        </ResponsiveSheet>
    );
}
