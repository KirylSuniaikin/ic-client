import React, { useEffect, useRef } from "react";
import { Box, Button, CircularProgress, Typography } from "@mui/material";
import { fetchMySalarySlips } from "../../../../shared/api/management";
import type { MySalarySlipTO } from "../../../../shared/api/management";
import { BRAND_RED } from "../../../../shared/utils/theme";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import { useAsyncResource } from "../../discipline/hooks/useAsyncResource";
import { formatIssuedLabel as issuedLabel, formatMonthLabel as monthLabel } from "../format";
import { useMySalarySlipDownload } from "../hooks/useMySalarySlipDownload";

type Props = {
    open: boolean;
    onClose: () => void;
    /**
     * YYYY-MM of the slip a notification is about: once the list has it, that slip opens (the
     * phone's PDF viewer in IC Crew) and its row is marked. Absent or not issued, the plain list.
     */
    openMonth?: string;
};

const SLIPS_KEY = "me-salary-slips";

// The caller's own issued slips only. The list is whatever the owner actually issued, so an empty
// list is a normal state ("No salary slips yet"), not an error.
export default function MySalarySlipsSheet({ open, onClose, openMonth }: Props): JSX.Element {
    // Closed sheets must not fetch; reopening flips the key null -> set, which refetches.
    const { data, loading, error } = useAsyncResource<MySalarySlipTO[]>(open ? SLIPS_KEY : null, fetchMySalarySlips);
    const { downloading, error: downloadError, canDownload, download: handleDownload } = useMySalarySlipDownload();
    const slips = data ?? [];
    // One-shot per month: a re-render or a refetch must not open the same PDF again.
    const openedMonthRef = useRef<string | null>(null);
    const linkedSlipIssued = openMonth !== undefined && slips.some((slip) => slip.yearMonth === openMonth);

    useEffect(() => {
        // Reopened later for the same month (a second notification), it opens the slip again.
        if (!open) openedMonthRef.current = null;
    }, [open]);

    useEffect(() => {
        if (!open || openMonth === undefined || !linkedSlipIssued || !canDownload) return;
        if (openedMonthRef.current === openMonth) return;
        openedMonthRef.current = openMonth;
        void handleDownload(openMonth);
    }, [open, openMonth, linkedSlipIssued, canDownload, handleDownload]);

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
                    data-linked={slip.yearMonth === openMonth ? "true" : undefined}
                    sx={{
                        display: "flex", alignItems: "center", gap: 1, py: 1.25,
                        borderBottom: "1px solid #f1eae4",
                        ...(slip.yearMonth === openMonth ? { bgcolor: "#FCE9E9", borderRadius: 2, px: 1 } : {}),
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
