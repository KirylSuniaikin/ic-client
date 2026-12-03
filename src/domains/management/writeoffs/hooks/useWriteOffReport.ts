import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { fetchWriteOffReport } from "../../../../shared/api/management";
import type { WriteOffMonthReportTO } from "../types";

export interface UseWriteOffReportResult {
    report: WriteOffMonthReportTO | null;
    loading: boolean;
    error: string | null;
    clearError: () => void;
    reload: () => void;
}

function reportError(reason: unknown): string {
    return `Could not load spoilage entries: ${reason instanceof Error ? reason.message : String(reason)}`;
}

/**
 * One month's report for a branch. Cards, role split and totals are all server-side; `yearMonth`
 * null means no report is open, which drops the data so the next opening starts clean.
 */
export function useWriteOffReport(yearMonth: string | null, branchId: string): UseWriteOffReportResult {
    const [report, setReport] = useState<WriteOffMonthReportTO | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState<number>(0);

    // Only the latest request may land: a slow response for an old month must not overwrite a newer one.
    const requestTokenRef = useRef<number>(0);

    useEffect(() => {
        const token = ++requestTokenRef.current;
        if (yearMonth === null) {
            setReport(null);
            setLoading(false);
            setError(null);
            return;
        }

        setLoading(true);
        void (async (): Promise<void> => {
            try {
                const next = await fetchWriteOffReport(branchId, yearMonth);
                if (token !== requestTokenRef.current) return;
                setReport(next);
                setError(null);
            } catch (err) {
                if (token !== requestTokenRef.current) return;
                logger.error("Failed to load the write-off report", err);
                setError(reportError(err));
            } finally {
                if (token === requestTokenRef.current) setLoading(false);
            }
        })();
    }, [yearMonth, branchId, reloadKey]);

    const reload = useCallback((): void => setReloadKey(k => k + 1), []);
    const clearError = useCallback((): void => setError(null), []);

    return { report, loading, error, clearError, reload };
}
