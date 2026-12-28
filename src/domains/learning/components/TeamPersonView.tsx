import * as React from "react";
import { Box, Typography } from "@mui/material";
import { LoadingState } from "../ui/LearnBlocks";
import { SECTION_CARD_SX } from "../../delivery/components/sheetStyles";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { useStaffLearning } from "../hooks/useTeamLearning";
import { LessonCard } from "./LessonCard";
import { TeamErrorState, useRoleBranchLine } from "./TeamLearningView";
import type { StaffLearningTO } from "../types";

function PersonBody({ data }: { data: StaffLearningTO }): React.JSX.Element {
    const roleLine = useRoleBranchLine(data.roleName, data.branchName);
    return (
        <Box data-testid="learn-team-person" sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            <Box>
                <Typography variant="h6" sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>
                    {data.name}
                </Typography>
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                    {roleLine}
                </Typography>
            </Box>
            <Box sx={SECTION_CARD_SX}>
                {data.lessons.map((lesson) => (
                    <LessonCard key={`${lesson.source}:${lesson.id}`} lesson={lesson} />
                ))}
            </Box>
        </Box>
    );
}

export function TeamPersonView({ staffId }: { staffId: number }): React.JSX.Element {
    const { data, loading, error, reload } = useStaffLearning(staffId);
    if (loading) return <LoadingState />;
    if (data === null) return <TeamErrorState failure={error ?? { status: null, code: null }} onRetry={reload} />;
    return <PersonBody data={data} />;
}
