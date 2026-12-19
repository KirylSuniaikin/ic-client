import { useEffect, useState } from "react";
import { getWorkingHours } from "../../../../shared/api/management";
import type { WorkingHoursSchedule } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";

/**
 * A branch's working hours, read once, for a form to start from. Null while it is read, when there is no branch,
 * when none are set, or when the read fails: the caller then keeps its own default, so a failure is only logged.
 */
export function useBranchWorkingHours(branchId: string | null): WorkingHoursSchedule | null {
    const [schedule, setSchedule] = useState<WorkingHoursSchedule | null>(null);

    useEffect(() => {
        if (branchId === null) return;
        let cancelled = false;
        getWorkingHours(branchId)
            .then(response => {
                if (!cancelled) setSchedule(response?.schedule ?? null);
            })
            .catch((failure: unknown) => {
                logger.warn("Could not read the branch working hours to start the Keeta selling time from:", failure);
            });
        return () => {
            cancelled = true;
        };
    }, [branchId]);

    return schedule;
}
