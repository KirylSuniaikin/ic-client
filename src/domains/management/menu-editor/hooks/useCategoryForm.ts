import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { describeError } from "../../_shared/utils/requestText";
import { useMenuNotice } from "../context/MenuNoticeContext";
import { hasErrorCode } from "../types";
import type { CategoryTO } from "../types";
import {
    categoryErrors,
    draftFromCategory,
    emptyCategoryDraft,
    hasCategoryErrors,
    isCategoryDirty,
    toCreateRequest,
    toRenameRequest,
} from "../utils/categoryDraft";
import type { CategoryDraft, CategoryDraftErrors } from "../utils/categoryDraft";
import type { UseMenuCategoriesResult } from "./useMenuCategories";

type CategoryActions = Pick<UseMenuCategoriesResult, "create" | "rename" | "remove">;

export interface UseCategoryFormResult {
    draft: CategoryDraft;
    setField: <K extends keyof CategoryDraft>(key: K, value: CategoryDraft[K]) => void;
    errors: CategoryDraftErrors;
    /** Save was pressed: from then on a missing name shows too (a name that is too long shows from the first keystroke). */
    attempted: boolean;
    /** The draft differs from what the sheet opened with. */
    dirty: boolean;
    submitting: boolean;
    /** The server's refusal of the save, other than a taken name. */
    submitError: string | null;
    /** NAME_TAKEN, for the name field. */
    nameServerError: string | null;
    submit: () => Promise<void>;
    confirmingDelete: boolean;
    askDelete: () => void;
    cancelDelete: () => void;
    confirmDelete: () => Promise<void>;
    /** The server's refusal of the delete (IN_USE, BUILT_IN …), kept verbatim on the confirm sheet. */
    deleteError: string | null;
}

interface CategoryFormOptions {
    /** The custom category being renamed, as the list holds it; null for a new one. */
    category: CategoryTO | null;
    categories: CategoryActions;
    /** Called once the category is saved or deleted and the sheet can close. */
    onDone: () => void;
}

/**
 * The category sheet's state and operations, shaped like the drizzle sheet's. Validation runs on Save: a click
 * with errors sends nothing. A create, a rename and a delete notify and close the sheet.
 */
export function useCategoryForm({ category, categories, onDone }: CategoryFormOptions): UseCategoryFormResult {
    const { t } = useTranslation("menuAdmin");
    const requestFailed = t("common.requestFailed");
    const { create, rename, remove } = categories;
    const notify = useMenuNotice();
    // The draft the sheet opened with; the sheet remounts its body on every opening.
    const [baseline] = useState<CategoryDraft>(() => (category === null ? emptyCategoryDraft() : draftFromCategory(category)));
    const [draft, setDraft] = useState<CategoryDraft>(baseline);
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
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

    const errors = useMemo(() => categoryErrors(draft), [draft]);
    const dirty = isCategoryDirty(draft, baseline);

    const setField = useCallback(<K extends keyof CategoryDraft>(key: K, value: CategoryDraft[K]): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
        // A new name has not been refused yet.
        if (key === "name") setNameServerError(null);
    }, []);

    const submit = async (): Promise<void> => {
        if (submitting) return;
        setAttempted(true);
        if (hasCategoryErrors(errors)) return;
        setSubmitting(true);
        setSubmitError(null);
        setNameServerError(null);
        let saved: CategoryTO;
        try {
            saved = category === null ? await create(toCreateRequest(draft)) : await rename(category.id, toRenameRequest(draft));
        } catch (failure) {
            if (!mounted.current) return;
            if (hasErrorCode(failure, "NAME_TAKEN")) setNameServerError(describeError(failure, requestFailed));
            else setSubmitError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        notify({ kind: category === null ? "created" : "saved", name: saved.category, warnings: [] });
        onDone();
    };

    const confirmDelete = async (): Promise<void> => {
        if (category === null || submitting) return;
        setSubmitting(true);
        setDeleteError(null);
        try {
            await remove(category.id);
        } catch (failure) {
            if (!mounted.current) return;
            setDeleteError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the sheet is closing, and a second click would repeat the write. The confirm
        // closes with it rather than outliving the sheet's fade-out.
        setConfirmingDelete(false);
        notify({ kind: "deleted", name: category.category, warnings: [] });
        onDone();
    };

    return {
        draft,
        setField,
        errors,
        attempted,
        dirty,
        submitting,
        submitError,
        nameServerError,
        submit,
        confirmingDelete,
        askDelete: () => {
            setDeleteError(null);
            setConfirmingDelete(true);
        },
        cancelDelete: () => {
            setConfirmingDelete(false);
            setDeleteError(null);
        },
        confirmDelete,
        deleteError,
    };
}
