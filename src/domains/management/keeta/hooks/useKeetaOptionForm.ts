import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { describeError } from "../../_shared/utils/requestText";
import { useMenuNotice } from "../../menu-editor/context/MenuNoticeContext";
import type { KeetaGroupSummaryTO, KeetaOptionTO } from "../types";
import {
    draftFromOption,
    emptyOptionDraft,
    hasOptionErrors,
    isOptionNameRequired,
    isOptionPriceLocked,
    optionBasicsChanged,
    optionDraftErrors,
    toOptionCreateRequest,
    toOptionUpdateRequest,
} from "../utils/optionDraft";
import type { OptionDraft, OptionDraftErrors } from "../utils/optionDraft";
import type { UseKeetaGroupsResult } from "./useKeetaGroups";

type OptionActions = Pick<UseKeetaGroupsResult, "createOption" | "updateOption" | "deleteOption">;

export interface UseKeetaOptionFormResult {
    draft: OptionDraft;
    setField: <K extends keyof OptionDraft>(key: K, value: OptionDraft[K]) => void;
    errors: OptionDraftErrors;
    /** Save was pressed: from then on a missing name shows too. */
    attempted: boolean;
    /** The follower owns this option's price (K5): it is shown, never edited, and sent back as stored. */
    priceLocked: boolean;
    /** An option made from nothing has no wording to inherit, so it must be named. */
    nameRequired: boolean;
    submitting: boolean;
    error: string | null;
    submit: () => Promise<void>;
    confirmingDelete: boolean;
    askDelete: () => void;
    cancelDelete: () => void;
    confirmDelete: () => Promise<void>;
    /** The server's refusal of the delete (a group that would fall below its minimum …), kept verbatim on the confirm. */
    deleteError: string | null;
}

interface OptionFormOptions {
    /** The group the option is in. */
    group: KeetaGroupSummaryTO;
    /** The option to edit; null for a new one. */
    option: KeetaOptionTO | null;
    actions: OptionActions;
    /** Called when something was written, so the group on screen can read itself again. */
    onChanged: () => void;
    /** Called once the option is saved or deleted and the sheet can close. */
    onDone: () => void;
}

function nameOf(option: KeetaOptionTO): string {
    return option.displayName ?? option.code;
}

/**
 * The option sheet's state and operations. A new option is made from nothing (S1). An edit writes only when the
 * names or the price changed; otherwise Save just closes. Validation runs on Save: a click with errors sends nothing.
 */
export function useKeetaOptionForm({ group, option, actions, onChanged, onDone }: OptionFormOptions): UseKeetaOptionFormResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const notify = useMenuNotice();
    const [draft, setDraft] = useState<OptionDraft>(() => (option === null ? emptyOptionDraft() : draftFromOption(option)));
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const setField = useCallback(<K extends keyof OptionDraft>(key: K, value: OptionDraft[K]): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
    }, []);

    const priceLocked = option !== null && isOptionPriceLocked(option, group);
    const nameRequired = isOptionNameRequired(option);
    const errors = useMemo((): OptionDraftErrors => {
        const found = optionDraftErrors(draft, nameRequired);
        // A locked price is not typed here, so it has nothing to be wrong with.
        return priceLocked ? { ...found, price: null } : found;
    }, [draft, nameRequired, priceLocked]);

    const submit = async (): Promise<void> => {
        if (submitting) return;
        setAttempted(true);
        if (hasOptionErrors(errors)) return;
        if (option !== null && !optionBasicsChanged(draft, option, priceLocked)) {
            onDone();
            return;
        }
        setSubmitting(true);
        setError(null);
        let saved: KeetaOptionTO;
        try {
            saved = option === null
                ? await actions.createOption(group.id, toOptionCreateRequest(draft))
                : await actions.updateOption(option.id, toOptionUpdateRequest(draft, option, priceLocked));
        } catch (failure) {
            if (!mounted.current) return;
            setError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        if (!mounted.current) return;
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        onChanged();
        notify({ kind: option === null ? "created" : "saved", name: nameOf(saved), warnings: [] });
        onDone();
    };

    const confirmDelete = async (): Promise<void> => {
        if (option === null || submitting) return;
        setSubmitting(true);
        setDeleteError(null);
        try {
            await actions.deleteOption(option.id);
        } catch (failure) {
            if (!mounted.current) return;
            setDeleteError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        if (!mounted.current) return;
        // `submitting` stays on: the sheet is closing. The confirm closes with it rather than outliving its fade-out.
        setConfirmingDelete(false);
        onChanged();
        notify({ kind: "deleted", name: nameOf(option), warnings: [] });
        onDone();
    };

    return {
        draft,
        setField,
        errors,
        attempted,
        priceLocked,
        nameRequired,
        submitting,
        error,
        submit,
        confirmingDelete,
        askDelete: () => {
            if (option === null) return;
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
