import { fetchMyWriteOffSummary } from "../../../../shared/api/management";
import { useAsyncResource } from "../../discipline/hooks/useAsyncResource";
import type { WriteOffMySummaryTO } from "../types";

export type UseMyWriteOffSummaryResult = {
    summary: WriteOffMySummaryTO | null;
    loading: boolean;
    error: string | null;
    refresh: () => void;
};

const MY_WRITE_OFF_SUMMARY_KEY = "me-write-off-summary";

// The caller's own spoilage for the current business month. Server decides the month and scope.
export function useMyWriteOffSummary(): UseMyWriteOffSummaryResult {
    const { data, loading, error, refresh } = useAsyncResource(MY_WRITE_OFF_SUMMARY_KEY, fetchMyWriteOffSummary);
    return { summary: data, loading, error, refresh };
}
