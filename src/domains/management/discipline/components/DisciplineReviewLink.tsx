import React, { useEffect, useMemo } from "react";
import { hasCityAccess, type StaffRoles } from "../../../auth/types";
import { useStaffAccounts } from "../../staff/hooks/useStaffAccounts";
import type { StaffAdminTO } from "../../staff/types";
import DisciplineDrawer from "./DisciplineDrawer";

export type DisciplineReviewLinkProps = {
    staffId: number;
    role: StaffRoles | null;
    /** The manager's own branch; city roles read every branch. */
    branchId: string;
    onClose: () => void;
};

/**
 * An "employee answered" alert: opens the employee's discipline record, where the answer and the
 * review actions are, the same drawer the team card and Account Manager open. Closes itself when
 * the person is not on a list the caller may read.
 */
export default function DisciplineReviewLink({ staffId, role, branchId, onClose }: DisciplineReviewLinkProps): React.JSX.Element | null {
    const { staff, loading, error, refresh } = useStaffAccounts(hasCityAccess(role) ? undefined : branchId);
    const target = useMemo((): StaffAdminTO | null => staff.find((s) => s.id === staffId) ?? null, [staff, staffId]);
    const notFound = !loading && (error !== null || (staff.length > 0 && target === null));

    useEffect(() => {
        if (notFound) onClose();
    }, [notFound, onClose]);

    if (target === null) return null;
    return (
        <DisciplineDrawer
            open
            target={target}
            callerRole={role}
            roster={staff}
            onClose={onClose}
            onChanged={refresh}
        />
    );
}
