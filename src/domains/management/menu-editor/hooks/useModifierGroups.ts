import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchModifierGroups, reorderModifierGroups } from "../../../../shared/api/modifierGroups";
import { describeError } from "../../_shared/utils/requestText";
import type { ModifierGroupSummaryTO } from "../modifierGroupTypes";
import { hasErrorCode } from "../types";
import type { LoadStatus } from "../types";

export interface UseModifierGroupsResult {
    /** priority, then id */
    groups: ModifierGroupSummaryTO[];
    status: LoadStatus;
    error: string | null;
    includeArchived: boolean;
    /** Reads the list again with archived rows shown or not; the rows on screen stay meanwhile. */
    setIncludeArchived: (on: boolean) => void;
    /** Idle: reads once. Any other state: nothing. Safe to call from an effect that runs twice. */
    ensureLoaded: () => void;
    reload: () => Promise<void>;
    /** `ids` is every live group in the wanted order; the list becomes the server's answer. Rejects with the refusal; STALE_LIST also reads the list again. */
    reorder: (ids: number[]) => Promise<void>;
    /** Upserts the summary a sheet write answered with; an archived row leaves a list that hides archived rows. */
    patch: (saved: ModifierGroupSummaryTO) => void;
}

function byPriority(rows: readonly ModifierGroupSummaryTO[]): ModifierGroupSummaryTO[] {
    return [...rows].sort((first, second) => first.priority - second.priority || first.id - second.id);
}

/**
 * The modifier groups of Menu → Modifiers. Nothing is requested until the panel asks (`ensureLoaded`). A write
 * patches the list from the server's answer, so an edit never needs a second read.
 */
export function useModifierGroups(): UseModifierGroupsResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [groups, setGroups] = useState<ModifierGroupSummaryTO[]>([]);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
    const [includeArchived, setIncludeArchivedState] = useState(false);
    // What the stable actions read: a write must know whether the list on screen shows archived rows.
    const includeArchivedRef = useRef(false);
    const mounted = useRef(true);
    const loadSequence = useRef(0);
    // A ref, not the status: an effect that runs twice (StrictMode) sees the same value both times.
    const requested = useRef(false);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const load = useCallback(async (withArchived: boolean): Promise<void> => {
        requested.current = true;
        // A slower answer to an earlier read (the switch flipped twice) must not overwrite the one awaited now.
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setError(null);
        try {
            const rows = await fetchModifierGroups(withArchived);
            if (!mounted.current || sequence !== loadSequence.current) return;
            setGroups(byPriority(rows));
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current || sequence !== loadSequence.current) return;
            // The rows already read stay: a failed refresh is no reason to empty the screen.
            setError(describeError(failure, requestFailed.current));
            setStatus("error");
        }
    }, []);

    const reload = useCallback((): Promise<void> => load(includeArchivedRef.current), [load]);

    const ensureLoaded = useCallback((): void => {
        if (requested.current) return;
        void load(includeArchivedRef.current);
    }, [load]);

    const setIncludeArchived = useCallback(
        (on: boolean): void => {
            if (on === includeArchivedRef.current) return;
            includeArchivedRef.current = on;
            setIncludeArchivedState(on);
            void load(on);
        },
        [load]
    );

    const reorder = useCallback(
        async (ids: number[]): Promise<void> => {
            try {
                const rows = await reorderModifierGroups(ids);
                if (mounted.current) setGroups(byPriority(rows));
            } catch (failure) {
                // Another screen changed the list since it was read: show what is really there.
                if (hasErrorCode(failure, "STALE_LIST")) void reload();
                throw failure;
            }
        },
        [reload]
    );

    const patch = useCallback((saved: ModifierGroupSummaryTO): void => {
        if (!mounted.current) return;
        setGroups(prev => {
            if (saved.archived && !includeArchivedRef.current) return prev.filter(row => row.id !== saved.id);
            const next = prev.some(row => row.id === saved.id) ? prev.map(row => (row.id === saved.id ? saved : row)) : [...prev, saved];
            return byPriority(next);
        });
    }, []);

    // Handed to a prop, so a fresh object per render would re-render every consumer on every render.
    return useMemo(
        () => ({ groups, status, error, includeArchived, setIncludeArchived, ensureLoaded, reload, reorder, patch }),
        [groups, status, error, includeArchived, setIncludeArchived, ensureLoaded, reload, reorder, patch]
    );
}
