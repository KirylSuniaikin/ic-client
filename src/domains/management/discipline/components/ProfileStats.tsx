import React from "react";
import { Box, Typography } from "@mui/material";
import { ZONE_STYLE } from "../zone";
import type { DisciplineZone, MyMonthHoursTO } from "../types";
import { formatHours, formatPeriodRange } from "../../personal/format";

export type ProfileStatsProps = {
    score: number | null;
    zone: DisciplineZone | null;
    activeCount: number | null;
    hours: MyMonthHoursTO | null;
};

const Stat: React.FC<{ value: string; label: string; testId: string; color?: string }> = ({ value, label, testId, color }) => (
    <Box sx={{ flex: 1, textAlign: "center", px: 0.5 }}>
        <Typography data-testid={testId} sx={{ fontWeight: 800, fontSize: 28, lineHeight: 1.1, color }}>{value}</Typography>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
    </Box>
);

// Hours are the calendar month to date; a true zero reads "0 h", a missing value reads "–".
const ProfileStats: React.FC<ProfileStatsProps> = ({ score, zone, activeCount, hours }) => (
    <Box data-testid="profile-stats" sx={{ mb: 2 }}>
        <Box sx={{ display: "flex", alignItems: "stretch", "& > * + *": { borderLeft: "1px solid", borderColor: "grey.200" } }}>
            <Stat
                value={score === null ? "–" : String(score)}
                label="Score"
                testId="my-profile-score"
                color={zone === null ? undefined : ZONE_STYLE[zone].bg}
            />
            <Stat value={hours === null ? "–" : formatHours(hours.totalHours)} label="Hours this month" testId="profile-hours" />
            <Stat value={activeCount === null ? "–" : String(activeCount)} label="Violations" testId="profile-active-count" />
        </Box>
        {hours !== null && (
            <Typography data-testid="profile-hours-range" variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: "center" }}>
                {formatPeriodRange(hours.periodStart, hours.periodEnd)}
            </Typography>
        )}
    </Box>
);

export default ProfileStats;
