import { fetchMyMonthHours } from "../../../../shared/api/management";
import type { MyMonthHoursTO } from "../../discipline/types";
import { useAsyncResource } from "../../discipline/hooks/useAsyncResource";

export type UseMyMonthHoursResult = {
    hours: MyMonthHoursTO | null;
    loading: boolean;
    error: string | null;
    refresh: () => void;
};

const MY_MONTH_HOURS_KEY = "me-month-hours";

// `enabled` is required: the profile popup is always mounted in AdminTopbar, so a closed popup
// must not fetch. Reopening flips the key null -> set, which refetches.
export function useMyMonthHours(enabled: boolean): UseMyMonthHoursResult {
    const { data, loading, error, refresh } = useAsyncResource(enabled ? MY_MONTH_HOURS_KEY : null, fetchMyMonthHours);
    return { hours: data, loading, error, refresh };
}
