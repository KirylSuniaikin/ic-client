import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { createWriteOffReport, fetchWriteOffMonths } from "../../../../shared/api/management";
import type { WriteOffReportCardTO } from "../types";

export interface UseWriteOffMonthsResult {
    months: string[];
    /** Per-month spoilage at cost, MANAGER and above only; null otherwise. */
    totals: Record<string, number> | null;
    /** Per-month report name from the server; null when it sent none (an older server). */
    titles: Record<string, string> | null;
    /** Every report on its own, newest first; null from a server that lists months only. */
    reports: WriteOffReportCardTO[] | null;
    /** The business month new reports and entries go into; null until loaded. */
    currentMonth: string | null;
    loading: boolean;
    error: string | null;
    clearError: () => void;
    /** Fetches again in the background, e.g. after an entry was added or deleted and a month total moved. */
    reload: () => void;
    /** Creates a new, empty report for the current month and puts it first in `reports`. Rejects on failure. */
    createReport: () => Promise<WriteOffReportCardTO>;
}

function monthsError(reason: unknown): string {
    return `Could not load spoilage reports: ${reason instanceof Error ? reason.message : String(reason)}`;
}

/** The spoilage reports of a branch, server-decided, newest first. */
export function useWriteOffMonths(open: boolean, branchId: string): UseWriteOffMonthsResult {
    const [months, setMonths] = useState<string[]>([]);
    const [totals, setTotals] = useState<Record<string, number> | null>(null);
    const [titles, setTitles] = useState<Record<string, string> | null>(null);
    const [reports, setReports] = useState<WriteOffReportCardTO[] | null>(null);
    const [currentMonth, setCurrentMonth] = useState<string | null>(null);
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
                setReports(response.reports ?? null);
                setCurrentMonth(response.currentMonth ?? response.months[0] ?? null);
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
        setReports(null);
        setCurrentMonth(null);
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

    const createReport = useCallback(async (): Promise<WriteOffReportCardTO> => {
        const created = await createWriteOffReport(branchId);
        setReports(prev => [created, ...(prev ?? [])]);
        return created;
    }, [branchId]);

    return { months, totals, titles, reports, currentMonth, loading, error, clearError, reload, createReport };
}
