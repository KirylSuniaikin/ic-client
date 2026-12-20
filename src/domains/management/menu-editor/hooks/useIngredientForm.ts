import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { describeError } from "../../_shared/utils/requestText";
import { useIngredientStore } from "../context/IngredientStoreContext";
import { useMenuNotice } from "../context/MenuNoticeContext";
import { hasErrorCode } from "../types";
import type { IngredientTO } from "../types";
import {
    draftFromIngredient,
    emptyIngredientDraft,
    ingredientErrors,
    isIngredientRenamed,
    toIngredientRequest,
    withDefaultShown,
} from "../utils/ingredientDraft";
import type { IngredientDraft, IngredientDraftErrors } from "../utils/ingredientDraft";

export interface UseIngredientFormResult {
    draft: IngredientDraft;
    setField: <K extends keyof IngredientDraft>(key: K, value: IngredientDraft[K]) => void;
    /** Shown off also turns Customer may remove off. */
    setDefaultShown: (shown: boolean) => void;
    errors: IngredientDraftErrors;
    /** Save was pressed: from then on a missing name shows too (a malformed figure shows from the first keystroke). */
    attempted: boolean;
    /** The stored name has been changed, which the kitchen tickets and past orders will show. */
    renamed: boolean;
    submitting: boolean;
    /** The server's refusal of the save, other than a taken name. */
    error: string | null;
    /** NAME_TAKEN, for the name field. */
    nameServerError: string | null;
    submit: () => Promise<void>;
    confirmingDelete: boolean;
    askDelete: () => void;
    cancelDelete: () => void;
    confirmDelete: () => Promise<void>;
    /** The server's refusal of the delete (IN_USE), kept on the confirm sheet. */
    deleteError: string | null;
}

interface IngredientFormOptions {
    /** The ingredient being edited; null for a new one. */
    ingredient: IngredientTO | null;
    /** The name a new ingredient starts with (the recipe grid's "Create “x”…"). */
    prefillName?: string;
    /** Called with the stored ingredient after a save, before `onDone`. */
    onSaved?: (saved: IngredientTO) => void;
    /** Called once the ingredient is saved or deleted and the sheet can close. */
    onDone: () => void;
}

/**
 * The ingredient sheet's state and its two operations, both through the shared ingredient store so every
 * screen that lists ingredients sees the change. Validation runs on Save (D3): a click with errors sends
 * nothing.
 */
export function useIngredientForm({ ingredient, prefillName, onSaved, onDone }: IngredientFormOptions): UseIngredientFormResult {
    const { t } = useTranslation("menuAdmin");
    const requestFailed = t("common.requestFailed");
    const store = useIngredientStore();
    const notify = useMenuNotice();
    const [draft, setDraft] = useState<IngredientDraft>(() =>
        ingredient === null ? emptyIngredientDraft(prefillName) : draftFromIngredient(ingredient)
    );
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [nameServerError, setNameServerError] = useState<string | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const errors = useMemo(() => ingredientErrors(draft), [draft]);
    const renamed = isIngredientRenamed(draft, ingredient);

    const setField = useCallback(<K extends keyof IngredientDraft>(key: K, value: IngredientDraft[K]): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
        // A new name has not been refused yet.
        if (key === "name") setNameServerError(null);
    }, []);

    const setDefaultShown = useCallback((shown: boolean): void => {
        setDraft(prev => withDefaultShown(prev, shown));
    }, []);

    const submit = async (): Promise<void> => {
        if (submitting) return;
        setAttempted(true);
        if (errors.name !== null || errors.manualCost !== null) return;
        setSubmitting(true);
        setError(null);
        setNameServerError(null);
        let saved: IngredientTO;
        try {
            const request = toIngredientRequest(draft);
            saved = ingredient === null ? await store.create(request) : await store.update(ingredient.id, request);
        } catch (failure) {
            if (!mounted.current) return;
            if (hasErrorCode(failure, "NAME_TAKEN")) setNameServerError(describeError(failure, requestFailed));
            else setError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        notify({ kind: ingredient === null ? "created" : "saved", name: saved.name, warnings: saved.warnings.map(warning => warning.message) });
        onSaved?.(saved);
        onDone();
    };

    const confirmDelete = async (): Promise<void> => {
        if (ingredient === null || submitting) return;
        setSubmitting(true);
        setDeleteError(null);
        try {
            await store.remove(ingredient.id);
        } catch (failure) {
            if (!mounted.current) return;
            setDeleteError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        notify({ kind: "deleted", name: ingredient.name, warnings: [] });
        onDone();
    };

    return {
        draft,
        setField,
        setDefaultShown,
        errors,
        attempted,
        renamed,
        submitting,
        error,
        nameServerError,
        submit,
        confirmingDelete,
        askDelete: () => setConfirmingDelete(true),
        cancelDelete: () => {
            setConfirmingDelete(false);
            setDeleteError(null);
        },
        confirmDelete,
        deleteError,
    };
}
