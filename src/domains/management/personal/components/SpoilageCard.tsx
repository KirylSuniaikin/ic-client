import { useState } from "react";
import { Box, Button, Skeleton, Typography } from "@mui/material";
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import { formatBd } from "../../statistics/components/business/businessFormat";
import { WriteOffsScreen } from "../../writeoffs/components/WriteOffsScreen";
import { useMyWriteOffSummary } from "../../writeoffs/hooks/useMyWriteOffSummary";
import { formatMonthName } from "../format";

type Props = {
    branch: IBranch;
    role: StaffRoles | null;
};

function countLine(entryCount: number): string {
    if (entryCount === 0) return "No write-offs this month";
    return `${entryCount} ${entryCount === 1 ? "write-off" : "write-offs"} under your name`;
}

// Card chrome from DESIGN.md. Owns the spoilage report it opens, so the page only composes it.
export default function SpoilageCard({ branch, role }: Props): JSX.Element {
    const { summary, loading, error, refresh } = useMyWriteOffSummary();
    const [reportOpen, setReportOpen] = useState<boolean>(false);

    return (
        <Box
            data-testid="spoilage-card"
            sx={{
                borderRadius: 4, border: "1px solid #f1eae4", bgcolor: "#ffffff",
                boxShadow: "0 2px 12px rgba(0,0,0,0.08)", p: 2,
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Box
                    sx={{
                        width: 48, height: 48, borderRadius: "50%", bgcolor: "#FCE9E9", color: BRAND_RED,
                        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                    }}
                >
                    <DeleteSweepRoundedIcon />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    {summary === null && error === null && loading && (
                        <Box data-testid="spoilage-card-skeleton">
                            <Skeleton variant="text" width="50%" />
                            <Skeleton variant="text" width="70%" height={36} />
                            <Skeleton variant="text" width="60%" />
                        </Box>
                    )}
                    {error !== null && (
                        <Box>
                            <Typography variant="body2" sx={{ color: "#8a807a" }}>Spoilage</Typography>
                            <Typography role="alert" variant="body2" color="error">
                                {`Could not load spoilage: ${error}`}
                            </Typography>
                            <Button
                                onClick={refresh}
                                size="small"
                                sx={{ textTransform: "none", fontWeight: 700, color: BRAND_RED, px: 0 }}
                            >
                                Retry
                            </Button>
                        </Box>
                    )}
                    {summary !== null && error === null && (
                        <Box>
                            <Typography variant="body2" sx={{ color: "#8a807a" }}>
                                {`Spoilage · ${formatMonthName(summary.month)}`}
                            </Typography>
                            <Typography sx={{ color: "#3b352c", fontWeight: 800, fontSize: "1.5rem", lineHeight: 1.2 }}>
                                {`${formatBd(summary.totalCost)} BD`}
                            </Typography>
                            <Typography variant="body2" sx={{ color: "#8a807a" }}>{countLine(summary.entryCount)}</Typography>
                            {summary.uncostedLines > 0 && (
                                <Typography variant="caption" sx={{ color: "#8a807a", display: "block" }}>
                                    {`${summary.uncostedLines} ${summary.uncostedLines === 1 ? "entry has" : "entries have"} no cost yet`}
                                </Typography>
                            )}
                        </Box>
                    )}
                </Box>
            </Box>
            {summary !== null && error === null && (
                <Button
                    fullWidth
                    onClick={() => setReportOpen(true)}
                    sx={{ mt: 1.5, textTransform: "none", fontWeight: 700, color: BRAND_RED, bgcolor: "#FCE9E9", borderRadius: 3 }}
                >
                    This month&apos;s report ›
                </Button>
            )}
            <WriteOffsScreen
                open={reportOpen}
                onClose={() => setReportOpen(false)}
                branch={branch}
                role={role}
                initialMonth={summary?.month ?? null}
            />
        </Box>
    );
}
