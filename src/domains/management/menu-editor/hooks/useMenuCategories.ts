import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    createMenuCategory,
    deleteMenuCategory,
    fetchMenuCategories,
    renameMenuCategory,
    reorderMenuCategories,
} from "../../../../shared/api/menuAdmin";
import { describeError } from "../../_shared/utils/requestText";
import { MenuAdminApiError, hasErrorCode } from "../types";
import type { CategoryCreateRequest, CategoryRenameRequest, CategoryTO, LoadStatus } from "../types";

export interface UseMenuCategoriesResult {
    /** Always sorted by position, then id. */
    categories: CategoryTO[];
    status: LoadStatus;
    error: string | null;
    /** Idle: reads the list once. Any other state: nothing. Safe to call from an effect that runs twice. */
    ensureLoaded: () => void;
    /** Reads the list again; the rows on screen stay meanwhile. */
    reload: () => Promise<void>;
    // Everything below rejects with the MenuAdminApiError of a refusal, for the caller to show, and leaves the
    // list as it was. A STALE_LIST or a 404 also reads the list again.
    create: (request: CategoryCreateRequest) => Promise<CategoryTO>;
    rename: (id: number, request: CategoryRenameRequest) => Promise<CategoryTO>;
    /** `ids` is every live category, in the wanted order; the list becomes the server's answer. */
    reorder: (ids: number[]) => Promise<void>;
    remove: (id: number) => Promise<void>;
}

function byPosition(rows: readonly CategoryTO[]): CategoryTO[] {
    return [...rows].sort((first, second) => first.position - second.position || first.id - second.id);
}

function withCategory(rows: readonly CategoryTO[], saved: CategoryTO): CategoryTO[] {
    const next = rows.some(row => row.id === saved.id) ? rows.map(row => (row.id === saved.id ? saved : row)) : [...rows, saved];
    return byPosition(next);
}

/** The list on screen no longer matches the server's: another screen reordered it, or deleted the category. */
function isOutOfDate(failure: unknown): boolean {
    return hasErrorCode(failure, "STALE_LIST") || (failure instanceof MenuAdminApiError && failure.status === 404);
}

/**
 * The owner's menu categories, built-in and custom, in the owner's order. Nothing is requested until a section
 * asks (`ensureLoaded`), so a closed card costs nothing. A write patches the list from the answer, so an edit
 * never needs a second read; the list is the server's, never the form's.
 */
export function useMenuCategories(): UseMenuCategoriesResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [categories, setCategories] = useState<CategoryTO[]>([]);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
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

    const reload = useCallback(async (): Promise<void> => {
        requested.current = true;
        // A slower answer to an earlier read must not overwrite the one awaited now.
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setError(null);
        try {
            const rows = await fetchMenuCategories();
            if (!mounted.current || sequence !== loadSequence.current) return;
            setCategories(byPosition(rows));
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current || sequence !== loadSequence.current) return;
            // The rows already read stay: a failed refresh is no reason to empty the screen.
            setError(describeError(failure, requestFailed.current));
            setStatus("error");
        }
    }, []);

    const ensureLoaded = useCallback((): void => {
        if (requested.current) return;
        void reload();
    }, [reload]);

    /** Runs a write; on a refusal that says the list is out of date, reads it again, then rethrows. */
    const write = useCallback(
        async <T,>(request: () => Promise<T>): Promise<T> => {
            try {
                return await request();
            } catch (failure) {
                if (isOutOfDate(failure)) void reload();
                throw failure;
            }
        },
        [reload]
    );

    const create = useCallback(
        async (request: CategoryCreateRequest): Promise<CategoryTO> => {
            const saved = await write(() => createMenuCategory(request));
            if (mounted.current) setCategories(prev => withCategory(prev, saved));
            return saved;
        },
        [write]
    );

    const rename = useCallback(
        async (id: number, request: CategoryRenameRequest): Promise<CategoryTO> => {
            const saved = await write(() => renameMenuCategory(id, request));
            if (mounted.current) setCategories(prev => withCategory(prev, saved));
            return saved;
        },
        [write]
    );

    const reorder = useCallback(
        async (ids: number[]): Promise<void> => {
            const rows = await write(() => reorderMenuCategories(ids));
            if (mounted.current) setCategories(byPosition(rows));
        },
        [write]
    );

    const remove = useCallback(
        async (id: number): Promise<void> => {
            await write(() => deleteMenuCategory(id));
            if (mounted.current) setCategories(prev => prev.filter(row => row.id !== id));
        },
        [write]
    );

    // Handed to a prop, so a fresh object per render would re-render every consumer on every render.
    return useMemo(
        () => ({ categories, status, error, ensureLoaded, reload, create, rename, reorder, remove }),
        [categories, status, error, ensureLoaded, reload, create, rename, reorder, remove]
    );
}
