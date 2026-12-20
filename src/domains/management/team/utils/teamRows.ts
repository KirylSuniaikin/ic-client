import { StaffRoles } from "../../../auth/types";
import type { RosterScoreTO, DisciplineZone } from "../../discipline/types";
import type { MonthlyShiftReport } from "../../shift/types";
import type { StaffAdminTO } from "../../staff/types";

// Deliberately carries no pay field: the team screen shows people, never cost.
export type TeamRow = {
    staffId: number;
    name: string;
    role: StaffRoles;
    score: number | null;
    zone: DisciplineZone | null;
    hours: number;
    staff: StaffAdminTO;
};

// Deactivated accounts are left out: the screen answers "who is on the team now".
export function buildTeamRows(
    staff: ReadonlyArray<StaffAdminTO>,
    scores: ReadonlyArray<RosterScoreTO>,
    report: MonthlyShiftReport | null,
): TeamRow[] {
    const scoreById = new Map(scores.map((s) => [s.staffId, s]));
    const hoursById = new Map((report?.summaries ?? []).map((s) => [s.staffId, s.totalHours]));

    return staff
        .filter((s) => s.enabled && s.role !== StaffRoles.WORKSTATION)
        .map((s): TeamRow => {
            const score = scoreById.get(s.id);
            return {
                staffId: s.id,
                name: s.fullName ?? s.username,
                role: s.role,
                score: score?.score ?? null,
                zone: score?.zone ?? null,
                hours: hoursById.get(s.id) ?? 0,
                staff: s,
            };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
}

// Problems on top: lowest score first, people nobody has scored yet last.
export function sortTeamRowsLowestFirst(rows: ReadonlyArray<TeamRow>): TeamRow[] {
    return [...rows].sort((a, b) => {
        if (a.score === null && b.score === null) return a.name.localeCompare(b.name);
        if (a.score === null) return 1;
        if (b.score === null) return -1;
        return a.score - b.score || a.name.localeCompare(b.name);
    });
}

export function formatTeamHours(hours: number): string {
    return `${Number(hours.toFixed(2))} h`;
}
