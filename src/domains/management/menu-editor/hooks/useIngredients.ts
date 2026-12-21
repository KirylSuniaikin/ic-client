import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    createIngredient,
    deleteIngredient,
    fetchIngredients,
    updateIngredient,
} from "../../../../shared/api/menuAdmin";
import { describeError } from "../../_shared/utils/requestText";
import type { IngredientRequest, IngredientTO, LoadStatus } from "../types";

export interface UseIngredientsResult {
    /** Sorted by name, case-insensitively. */
    ingredients: IngredientTO[];
    status: LoadStatus;
    error: string | null;
    /** Bumped after every successful write, so dependants (the cost preview, the items list) read again. */
    version: number;
    /** Idle: reads the list once. Any other state: nothing. Safe to call from an effect that runs twice. */
    ensureLoaded: () => void;
    /** Reads the list again; the rows already shown stay on screen meanwhile. */
    reload: () => Promise<void>;
    // The three writes reject with the MenuAdminApiError of a refusal, for the caller to show.
    create: (request: IngredientRequest) => Promise<IngredientTO>;
    update: (id: number, request: IngredientRequest) => Promise<IngredientTO>;
    remove: (id: number) => Promise<void>;
}

function compareByName(first: IngredientTO, second: IngredientTO): number {
    return first.name.localeCompare(second.name, "en", { sensitivity: "base" }) || first.id - second.id;
}

function sortedByName(rows: readonly IngredientTO[]): IngredientTO[] {
    return [...rows].sort(compareByName);
}

/**
 * The ingredient list the owner's menu editor shares between the Ingredients section, the recipe grid and the
 * cost panel. Nothing is requested until a consumer asks (`ensureLoaded`), so a closed section costs nothing.
 * A write patches the list from the answer (the server returns what it stored), so an edit never needs a
 * second read.
 */
export function useIngredients(): UseIngredientsResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [ingredients, setIngredients] = useState<IngredientTO[]>([]);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
    const [version, setVersion] = useState(0);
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
        // A slower answer to an earlier read must not overwrite the one the owner is waiting for.
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setError(null);
        try {
            const rows = await fetchIngredients();
            if (!mounted.current || sequence !== loadSequence.current) return;
            setIngredients(sortedByName(rows));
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

    const create = useCallback(async (request: IngredientRequest): Promise<IngredientTO> => {
        const created = await createIngredient(request);
        if (mounted.current) {
            setIngredients(prev => sortedByName([...prev, created]));
            setVersion(prev => prev + 1);
        }
        return created;
    }, []);

    const update = useCallback(async (id: number, request: IngredientRequest): Promise<IngredientTO> => {
        const updated = await updateIngredient(id, request);
        if (mounted.current) {
            setIngredients(prev => sortedByName(prev.map(row => (row.id === id ? updated : row))));
            setVersion(prev => prev + 1);
        }
        return updated;
    }, []);

    const remove = useCallback(async (id: number): Promise<void> => {
        await deleteIngredient(id);
        if (mounted.current) {
            setIngredients(prev => prev.filter(row => row.id !== id));
            setVersion(prev => prev + 1);
        }
    }, []);

    // The store is a context value: a fresh object per render would re-render every consumer on every render.
    return useMemo(
        () => ({ ingredients, status, error, version, ensureLoaded, reload, create, update, remove }),
        [ingredients, status, error, version, ensureLoaded, reload, create, update, remove]
    );
}
