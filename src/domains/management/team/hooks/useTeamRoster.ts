import { useMemo } from "react";
import dayjs from "dayjs";
import { fetchRosterScores, getMonthlyShiftReport, getStaffAdminList } from "../../../../shared/api/management";
import type { IBranch } from "../../inventory/types";
import { useBranchScope } from "../../_shared/hooks/useBranchScope";
import { useAsyncResource } from "../../discipline/hooks/useAsyncResource";
import type { StaffAdminTO } from "../../staff/types";
import { buildTeamRows, type TeamRow } from "../utils/teamRows";

export type UseTeamRosterResult = {
    branch: IBranch;
    rows: TeamRow[];
    staff: StaffAdminTO[];
    loading: boolean;
    error: string | null;
    refresh: () => void;
};

// The branch comes from useBranchScope and no setter is exposed: a manager sees their own branch only.
export function useTeamRoster(fallbackBranch: IBranch): UseTeamRosterResult {
    const { branch } = useBranchScope(fallbackBranch);
    const { data, loading, error, refresh } = useAsyncResource(branch.id, async () => {
        const yearMonth = dayjs().format("YYYY-MM");
        const [staff, scores, report] = await Promise.all([
            getStaffAdminList(branch.id),
            fetchRosterScores(branch.id),
            getMonthlyShiftReport(branch.id, yearMonth),
        ]);
        return { staff, rows: buildTeamRows(staff, scores, report) };
    });

    const staff = useMemo((): StaffAdminTO[] => data?.staff ?? [], [data]);
    const rows = useMemo((): TeamRow[] => data?.rows ?? [], [data]);
    return { branch, rows, staff, loading, error, refresh };
}
