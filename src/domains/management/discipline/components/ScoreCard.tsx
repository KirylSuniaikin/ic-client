import React from "react";
import { Box, Button, Skeleton, Typography } from "@mui/material";
import type { UseStaffDisciplineResult } from "../hooks/useStaffDiscipline";
import { SCORE_COPY } from "../scoreCopy";
import type { ScoreCopy } from "../scoreCopy";
import ScoreRing from "./ScoreRing";

export type ScoreCardProps = {
    discipline: UseStaffDisciplineResult;
    onOpen: () => void;
    copy?: ScoreCopy;
};

export const CARD_SX = {
    bgcolor: "#ffffff",
    border: "1px solid #f1eae4",
    borderRadius: 4,
    boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
    p: 2,
    minWidth: 0,
} as const;

const ScoreCard: React.FC<ScoreCardProps> = ({ discipline, onOpen, copy = SCORE_COPY }) => {
    const { record, loading, error, refresh } = discipline;

    // Not a role="button": the Retry control inside must not be nested in another interactive element.
    if (error !== null) {
        return (
            <Box data-testid="score-card" sx={{ ...CARD_SX, textAlign: "center" }}>
                <Typography role="alert" variant="body2" color="error" sx={{ mb: 1 }}>
                    {`Could not load your score: ${error}`}
                </Typography>
                <Button size="small" onClick={refresh} sx={{ textTransform: "none", fontWeight: 700 }}>
                    Retry
                </Button>
            </Box>
        );
    }

    if (record === null) {
        return (
            <Box
                data-testid="score-card"
                aria-busy={loading}
                sx={{ ...CARD_SX, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1.5, py: 3 }}
            >
                <Skeleton variant="circular" width={210} height={210} data-testid="score-card-skeleton" />
                <Skeleton variant="text" width={120} />
            </Box>
        );
    }

    const hint = copy.zoneHints[record.zone];
    return (
        <Box
            role="button"
            tabIndex={0}
            aria-label="Open score details"
            data-testid="score-card"
            onClick={onOpen}
            onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>): void => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen();
                }
            }}
            sx={{
                ...CARD_SX,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                py: 3,
                cursor: "pointer",
            }}
        >
            <ScoreRing score={record.score} zone={record.zone} size="lg" />
            {hint !== "" && (
                <Typography variant="body2" sx={{ color: "#8a807a", mt: 0.5, textAlign: "center" }}>
                    {hint}
                </Typography>
            )}
        </Box>
    );
};

export default ScoreCard;
