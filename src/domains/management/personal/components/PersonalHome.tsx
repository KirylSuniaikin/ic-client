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
import LearnCard from "./LearnCard";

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

// Screen 6 of the approved mockup, laid out as columns. Each column stretches to the tallest one
// and its cards share the height, so the bottoms line up and a missing card (no violations, no
// slip) leaves no gap. Below md the columns stack, which keeps the phone order
// score → violations → learn → team → spoilage → shift → slip.
export const MANAGER_COLUMNS = "score,violations,learn|team|spoilage,shift,slip";
export const COOK_COLUMNS = "score,violations,learn|spoilage,shift,slip";

const COLUMN_SX = { display: "flex", flexDirection: "column", gap: 2, minWidth: 0 } as const;

// A wrapper whose card rendered nothing (e.g. no salary slip) must not take a gap slot.
const areaSx = {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    "& > *": { flex: { md: "1 1 auto" } },
    "&:empty": { display: "none" },
} as const;

// Same colour as the admin top bar, so the page and the bar read as one surface.
export const HOME_BACKGROUND = "#fbfaf6";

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
    const columns = showTeam ? MANAGER_COLUMNS : COOK_COLUMNS;
    const greetingName = firstWord(fullName ?? username ?? "");

    return (
        <Box
            data-testid="personal-home"
            sx={{
                bgcolor: HOME_BACKGROUND,
                minHeight: "100dvh",
                boxSizing: "border-box",
                px: { xs: 2, md: 3 },
                py: { xs: 2, md: 3 },
            }}
        >
            <Box sx={{ maxWidth: 1200, mx: "auto" }}>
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
                    data-columns={columns}
                    sx={{
                        display: "grid",
                        gap: 2,
                        gridTemplateColumns: {
                            xs: "minmax(0, 1fr)",
                            md: showTeam ? "330px minmax(0, 1fr) minmax(0, 1fr)" : "330px minmax(0, 1fr)",
                        },
                        alignItems: "stretch",
                    }}
                >
                    <Box sx={COLUMN_SX}>
                        <Box data-area="score" sx={areaSx}>
                            <ScoreCard discipline={discipline} onOpen={openDetails} />
                        </Box>
                        {hasViolations && (
                            <Box data-area="violations" sx={areaSx}>
                                <ViolationsSummaryCard record={record} onOpen={openDetails} />
                            </Box>
                        )}
                        <Box data-area="learn" sx={areaSx}>
                            <LearnCard />
                        </Box>
                    </Box>
                    {showTeam && (
                        <Box sx={COLUMN_SX}>
                            <Box data-area="team" sx={areaSx}>
                                <TeamCard branch={branch} role={role} selfId={userId} />
                            </Box>
                        </Box>
                    )}
                    <Box sx={COLUMN_SX}>
                        <Box data-area="spoilage" sx={areaSx}>
                            <SpoilageCard branch={branch} role={role} />
                        </Box>
                        {userId !== null && username && (
                            <Box data-area="shift" sx={areaSx}>
                                <ShiftHoursCard branch={branch} role={role} staffId={userId} username={username} />
                            </Box>
                        )}
                        <Box data-area="slip" sx={areaSx}>
                            <LatestSalarySlipCard />
                        </Box>
                    </Box>
                </Box>
            </Box>
            <ScoreDetailsSheet open={detailsOpen} onClose={() => setDetailsOpen(false)} discipline={discipline} />
        </Box>
    );
};

export default PersonalHome;
