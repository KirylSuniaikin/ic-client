import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchRecipeItems } from "../../../../shared/api/recipes";
import { describeError } from "../../_shared/utils/requestText";
import type { LoadStatus, RecipeItemSummaryTO, RecipeItemTO } from "../types";

export interface UseRecipeItemsResult {
    /** The live items, in menu order. */
    items: RecipeItemSummaryTO[];
    status: LoadStatus;
    error: string | null;
    reload: () => Promise<void>;
    /** Puts a recipe the server has just stored into its row, so a save never needs a second read. */
    applySaved: (saved: RecipeItemTO) => void;
}

/** The items a manager can write recipes for, read when the section mounts. */
export function useRecipeItems(): UseRecipeItemsResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so `reload` stays the same function when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [items, setItems] = useState<RecipeItemSummaryTO[]>([]);
    const [status, setStatus] = useState<LoadStatus>("loading");
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);

    const reload = useCallback(async (): Promise<void> => {
        setStatus("loading");
        setError(null);
        try {
            const read = await fetchRecipeItems();
            if (!mounted.current) return;
            setItems(read);
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current) return;
            setError(describeError(failure, requestFailed.current));
            setStatus("error");
        }
    }, []);

    useEffect(() => {
        mounted.current = true;
        void reload();
        return () => {
            mounted.current = false;
        };
    }, [reload]);

    const applySaved = useCallback((saved: RecipeItemTO): void => {
        const lineCount = saved.sizes.reduce((total, size) => total + size.recipe.length, 0);
        setItems(prev => prev.map(row => (row.groupId === saved.groupId ? { ...row, lineCount } : row)));
    }, []);

    return { items, status, error, reload, applySaved };
}
