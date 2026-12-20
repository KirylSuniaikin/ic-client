import React, { useEffect, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";
import type { IBranch } from "../../inventory/types";
import type { StaffRoles } from "../../../auth/types";
import { useMyDiscipline } from "../../discipline/hooks/useMyDiscipline";
import ScoreCard from "../../discipline/components/ScoreCard";
import ScoreDetailsSheet from "../../discipline/components/ScoreDetailsSheet";
import ViolationsSummaryCard from "../../discipline/components/ViolationsSummaryCard";
import { partitionViolations } from "../../discipline/violations";
import TeamCard from "../../team/components/TeamCard";
import SpoilageCard from "./SpoilageCard";
import ShiftHoursCard from "./ShiftHoursCard";
import LatestSalarySlipCard from "./LatestSalarySlipCard";

export type PersonalHomeProps = {
    branch: IBranch;
    role: StaffRoles | null;
    userId: number | null;
    username: string | null;
    fullName: string | null;
    // true from AdminHomePage (MANAGER), false from PersonalAccountPage (COOK).
    showTeam: boolean;
    // The host's profile popup runs its own discipline fetch, so a submission made inside it is
    // invisible here until we re-read after it closes.
    profileOpen?: boolean;
};

// Screen 6 of the approved mockup. Named areas, so an absent card (no violations, no Team, no
// Shift) leaves its cell empty instead of shifting the others.
export const MANAGER_GRID_AREAS = '"score team spoilage" "score team shift" "violations team slip"';
export const COOK_GRID_AREAS = '"score spoilage" "score shift" "violations slip"';

// Below md the cards stack in DOM order, so the area is dropped; an empty wrapper (a card that
// rendered nothing, e.g. no salary slip) must not leave a gap row.
const areaSx = (area: string): { gridArea: { xs: string; md: string }; minWidth: number; "&:empty": { display: string } } => ({
    gridArea: { xs: "auto", md: area },
    minWidth: 0,
    "&:empty": { display: "none" },
});

const firstWord = (name: string): string => name.trim().split(/\s+/)[0] ?? "";

const PersonalHome: React.FC<PersonalHomeProps> = ({ branch, role, userId, username, fullName, showTeam, profileOpen = false }) => {
    // One fetch feeds the score card, the violations card and the details sheet.
    const discipline = useMyDiscipline(true);
    const { refresh } = discipline;
    const wasProfileOpen = useRef<boolean>(profileOpen);
    useEffect(() => {
        if (wasProfileOpen.current && !profileOpen) refresh();
        wasProfileOpen.current = profileOpen;
    }, [profileOpen, refresh]);
    const [detailsOpen, setDetailsOpen] = useState<boolean>(false);
    const openDetails = (): void => setDetailsOpen(true);

    const { record } = discipline;
    let hasViolations = false;
    if (record !== null) {
        const { active, pending } = partitionViolations(record.violations);
        hasViolations = active.length + pending.length > 0;
    }
    const areas = showTeam ? MANAGER_GRID_AREAS : COOK_GRID_AREAS;
    const greetingName = firstWord(fullName ?? username ?? "");

    return (
        <Box data-testid="personal-home">
            {greetingName !== "" && (
                <Typography
                    data-testid="personal-home-greeting"
                    sx={{ display: { xs: "none", md: "block" }, fontWeight: 800, fontSize: 22, color: "#3b352c", mb: 2 }}
                >
                    {`Hi, ${greetingName}`}
                </Typography>
            )}
            <Box
                data-testid="personal-home-grid"
                data-areas={areas}
                sx={{
                    display: "grid",
                    gap: 2,
                    gridTemplateColumns: {
                        xs: "minmax(0, 1fr)",
                        md: showTeam ? "330px minmax(0, 1fr) minmax(0, 1fr)" : "330px minmax(0, 1fr)",
                    },
                    gridTemplateAreas: { xs: "none", md: areas },
                    alignItems: "start",
                }}
            >
                <Box data-area="score" sx={areaSx("score")}>
                    <ScoreCard discipline={discipline} onOpen={openDetails} />
                </Box>
                {hasViolations && (
                    <Box data-area="violations" sx={areaSx("violations")}>
                        <ViolationsSummaryCard record={record} onOpen={openDetails} />
                    </Box>
                )}
                {showTeam && (
                    <Box data-area="team" sx={areaSx("team")}>
                        <TeamCard branch={branch} role={role} />
                    </Box>
                )}
                <Box data-area="spoilage" sx={areaSx("spoilage")}>
                    <SpoilageCard branch={branch} role={role} />
                </Box>
                {userId !== null && username && (
                    <Box data-area="shift" sx={areaSx("shift")}>
                        <ShiftHoursCard branch={branch} role={role} staffId={userId} username={username} />
                    </Box>
                )}
                <Box data-area="slip" sx={areaSx("slip")}>
                    <LatestSalarySlipCard />
                </Box>
            </Box>
            <ScoreDetailsSheet open={detailsOpen} onClose={() => setDetailsOpen(false)} discipline={discipline} />
        </Box>
    );
};

export default PersonalHome;
