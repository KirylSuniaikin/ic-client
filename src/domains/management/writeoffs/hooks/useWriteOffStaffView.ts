import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { fetchWriteOffsByStaff } from "../../../../shared/api/management";
import type { ShiftDateRange } from "../../shift/types";
import type { WriteOffStaffViewTO } from "../types";

export interface UseWriteOffStaffViewResult {
    view: WriteOffStaffViewTO | null;
    loading: boolean;
    error: string | null;
    clearError: () => void;
    reload: () => void;
}

function viewError(reason: unknown): string {
    return `Could not load spoilage entries: ${reason instanceof Error ? reason.message : String(reason)}`;
}

/**
 * The manager view: every staff member's write-offs for a period, grouped per staff member by the
 * server (which also enforces MANAGER-and-above). `range` null = the server's default window, which
 * comes back on the view so the screen never computes a business day itself.
 */
export function useWriteOffStaffView(
    open: boolean,
    branchId: string,
    range: ShiftDateRange | null,
): UseWriteOffStaffViewResult {
    const [view, setView] = useState<WriteOffStaffViewTO | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState<number>(0);

    // Only the latest request may land: a slow response for an old range must not overwrite a newer one.
    const requestTokenRef = useRef<number>(0);

    const from = range?.from;
    const to = range?.to;

    useEffect(() => {
        const token = ++requestTokenRef.current;
        if (!open) {
            setView(null);
            setLoading(false);
            setError(null);
            return;
        }

        setLoading(true);
        void (async (): Promise<void> => {
            try {
                const next = await fetchWriteOffsByStaff(
                    branchId,
                    from !== undefined && to !== undefined ? { from, to } : undefined,
                );
                if (token !== requestTokenRef.current) return;
                setView(next);
                setError(null);
            } catch (err) {
                if (token !== requestTokenRef.current) return;
                logger.error("Failed to load write-offs by staff", err);
                setError(viewError(err));
            } finally {
                if (token === requestTokenRef.current) setLoading(false);
            }
        })();
    }, [open, branchId, from, to, reloadKey]);

    const reload = useCallback((): void => setReloadKey(k => k + 1), []);
    const clearError = useCallback((): void => setError(null), []);

    return { view, loading, error, clearError, reload };
}
