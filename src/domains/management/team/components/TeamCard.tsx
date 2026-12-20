import React, { useMemo, useState } from "react";
import { Alert, Box, Button, CircularProgress, Typography, useMediaQuery } from "@mui/material";
import { grey } from "@mui/material/colors";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { StaffRoles } from "../../../auth/types";
import theme from "../../../../shared/utils/theme";
import type { IBranch } from "../../inventory/types";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import DisciplineDrawer from "../../discipline/components/DisciplineDrawer";
import ScoreRing from "../../discipline/components/ScoreRing";
import { CARD_SX } from "../../discipline/components/ScoreCard";
import type { StaffAdminTO } from "../../staff/types";
import { useTeamRoster } from "../hooks/useTeamRoster";
import { sortTeamRowsLowestFirst, type TeamRow } from "../utils/teamRows";

export type TeamCardProps = {
    branch: IBranch;
    role: StaffRoles | null;
    // The viewer's own row is left out: their score is already the big ring above.
    selfId?: number | null;
};

const PHONE_ROW_CAP = 4;

function prettyRole(role: StaffRoles): string {
    return role.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

const NoScoreRing: React.FC = () => (
    <Box
        data-testid="team-no-score"
        sx={{
            width: 40, height: 40, flexShrink: 0, borderRadius: "50%", boxSizing: "border-box",
            border: `4px solid ${grey[200]}`, display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 13, fontWeight: 700, color: "#8a807a",
        }}
    >
        -
    </Box>
);

type TeamPersonRowProps = { row: TeamRow; onOpen: (staff: StaffAdminTO) => void };

const TeamPersonRow: React.FC<TeamPersonRowProps> = ({ row, onOpen }) => {
    const open = (): void => onOpen(row.staff);
    return (
        <Box
            role="button"
            tabIndex={0}
            data-testid={`team-card-row-${row.staffId}`}
            onClick={open}
            onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>): void => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    open();
                }
            }}
            sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 1, cursor: "pointer" }}
        >
            {row.score !== null && row.zone !== null
                ? <ScoreRing score={row.score} zone={row.zone} size="sm" testId={`team-card-ring-${row.staffId}`} />
                : <NoScoreRing />}
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography
                    sx={{ fontWeight: 600, color: "#3b352c", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                    {row.name}
                </Typography>
                <Typography variant="caption" sx={{ color: "#8a807a" }}>{prettyRole(row.role)}</Typography>
            </Box>
            <ChevronRightRoundedIcon sx={{ color: "#8a807a", flexShrink: 0 }} />
        </Box>
    );
};

const TeamCard: React.FC<TeamCardProps> = ({ branch, role, selfId = null }) => {
    const { rows, staff, loading, error, refresh } = useTeamRoster(branch);
    const [target, setTarget] = useState<StaffAdminTO | null>(null);
    const [allOpen, setAllOpen] = useState<boolean>(false);
    const isWide = useMediaQuery(theme.breakpoints.up("md"));
    const sorted = useMemo(
        (): TeamRow[] => sortTeamRowsLowestFirst(rows.filter((r) => r.staffId !== selfId)),
        [rows, selfId],
    );

    const capped = !isWide && sorted.length > PHONE_ROW_CAP;
    const visible = capped ? sorted.slice(0, PHONE_ROW_CAP) : sorted;

    let body: React.ReactNode;
    if (error !== null) {
        body = (
            <Alert severity="error" action={<Button color="inherit" size="small" onClick={refresh}>Retry</Button>}>
                {error}
            </Alert>
        );
    } else if (loading && rows.length === 0) {
        body = <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}><CircularProgress aria-label="Loading team" /></Box>;
    } else if (sorted.length === 0) {
        body = <Typography sx={{ color: "#8a807a", py: 2, textAlign: "center" }}>No team members on this branch yet.</Typography>;
    } else {
        body = (
            <>
                {visible.map((r) => <TeamPersonRow key={r.staffId} row={r} onOpen={setTarget} />)}
                {capped && (
                    <Button
                        onClick={() => setAllOpen(true)}
                        sx={{ textTransform: "none", fontWeight: 700, mt: 0.5, px: 0 }}
                    >
                        Show all ›
                    </Button>
                )}
            </>
        );
    }

    return (
        <Box data-testid="team-card" sx={CARD_SX}>
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, mb: 0.5 }}>
                <Typography component="h3" sx={{ fontWeight: 700, color: "#3b352c", flexGrow: 1 }}>Team</Typography>
                <Typography variant="body2" sx={{ color: "#8a807a" }}>{`${branch.branchName} · ${sorted.length}`}</Typography>
            </Box>
            {body}
            <ResponsiveSheet open={allOpen} onClose={() => setAllOpen(false)} title="Team" testId="team-all-sheet">
                {sorted.map((r) => <TeamPersonRow key={r.staffId} row={r} onOpen={setTarget} />)}
            </ResponsiveSheet>
            {/* Rendered after the sheet so its portal mounts later and paints above it at the same z-index. */}
            <DisciplineDrawer
                open={target !== null}
                target={target}
                callerRole={role}
                roster={staff}
                onClose={() => setTarget(null)}
                onChanged={refresh}
            />
        </Box>
    );
};

export default TeamCard;
