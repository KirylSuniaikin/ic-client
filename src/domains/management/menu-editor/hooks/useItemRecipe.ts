import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchRecipeItem, saveRecipeItem } from "../../../../shared/api/recipes";
import { describeError } from "../../_shared/utils/requestText";
import type { CostPreviewRequest, CostPreviewSizeRequest, IngredientTO, ItemSize, RecipeItemTO } from "../types";
import { sizeKey, sortBySize } from "../utils/menuRules";
import type { SizeKey } from "../utils/menuRules";
import {
    EMPTY_RECIPE,
    addRecipeRow,
    previewLinesFor,
    recipeErrors,
    recipeFromSizes,
    recipeLinesFor,
    removeRecipeRow,
    sameRecipe,
    setRecipeAmount,
    setRecipeRemovable,
    setRecipeShown,
} from "../utils/recipeDraft";
import type { RecipeDraft, RecipeRowError } from "../utils/recipeDraft";

export interface UseItemRecipeResult {
    /** The stored item; null until it is read. */
    item: RecipeItemTO | null;
    loadError: string | null;
    retryLoad: () => void;
    /** The item's sizes: S, M, L, then the single one. */
    sizes: { key: SizeKey; size: ItemSize }[];
    recipe: RecipeDraft;
    errors: ReadonlyMap<number, RecipeRowError>;
    /** Save was pressed: from then on a row's problem shows. */
    attempted: boolean;
    dirty: boolean;
    submitting: boolean;
    /** The server's refusal of the save; the draft is kept. */
    submitError: string | null;
    submit: () => Promise<void>;
    addIngredient: (ingredient: IngredientTO) => void;
    removeIngredient: (componentId: number) => void;
    commitAmount: (componentId: number, key: SizeKey, raw: string) => void;
    setShown: (componentId: number, shown: boolean) => void;
    setRemovable: (componentId: number, removable: boolean) => void;
    /** Null when there is nothing to cost. */
    costRequest: CostPreviewRequest | null;
}

/** One item's recipe being edited: only recipe lines can change, and only they are sent. */
export function useItemRecipe(groupId: number, onSaved: (saved: RecipeItemTO) => void): UseItemRecipeResult {
    const { t } = useTranslation("menuAdmin");
    // Through refs, so the actions below always see the latest callback and message.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const onSavedRef = useRef(onSaved);
    onSavedRef.current = onSaved;

    const [item, setItem] = useState<RecipeItemTO | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [recipe, setRecipe] = useState<RecipeDraft>(EMPTY_RECIPE);
    const [baseline, setBaseline] = useState<RecipeDraft>(EMPTY_RECIPE);
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        setLoadError(null);
        void (async (): Promise<void> => {
            try {
                const loaded = await fetchRecipeItem(groupId);
                if (cancelled) return;
                const draft = recipeFromSizes(loaded.sizes);
                setItem(loaded);
                setRecipe(draft);
                setBaseline(draft);
            } catch (failure) {
                if (!cancelled) setLoadError(describeError(failure, requestFailed.current));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [groupId, loadAttempt]);

    const retryLoad = useCallback((): void => {
        setLoadAttempt(attempt => attempt + 1);
    }, []);

    const stored = useMemo(() => sortBySize(item?.sizes ?? []), [item]);
    const sizes = useMemo(() => stored.map(row => ({ key: sizeKey(row.size), size: row.size })), [stored]);
    const errors = useMemo(() => recipeErrors(recipe, sizes.map(row => row.key)), [recipe, sizes]);
    const dirty = useMemo(() => !sameRecipe(recipe, baseline), [recipe, baseline]);

    const costRequest = useMemo((): CostPreviewRequest | null => {
        if (item === null || !item.hasRecipe) return null;
        const asked: CostPreviewSizeRequest[] = [];
        for (const row of stored) {
            const key = sizeKey(row.size);
            const lines = previewLinesFor(recipe, key);
            if (lines.length > 0) asked.push({ key, price: row.price, keetaPrice: row.keetaPrice, lines });
        }
        return asked.length === 0 ? null : { sizes: asked };
    }, [item, stored, recipe]);

    const addIngredient = useCallback((ingredient: IngredientTO): void => setRecipe(prev => addRecipeRow(prev, ingredient)), []);
    const removeIngredient = useCallback((componentId: number): void => setRecipe(prev => removeRecipeRow(prev, componentId)), []);
    const commitAmount = useCallback(
        (componentId: number, key: SizeKey, raw: string): void => setRecipe(prev => setRecipeAmount(prev, componentId, key, raw)),
        []
    );
    const setShown = useCallback(
        (componentId: number, shown: boolean): void => setRecipe(prev => setRecipeShown(prev, componentId, shown)),
        []
    );
    const setRemovable = useCallback(
        (componentId: number, removable: boolean): void => setRecipe(prev => setRecipeRemovable(prev, componentId, removable)),
        []
    );

    const submit = async (): Promise<void> => {
        if (submitting || item === null || !item.hasRecipe) return;
        setAttempted(true);
        if (errors.size > 0) return;
        setSubmitting(true);
        setSubmitError(null);
        let saved: RecipeItemTO;
        try {
            saved = await saveRecipeItem(groupId, {
                sizes: stored.map(row => ({ menuItemId: row.menuItemId, recipe: recipeLinesFor(recipe, sizeKey(row.size)) })),
            });
        } catch (failure) {
            if (!mounted.current) return;
            setSubmitError(describeError(failure, requestFailed.current));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the editor is closing, and a second Save would repeat the write.
        onSavedRef.current(saved);
    };

    return {
        item,
        loadError,
        retryLoad,
        sizes,
        recipe,
        errors,
        attempted,
        dirty,
        submitting,
        submitError,
        submit,
        addIngredient,
        removeIngredient,
        commitAmount,
        setShown,
        setRemovable,
        costRequest,
    };
}
