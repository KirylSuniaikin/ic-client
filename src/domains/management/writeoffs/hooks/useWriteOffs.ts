// Assumed: a page that comes back empty also ends paging. Offset paging (Phase 1 contract) can leave
// entries.length one short of totalElements after an OWNER delete, which would otherwise keep the
// end-of-list spinner up for good.
import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import {
    createWriteOff,
    deleteWriteOff,
    fetchWriteOffPicker,
    fetchWriteOffs,
} from "../../../../shared/api/management";
import type { CreateWriteOffRequest, WriteOffPageTO, WriteOffPickerTO, WriteOffTO } from "../types";

export const WRITE_OFF_PAGE_SIZE = 50;

const EMPTY_PAGE: WriteOffPageTO = { items: [], page: 0, size: WRITE_OFF_PAGE_SIZE, totalElements: 0 };

export interface UseWriteOffsResult {
    picker: WriteOffPickerTO | null;
    entries: WriteOffTO[];
    loading: boolean;            // first page and/or picker in flight
    loadingMore: boolean;
    hasMore: boolean;
    error: string | null;        // screen-level, already prefixed per FR10/FR11
    clearError: () => void;
    loadMore: () => void;
    create: (request: CreateWriteOffRequest) => Promise<WriteOffTO>;   // rejects on failure
    remove: (id: number) => Promise<void>;                             // rejects on failure
}

function messageOf(reason: unknown): string {
    return reason instanceof Error ? reason.message : String(reason);
}

function pickerError(reason: unknown): string {
    return `Could not load the item list: ${messageOf(reason)}`;
}

function listError(reason: unknown): string {
    return `Could not load spoilage entries: ${messageOf(reason)}`;
}

function appendUnique(existing: WriteOffTO[], incoming: WriteOffTO[]): WriteOffTO[] {
    const seen = new Set(existing.map(e => e.id));
    const fresh = incoming.filter(e => !seen.has(e.id));
    return fresh.length === 0 ? existing : [...existing, ...fresh];
}

// `open` is a parameter (as in useCashRegisterHistory) so closing the screen discards everything
// and the next opening starts from page 0 again. `loadEntries` false skips the paged list: the
// manager view reads its entries from useWriteOffStaffView and needs only the picker, create and
// remove from here.
export function useWriteOffs(open: boolean, loadEntries: boolean = true): UseWriteOffsResult {
    const [picker, setPicker] = useState<WriteOffPickerTO | null>(null);
    const [entries, setEntries] = useState<WriteOffTO[]>([]);
    const [totalElements, setTotalElements] = useState<number>(0);
    const [exhausted, setExhausted] = useState<boolean>(false);
    const [loading, setLoading] = useState<boolean>(false);
    const [loadingMore, setLoadingMore] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Identifies the current opening so a response that lands after close/reopen is discarded.
    const requestTokenRef = useRef<number>(0);
    const pageRef = useRef<number>(0);
    const loadingMoreRef = useRef<boolean>(false);

    const hasMore = !exhausted && entries.length < totalElements;

    useEffect(() => {
        const token = ++requestTokenRef.current;
        pageRef.current = 0;
        loadingMoreRef.current = false;
        setPicker(null);
        setEntries([]);
        setTotalElements(0);
        setExhausted(false);
        setError(null);
        setLoadingMore(false);

        if (!open) {
            setLoading(false);
            return;
        }

        setLoading(true);
        void (async (): Promise<void> => {
            const [pickerResult, pageResult] = await Promise.allSettled([
                fetchWriteOffPicker(),
                loadEntries ? fetchWriteOffs(0, WRITE_OFF_PAGE_SIZE) : Promise.resolve(EMPTY_PAGE),
            ]);
            if (token !== requestTokenRef.current) return;

            const errors: string[] = [];
            if (pickerResult.status === "fulfilled") {
                setPicker(pickerResult.value);
            } else {
                logger.error("Failed to load the write-off picker", pickerResult.reason);
                errors.push(pickerError(pickerResult.reason));
            }
            if (pageResult.status === "fulfilled") {
                setEntries(pageResult.value.items);
                setTotalElements(pageResult.value.totalElements);
            } else {
                logger.error("Failed to load write-offs", pageResult.reason);
                errors.push(listError(pageResult.reason));
            }
            setError(errors.length === 0 ? null : errors.join(" · "));
            setLoading(false);
        })();
    }, [open, loadEntries]);

    const loadMore = useCallback((): void => {
        if (loadingMoreRef.current || !hasMore) return;

        const token = requestTokenRef.current;
        const nextPage = pageRef.current + 1;
        loadingMoreRef.current = true;
        setLoadingMore(true);

        void (async (): Promise<void> => {
            try {
                const response = await fetchWriteOffs(nextPage, WRITE_OFF_PAGE_SIZE);
                if (token !== requestTokenRef.current) return;
                setEntries(prev => appendUnique(prev, response.items));
                setTotalElements(response.totalElements);
                if (response.items.length === 0) setExhausted(true);
                pageRef.current = nextPage;
            } catch (err) {
                if (token !== requestTokenRef.current) return;
                logger.error("Failed to load more write-offs", err);
                setError(listError(err));
            } finally {
                // Released unconditionally, as in useCashRegisterHistory: the token check already
                // blocks stale data, and a close mid-fetch must not wedge loadMore for good.
                loadingMoreRef.current = false;
                setLoadingMore(false);
            }
        })();
    }, [hasMore]);

    const create = useCallback(async (request: CreateWriteOffRequest): Promise<WriteOffTO> => {
        const token = requestTokenRef.current;
        const created = await createWriteOff(request);
        if (token === requestTokenRef.current) {
            setEntries(prev => [created, ...prev.filter(e => e.id !== created.id)]);
            setTotalElements(prev => prev + 1);
        }
        return created;
    }, []);

    const remove = useCallback(async (id: number): Promise<void> => {
        const token = requestTokenRef.current;
        await deleteWriteOff(id);
        if (token === requestTokenRef.current) {
            setEntries(prev => prev.filter(e => e.id !== id));
            setTotalElements(prev => Math.max(0, prev - 1));
        }
    }, []);

    const clearError = useCallback((): void => setError(null), []);

    return { picker, entries, loading, loadingMore, hasMore, error, clearError, loadMore, create, remove };
}
