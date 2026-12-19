import React, { useState } from "react";
import {
    Alert, Box, Button, CircularProgress, Container, Paper, Table, TableBody, TableCell, TableHead, TableRow,
    Typography, useMediaQuery,
} from "@mui/material";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import DisciplineDrawer from "../../discipline/components/DisciplineDrawer";
import MyDisciplineBox from "../../discipline/components/MyDisciplineBox";
import MyProfileDrawer from "../../discipline/components/MyProfileDrawer";
import ScoreBadge from "../../discipline/components/ScoreBadge";
import type { StaffAdminTO } from "../../staff/types";
import { useTeamRoster } from "../hooks/useTeamRoster";
import { formatTeamHours, type TeamRow } from "../utils/teamRows";

export type TeamScreenProps = {
    branch: IBranch;
    role: StaffRoles | null;
    userName: string;
};

function prettyRole(role: StaffRoles): string {
    return role.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function ScoreCell({ row }: { row: TeamRow }): React.JSX.Element {
    if (row.score === null || row.zone === null) return <Typography component="span" color="text.secondary">—</Typography>;
    return <ScoreBadge score={row.score} zone={row.zone} size="md" testId={`team-score-${row.staffId}`} />;
}

const NAME_SX = { fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;

const TeamScreen: React.FC<TeamScreenProps> = ({ branch, role, userName }) => {
    const { rows, staff, loading, error, refresh } = useTeamRoster(branch);
    const [target, setTarget] = useState<StaffAdminTO | null>(null);
    const [profileOpen, setProfileOpen] = useState<boolean>(false);
    const isDesktop = useMediaQuery("(min-width:600px)");

    let body: React.ReactNode;
    if (error !== null) {
        body = (
            <Alert severity="error" action={<Button color="inherit" size="small" onClick={refresh}>Retry</Button>}>
                {error}
            </Alert>
        );
    } else if (loading && rows.length === 0) {
        body = <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}><CircularProgress aria-label="Loading team" /></Box>;
    } else if (rows.length === 0) {
        body = <Typography color="text.secondary" sx={{ py: 6, textAlign: "center" }}>No team members on this branch yet.</Typography>;
    } else if (isDesktop) {
        body = (
            <Paper variant="outlined" sx={{ borderRadius: 3, overflow: "hidden" }}>
                <Table data-testid="team-table">
                    <TableHead>
                        <TableRow>
                            <TableCell>Name</TableCell>
                            <TableCell>Role</TableCell>
                            <TableCell>Score</TableCell>
                            <TableCell align="right">Hours this month</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {rows.map((r) => (
                            <TableRow key={r.staffId} hover data-testid={`team-row-${r.staffId}`}
                                onClick={() => setTarget(r.staff)} sx={{ cursor: "pointer" }}>
                                <TableCell sx={{ ...NAME_SX, maxWidth: 280 }}>{r.name}</TableCell>
                                <TableCell>{prettyRole(r.role)}</TableCell>
                                <TableCell><ScoreCell row={r} /></TableCell>
                                <TableCell align="right">{formatTeamHours(r.hours)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Paper>
        );
    } else {
        body = (
            <Box data-testid="team-cards" sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {rows.map((r) => (
                    <Paper key={r.staffId} variant="outlined" data-testid={`team-row-${r.staffId}`}
                        onClick={() => setTarget(r.staff)}
                        sx={{ borderRadius: 3, p: 1.5, display: "flex", alignItems: "center", gap: 1.5, cursor: "pointer" }}>
                        <ScoreCell row={r} />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography sx={NAME_SX}>{r.name}</Typography>
                            <Typography variant="caption" color="text.secondary">{prettyRole(r.role)}</Typography>
                        </Box>
                        <Typography sx={{ flexShrink: 0, fontWeight: 600 }}>{formatTeamHours(r.hours)}</Typography>
                    </Paper>
                ))}
            </Box>
        );
    }

    return (
        <Container maxWidth="md" sx={{ py: { xs: 2, sm: 3 } }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>Team</Typography>
            <MyDisciplineBox onOpen={() => setProfileOpen(true)} drawerOpen={profileOpen} />
            {body}
            <MyProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} userName={userName} role={role} />
            <DisciplineDrawer
                open={target !== null}
                target={target}
                callerRole={role}
                roster={staff}
                onClose={() => setTarget(null)}
                onChanged={refresh}
            />
        </Container>
    );
};

export default TeamScreen;
