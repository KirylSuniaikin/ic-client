import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { fetchWriteOffMonths } from "../../../../shared/api/management";

export interface UseWriteOffMonthsResult {
    months: string[];
    /** Per-month spoilage at cost, MANAGER and above only; null otherwise. */
    totals: Record<string, number> | null;
    /** Per-month report name from the server; null when it sent none (an older server). */
    titles: Record<string, string> | null;
    loading: boolean;
    error: string | null;
    clearError: () => void;
    /** Fetches again in the background, e.g. after an entry was added or deleted and a month total moved. */
    reload: () => void;
}

function monthsError(reason: unknown): string {
    return `Could not load spoilage reports: ${reason instanceof Error ? reason.message : String(reason)}`;
}

/** The months that have spoilage for a branch (server-decided, newest first, current month always in). */
export function useWriteOffMonths(open: boolean, branchId: string): UseWriteOffMonthsResult {
    const [months, setMonths] = useState<string[]>([]);
    const [totals, setTotals] = useState<Record<string, number> | null>(null);
    const [titles, setTitles] = useState<Record<string, string> | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Only the latest request may land: a slow response for the previous branch must not overwrite it.
    const requestTokenRef = useRef<number>(0);

    const load = useCallback((background: boolean): void => {
        const token = ++requestTokenRef.current;
        setError(null);
        if (!background) setLoading(true);
        void (async (): Promise<void> => {
            try {
                const response = await fetchWriteOffMonths(branchId);
                if (token !== requestTokenRef.current) return;
                setMonths(response.months);
                setTotals(response.totals ?? null);
                setTitles(response.titles ?? null);
            } catch (err) {
                if (token !== requestTokenRef.current) return;
                logger.error("Failed to load write-off months", err);
                setError(monthsError(err));
            } finally {
                if (token === requestTokenRef.current) setLoading(false);
            }
        })();
    }, [branchId]);

    useEffect(() => {
        setMonths([]);
        setTotals(null);
        setTitles(null);
        if (!open) {
            ++requestTokenRef.current;
            setError(null);
            setLoading(false);
            return;
        }
        load(false);
    }, [open, load]);

    const clearError = useCallback((): void => setError(null), []);
    const reload = useCallback((): void => {
        if (open) load(true);
    }, [open, load]);

    return { months, totals, titles, loading, error, clearError, reload };
}
