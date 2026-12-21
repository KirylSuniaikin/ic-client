import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { fetchWriteOffReportEntries } from "../../../../shared/api/management";
import type { WriteOffEntriesQuery, WriteOffReportEntriesTO, WriteOffReportRef, WriteOffTO } from "../types";
import type { WriteOffFilters, WriteOffSort } from "../writeOffReportRows";

/**
 * Rows per request: a month's usual worth at once, so the infinite scroll goes unnoticed, then
 * another batch per scroll to the bottom.
 */
export const WRITE_OFF_PAGE_SIZE = 50;
/** The item search waits for a pause in typing before it asks the server. */
export const ITEM_SEARCH_DEBOUNCE_MS = 300;
// A reload after add/delete re-reads what was already scrolled in (up to this many rows, a multiple
// of the page size so the next page's offset still lines up, and within the server's 100-row cap),
// so the list does not collapse.
const MAX_RELOAD_ROWS = 2 * WRITE_OFF_PAGE_SIZE;

export interface UseWriteOffReportEntriesResult {
    /** The latest response: totals and checklist options for the whole month, hasMore. Null before the first. */
    report: WriteOffReportEntriesTO | null;
    /** Every row loaded so far, in the server's order. */
    entries: WriteOffTO[];
    /** BD line cost by entry id over every loaded row. */
    entryCosts: Record<string, number>;
    /** The first page of the current month / filters / sort is on its way. */
    loading: boolean;
    /** A later page is on its way. */
    loadingMore: boolean;
    hasMore: boolean;
    error: string | null;
    clearError: () => void;
    /** Fetches the next page; a no-op while anything is loading or when there is no more. */
    loadMore: () => void;
    /** Re-reads from the first page, keeping as many rows as were loaded (e.g. after an add or delete). */
    reload: () => void;
}

interface Loaded {
    report: WriteOffReportEntriesTO;
    entries: WriteOffTO[];
    entryCosts: Record<string, number>;
    nextPage: number;
}

const NO_ENTRIES: WriteOffTO[] = [];
const NO_COSTS: Record<string, number> = {};

function entriesError(reason: unknown): string {
    return `Could not load spoilage entries: ${reason instanceof Error ? reason.message : String(reason)}`;
}

/**
 * One spoilage report's entries, a page at a time, filtered and sorted by the server. Any change of report, branch, filter or sort starts again from the first page; the item text is
 * debounced (clearing it is not). Only the latest request may land: a slow response for an old
 * query, or an old page of it, is dropped. `reportRef` null means no report is open.
 */
export function useWriteOffReportEntries(
    reportRef: WriteOffReportRef | null, branchId: string, filters: WriteOffFilters, sort: WriteOffSort | null,
): UseWriteOffReportEntriesResult {
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [loadingMore, setLoadingMore] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [reloadKey, setReloadKey] = useState<number>(0);

    const [debouncedItem, setDebouncedItem] = useState<string>(filters.item.trim());
    useEffect(() => {
        const handle = setTimeout(() => setDebouncedItem(filters.item.trim()), ITEM_SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(handle);
    }, [filters.item]);
    const item = filters.item.trim() === "" ? "" : debouncedItem;

    // A stable key, so a new array with the same picks does not refetch.
    const queryKey = JSON.stringify([filters.inputers, filters.reasons, item, sort]);
    const query = useMemo<Omit<WriteOffEntriesQuery, "page" | "size">>(
        () => ({ inputers: filters.inputers, reasons: filters.reasons, item, sort }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [queryKey],
    );

    const requestTokenRef = useRef<number>(0);
    const loadingMoreRef = useRef<boolean>(false);
    const reloadSizeRef = useRef<number>(WRITE_OFF_PAGE_SIZE);
    const scopeRef = useRef<string | null>(null);
    const loadedRef = useRef<Loaded | null>(null);
    loadedRef.current = loaded;

    useEffect(() => {
        const token = ++requestTokenRef.current;
        loadingMoreRef.current = false;
        setLoadingMore(false);
        const size = reloadSizeRef.current;
        reloadSizeRef.current = WRITE_OFF_PAGE_SIZE;

        const scope = reportRef === null ? null : `${branchId}|${reportRef}`;
        if (scope !== scopeRef.current) {
            // Another report or branch: its rows must not show under this one's title.
            scopeRef.current = scope;
            setLoaded(null);
            setError(null);
        }
        if (reportRef === null) {
            setLoading(false);
            return;
        }

        setLoading(true);
        void (async (): Promise<void> => {
            try {
                const next = await fetchWriteOffReportEntries(branchId, reportRef, { ...query, page: 0, size });
                if (token !== requestTokenRef.current) return;
                setLoaded({ report: next, entries: next.entries, entryCosts: next.entryCosts, nextPage: size / WRITE_OFF_PAGE_SIZE });
                setError(null);
            } catch (err) {
                if (token !== requestTokenRef.current) return;
                logger.error("Failed to load the write-off report", err);
                setError(entriesError(err));
            } finally {
                if (token === requestTokenRef.current) setLoading(false);
            }
        })();
    }, [reportRef, branchId, query, reloadKey]);

    const loadMore = useCallback((): void => {
        const current = loadedRef.current;
        if (reportRef === null || current === null || !current.report.hasMore || loading || loadingMoreRef.current) return;
        const token = requestTokenRef.current;
        loadingMoreRef.current = true;
        setLoadingMore(true);
        void (async (): Promise<void> => {
            try {
                const next = await fetchWriteOffReportEntries(
                    branchId, reportRef, { ...query, page: current.nextPage, size: WRITE_OFF_PAGE_SIZE });
                if (token !== requestTokenRef.current) return;
                setLoaded(prev => {
                    if (prev === null) return prev;
                    // Offset paging: a row added meanwhile can repeat at a page boundary.
                    const seen = new Set(prev.entries.map(e => e.id));
                    return {
                        report: next,
                        entries: [...prev.entries, ...next.entries.filter(e => !seen.has(e.id))],
                        entryCosts: { ...prev.entryCosts, ...next.entryCosts },
                        nextPage: prev.nextPage + 1,
                    };
                });
            } catch (err) {
                if (token !== requestTokenRef.current) return;
                logger.error("Failed to load more write-off entries", err);
                setError(entriesError(err));
            } finally {
                if (token === requestTokenRef.current) {
                    loadingMoreRef.current = false;
                    setLoadingMore(false);
                }
            }
        })();
    }, [reportRef, branchId, query, loading]);

    const reload = useCallback((): void => {
        const count = loadedRef.current?.entries.length ?? 0;
        reloadSizeRef.current = Math.min(
            MAX_RELOAD_ROWS,
            Math.max(WRITE_OFF_PAGE_SIZE, Math.ceil(count / WRITE_OFF_PAGE_SIZE) * WRITE_OFF_PAGE_SIZE));
        setReloadKey(k => k + 1);
    }, []);
    const clearError = useCallback((): void => setError(null), []);

    return {
        report: loaded?.report ?? null,
        entries: loaded?.entries ?? NO_ENTRIES,
        entryCosts: loaded?.entryCosts ?? NO_COSTS,
        loading,
        loadingMore,
        hasMore: loaded?.report.hasMore ?? false,
        error,
        clearError,
        loadMore,
        reload,
    };
}
