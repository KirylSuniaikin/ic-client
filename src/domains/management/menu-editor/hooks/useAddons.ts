import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    archiveExtra as requestArchiveExtra,
    archiveTopping as requestArchiveTopping,
    createExtra,
    createTopping,
    fetchExtras,
    fetchToppings,
    reorderExtras as requestReorderExtras,
    reorderToppings as requestReorderToppings,
    restoreExtra as requestRestoreExtra,
    restoreTopping as requestRestoreTopping,
    updateExtra,
    updateTopping,
    uploadMenuPhoto,
} from "../../../../shared/api/menuAdmin";
import { describeError } from "../../_shared/utils/requestText";
import { hasErrorCode } from "../types";
import type {
    ExtraGroupRequest,
    ExtraGroupTO,
    LoadStatus,
    MenuPhotoTO,
    ToppingRequest,
    ToppingTO,
} from "../types";

export interface UseAddonsResult {
    /** Position order. */
    extras: ExtraGroupTO[];
    /** The drizzles, position order. */
    toppings: ToppingTO[];
    status: LoadStatus;
    error: string | null;
    includeArchived: boolean;
    /** Reads both lists again with archived rows shown or not; the rows on screen stay meanwhile. */
    setIncludeArchived: (on: boolean) => void;
    /** Idle: reads both lists once. Any other state: nothing. Safe to call from an effect that runs twice. */
    ensureLoaded: () => void;
    reload: () => Promise<void>;
    // Everything below rejects with the MenuAdminApiError of a refusal, for the caller to show.
    /** `groupIds` is every live extra, in the wanted order; the list becomes the server's answer. A STALE_LIST refusal also reads the lists again. */
    reorderExtras: (groupIds: number[]) => Promise<void>;
    reorderToppings: (ids: number[]) => Promise<void>;
    /** A null id creates; otherwise it replaces that extra. */
    saveExtra: (groupId: number | null, request: ExtraGroupRequest) => Promise<ExtraGroupTO>;
    archiveExtra: (groupId: number) => Promise<ExtraGroupTO>;
    restoreExtra: (groupId: number) => Promise<ExtraGroupTO>;
    saveTopping: (id: number | null, request: ToppingRequest) => Promise<ToppingTO>;
    archiveTopping: (id: number) => Promise<ToppingTO>;
    restoreTopping: (id: number) => Promise<ToppingTO>;
    uploadPhoto: (file: File, keepBackground: boolean) => Promise<MenuPhotoTO>;
}

interface Positioned {
    position: number;
    archived: boolean;
}

// A stable sort, so rows the server gave equal positions keep the order it gave them.
function byPosition<T extends Positioned>(rows: readonly T[]): T[] {
    return [...rows].sort((first, second) => first.position - second.position);
}

/**
 * The list after a write: the server's answer replaces the row it stands for, or joins the list when it is new.
 * An archived answer leaves a list that hides archived rows.
 */
function withRow<T extends Positioned>(rows: readonly T[], saved: T, isSameRow: (row: T) => boolean, keepArchived: boolean): T[] {
    if (saved.archived && !keepArchived) return rows.filter(row => !isSameRow(row));
    const next = rows.some(isSameRow) ? rows.map(row => (isSameRow(row) ? saved : row)) : [...rows, saved];
    return byPosition(next);
}

/**
 * The owner's extras and drizzles, read together and shown in one section. Nothing is requested until the
 * section asks (`ensureLoaded`), so a closed card costs nothing. A write patches the lists from the answer (the
 * server returns what it stored), so an edit never needs a second read; the lists are the server's, never the
 * form's.
 */
export function useAddons(): UseAddonsResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [extras, setExtras] = useState<ExtraGroupTO[]>([]);
    const [toppings, setToppings] = useState<ToppingTO[]>([]);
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
            const [extraRows, toppingRows] = await Promise.all([fetchExtras(withArchived), fetchToppings(withArchived)]);
            if (!mounted.current || sequence !== loadSequence.current) return;
            setExtras(byPosition(extraRows));
            setToppings(byPosition(toppingRows));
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

    const reorderExtras = useCallback(
        async (groupIds: number[]): Promise<void> => {
            try {
                const rows = await requestReorderExtras(groupIds);
                if (mounted.current) setExtras(byPosition(rows));
            } catch (failure) {
                // Another screen changed the list since it was read: show what is really there.
                if (hasErrorCode(failure, "STALE_LIST")) void reload();
                throw failure;
            }
        },
        [reload]
    );

    const reorderToppings = useCallback(
        async (ids: number[]): Promise<void> => {
            try {
                const rows = await requestReorderToppings(ids);
                if (mounted.current) setToppings(byPosition(rows));
            } catch (failure) {
                if (hasErrorCode(failure, "STALE_LIST")) void reload();
                throw failure;
            }
        },
        [reload]
    );

    const patchExtra = useCallback((saved: ExtraGroupTO): void => {
        if (!mounted.current) return;
        setExtras(prev => withRow(prev, saved, row => row.groupId === saved.groupId, includeArchivedRef.current));
    }, []);

    const patchTopping = useCallback((saved: ToppingTO): void => {
        if (!mounted.current) return;
        setToppings(prev => withRow(prev, saved, row => row.id === saved.id, includeArchivedRef.current));
    }, []);

    const saveExtra = useCallback(
        async (groupId: number | null, request: ExtraGroupRequest): Promise<ExtraGroupTO> => {
            const saved = groupId === null ? await createExtra(request) : await updateExtra(groupId, request);
            patchExtra(saved);
            return saved;
        },
        [patchExtra]
    );

    const archiveExtra = useCallback(
        async (groupId: number): Promise<ExtraGroupTO> => {
            const saved = await requestArchiveExtra(groupId);
            patchExtra(saved);
            return saved;
        },
        [patchExtra]
    );

    const restoreExtra = useCallback(
        async (groupId: number): Promise<ExtraGroupTO> => {
            const saved = await requestRestoreExtra(groupId);
            patchExtra(saved);
            return saved;
        },
        [patchExtra]
    );

    const saveTopping = useCallback(
        async (id: number | null, request: ToppingRequest): Promise<ToppingTO> => {
            const saved = id === null ? await createTopping(request) : await updateTopping(id, request);
            patchTopping(saved);
            return saved;
        },
        [patchTopping]
    );

    const archiveTopping = useCallback(
        async (id: number): Promise<ToppingTO> => {
            const saved = await requestArchiveTopping(id);
            patchTopping(saved);
            return saved;
        },
        [patchTopping]
    );

    const restoreTopping = useCallback(
        async (id: number): Promise<ToppingTO> => {
            const saved = await requestRestoreTopping(id);
            patchTopping(saved);
            return saved;
        },
        [patchTopping]
    );

    const uploadPhoto = useCallback((file: File, keepBackground: boolean): Promise<MenuPhotoTO> => uploadMenuPhoto(file, keepBackground), []);

    // Handed to a prop, so a fresh object per render would re-render every consumer on every render.
    return useMemo(
        () => ({
            extras,
            toppings,
            status,
            error,
            includeArchived,
            setIncludeArchived,
            ensureLoaded,
            reload,
            reorderExtras,
            reorderToppings,
            saveExtra,
            archiveExtra,
            restoreExtra,
            saveTopping,
            archiveTopping,
            restoreTopping,
            uploadPhoto,
        }),
        [
            extras,
            toppings,
            status,
            error,
            includeArchived,
            setIncludeArchived,
            ensureLoaded,
            reload,
            reorderExtras,
            reorderToppings,
            saveExtra,
            archiveExtra,
            restoreExtra,
            saveTopping,
            archiveTopping,
            restoreTopping,
            uploadPhoto,
        ]
    );
}
