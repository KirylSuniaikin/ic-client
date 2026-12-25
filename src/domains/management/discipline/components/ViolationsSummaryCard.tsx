import React from "react";
import { Box, Typography } from "@mui/material";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { BRAND_RED } from "../../../../shared/utils/theme";
import type { StaffDisciplineTO } from "../types";
import { partitionViolations } from "../violations";
import { ZONE_STYLE } from "../zone";
import { CARD_SX } from "./ScoreCard";

export type ViolationsSummaryCardProps = {
    record: StaffDisciplineTO | null;
    onOpen: () => void;
};

const ViolationsSummaryCard: React.FC<ViolationsSummaryCardProps> = ({ record, onOpen }) => {
    if (record === null) return null;
    const { active, pending } = partitionViolations(record.violations);
    const total = active.length + pending.length;
    if (total === 0) return null;

    // Red only when something is waiting on the person; otherwise the amber "heads up" accent.
    const accent = pending.length > 0 ? BRAND_RED : ZONE_STYLE.YELLOW.bg;
    return (
        <Box
            role="button"
            tabIndex={0}
            data-testid="violations-summary-card"
            data-accent={accent}
            onClick={onOpen}
            onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>): void => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen();
                }
            }}
            sx={{
                ...CARD_SX,
                borderLeft: `4px solid ${accent}`,
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                cursor: "pointer",
            }}
        >
            <Box
                sx={{
                    width: 40,
                    height: 40,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    color: accent,
                    // 8-digit hex: the accent at ~15% alpha, so the tint follows the accent without a new colour.
                    bgcolor: `${accent}26`,
                }}
            >
                <ErrorOutlineRoundedIcon />
            </Box>
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, fontSize: 15, color: "#3b352c" }}>
                    {`${total} active violation${total === 1 ? "" : "s"}`}
                </Typography>
                {pending.length > 0 && (
                    <Typography variant="body2" sx={{ color: "#8a807a" }}>
                        {`${pending.length} waiting for your explanation`}
                    </Typography>
                )}
            </Box>
            <ChevronRightRoundedIcon sx={{ color: "#8a807a" }} />
        </Box>
    );
};

export default ViolationsSummaryCard;
