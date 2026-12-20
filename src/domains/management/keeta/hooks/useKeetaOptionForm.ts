import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { sameIds } from "../../_shared/utils/listOrder";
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
    relationOf,
    sameRelation,
    toOptionCreateRequest,
    toOptionUpdateRequest,
    toRelatedProductRequest,
} from "../utils/optionDraft";
import type { OptionDraft, OptionDraftErrors } from "../utils/optionDraft";
import type { UseKeetaGroupsResult } from "./useKeetaGroups";

type OptionActions = Pick<
    UseKeetaGroupsResult,
    "createOption" | "updateOption" | "deleteOption" | "setRelatedProduct" | "replaceNestedGroups"
>;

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
    /** Keeta takes a related product or nested groups, never both: nested groups are chosen, so no product. */
    relatedBlocked: boolean;
    /** A related product is chosen, so no nested groups. */
    nestedBlocked: boolean;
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
 * The option sheet's state and operations. A new option is made from nothing (S1). A save is up to three writes:
 * the option itself (created, or its names and price), then its related product and its nested groups, each only
 * when it changed. Everything after the first write is reported as such: the option itself was saved, and a repeat
 * save only retries what is left. With nothing changed, Save just closes. Validation runs on Save: a click with
 * errors sends nothing.
 */
export function useKeetaOptionForm({ group, option, actions, onChanged, onDone }: OptionFormOptions): UseKeetaOptionFormResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const notify = useMenuNotice();
    const [draft, setDraft] = useState<OptionDraft>(() => (option === null ? emptyOptionDraft() : draftFromOption(option)));
    // The option the writes target: the one being edited, or the one a first, partly failed save created.
    const [saved, setSaved] = useState<KeetaOptionTO | null>(option);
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

    const relatedBlocked = draft.nestedGroupIds.length > 0;
    const nestedBlocked = draft.relatedProductId !== null;

    /** The option itself: created, updated, or left as it is. Resolves to the option the next steps target. */
    const saveBasics = async (): Promise<{ target: KeetaOptionTO; wrote: boolean }> => {
        if (saved === null) return { target: await actions.createOption(group.id, toOptionCreateRequest(draft)), wrote: true };
        if (!optionBasicsChanged(draft, saved, priceLocked)) return { target: saved, wrote: false };
        return { target: await actions.updateOption(saved.id, toOptionUpdateRequest(draft, saved, priceLocked)), wrote: true };
    };

    /** The relation and nested-group writes still to make, in the order the server accepts them. */
    const relationSteps = (target: KeetaOptionTO): (() => Promise<KeetaOptionTO>)[] => {
        const wantedRelation = toRelatedProductRequest(draft);
        const relationStep = sameRelation(wantedRelation, relationOf(target))
            ? null
            : (): Promise<KeetaOptionTO> => actions.setRelatedProduct(target.id, wantedRelation);
        const groupsStep = sameIds(draft.nestedGroupIds, target.nestedGroups.map(nested => nested.groupId))
            ? null
            : (): Promise<KeetaOptionTO> => actions.replaceNestedGroups(target.id, draft.nestedGroupIds);
        // The server checks what is stored, so the step that clears one of the two runs before the step that sets the other.
        const ordered = draft.nestedGroupIds.length > 0 ? [relationStep, groupsStep] : [groupsStep, relationStep];
        return ordered.filter((step): step is () => Promise<KeetaOptionTO> => step !== null);
    };

    const submit = async (): Promise<void> => {
        if (submitting) return;
        setAttempted(true);
        if (hasOptionErrors(errors)) return;
        if (saved !== null && !optionBasicsChanged(draft, saved, priceLocked) && relationSteps(saved).length === 0) {
            onDone();
            return;
        }
        setSubmitting(true);
        setError(null);
        let changed = false;
        let target: KeetaOptionTO;
        try {
            const basics = await saveBasics();
            target = basics.target;
            changed = basics.wrote;
            if (!mounted.current) return;
            setSaved(target);
            for (const step of relationSteps(target)) {
                target = await step();
                changed = true;
                if (!mounted.current) return;
                setSaved(target);
            }
        } catch (failure) {
            if (!mounted.current) return;
            const reason = describeError(failure, requestFailed);
            setError(changed ? t("modifiers.option.relationFailed", { error: reason }) : reason);
            if (changed) onChanged();
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        onChanged();
        notify({ kind: option === null ? "created" : "saved", name: nameOf(target), warnings: [] });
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
        relatedBlocked,
        nestedBlocked,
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
