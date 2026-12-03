import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { fetchWriteOffMonths } from "../../../../shared/api/management";

export interface UseWriteOffMonthsResult {
    months: string[];
    loading: boolean;
    error: string | null;
    clearError: () => void;
}

function monthsError(reason: unknown): string {
    return `Could not load spoilage reports: ${reason instanceof Error ? reason.message : String(reason)}`;
}

/** The months that have spoilage for a branch (server-decided, newest first, current month always in). */
export function useWriteOffMonths(open: boolean, branchId: string): UseWriteOffMonthsResult {
    const [months, setMonths] = useState<string[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Only the latest request may land: a slow response for the previous branch must not overwrite it.
    const requestTokenRef = useRef<number>(0);

    useEffect(() => {
        const token = ++requestTokenRef.current;
        setMonths([]);
        setError(null);
        if (!open) {
            setLoading(false);
            return;
        }

        setLoading(true);
        void (async (): Promise<void> => {
            try {
                const response = await fetchWriteOffMonths(branchId);
                if (token === requestTokenRef.current) setMonths(response.months);
            } catch (err) {
                if (token !== requestTokenRef.current) return;
                logger.error("Failed to load write-off months", err);
                setError(monthsError(err));
            } finally {
                if (token === requestTokenRef.current) setLoading(false);
            }
        })();
    }, [open, branchId]);

    const clearError = useCallback((): void => setError(null), []);

    return { months, loading, error, clearError };
}
