import {useCallback, useEffect, useRef, useState} from "react";
import {dismissNotice, getNoticeDismissals, undismissNotice} from "../../../../shared/api/management";
import {logger} from "../../../../shared/utils/logger";

export type UseNoticeDismissals = {
    /** Notice key -> the count it was hidden at. Empty when the list could not be loaded. */
    dismissals: ReadonlyMap<string, number>;
    /** The list has answered, or failed. Until then no notice is shown, so none flashes up and vanishes. */
    settled: boolean;
    /** The last hide this session, for Undo; null when there is nothing to undo. */
    lastHidden: string | null;
    error: string | null;
    clearError: () => void;
    hide: (key: string, count: number) => void;
    unhide: (key: string) => void;
    undo: () => void;
};

/** A notice is hidden while a dismissal exists and its number has not gone up since. */
export function isNoticeHidden(dismissals: ReadonlyMap<string, number>, key: string, count: number): boolean {
    const dismissedAt = dismissals.get(key);
    return dismissedAt !== undefined && count <= dismissedAt;
}

/**
 * The notices hidden for all owners. Loads once, the first time it is enabled. A failed load leaves
 * the list empty, so every notice shows: a notice is never hidden because of an error.
 */
export function useNoticeDismissals(enabled: boolean): UseNoticeDismissals {
    const [dismissals, setDismissals] = useState<ReadonlyMap<string, number>>(() => new Map());
    const [settled, setSettled] = useState<boolean>(false);
    const [undoStack, setUndoStack] = useState<string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const startedRef = useRef<boolean>(false);
    // Kept in a ref too, so a failed write restores the value it replaced, not a stale render's.
    const dismissalsRef = useRef<ReadonlyMap<string, number>>(dismissals);

    const apply = useCallback((update: (prev: ReadonlyMap<string, number>) => ReadonlyMap<string, number>): void => {
        dismissalsRef.current = update(dismissalsRef.current);
        setDismissals(dismissalsRef.current);
    }, []);

    useEffect(() => {
        if (!enabled || startedRef.current) return;
        startedRef.current = true;
        // Wrapped so a call that throws before returning a promise lands in the same catch.
        Promise.resolve()
            .then(() => getNoticeDismissals())
            .then(list => apply(() => new Map(list.map(d => [d.key, d.count]))))
            .catch((e: unknown) => logger.error("Failed to load the hidden notices", e))
            .finally(() => setSettled(true));
    }, [enabled, apply]);

    const unhideKey = useCallback((key: string): void => {
        const before = dismissalsRef.current.get(key);
        if (before === undefined) return;
        apply(prev => {
            const next = new Map(prev);
            next.delete(key);
            return next;
        });
        setUndoStack(stack => stack.filter(k => k !== key));
        Promise.resolve().then(() => undismissNotice(key)).catch((e: unknown) => {
            logger.error("Failed to show a hidden notice again", e);
            apply(prev => new Map(prev).set(key, before));
            setError("The note could not be shown again. Try again.");
        });
    }, [apply]);

    const hide = useCallback((key: string, count: number): void => {
        const before = dismissalsRef.current.get(key);
        apply(prev => new Map(prev).set(key, count));
        setUndoStack(stack => [...stack.filter(k => k !== key), key]);
        Promise.resolve().then(() => dismissNotice(key, count)).catch((e: unknown) => {
            logger.error("Failed to hide a notice", e);
            apply(prev => {
                const next = new Map(prev);
                if (before === undefined) next.delete(key);
                else next.set(key, before);
                return next;
            });
            setUndoStack(stack => stack.filter(k => k !== key));
            setError("The note could not be hidden. Try again.");
        });
    }, [apply]);

    const lastHidden = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;
    const undo = useCallback((): void => {
        if (lastHidden !== null) unhideKey(lastHidden);
    }, [lastHidden, unhideKey]);

    const clearError = useCallback((): void => setError(null), []);

    return {dismissals, settled, lastHidden, error, clearError, hide, unhide: unhideKey, undo};
}
