import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { KeetaChosenSourceKind, KeetaOptionTO, KeetaProductSummaryTO } from "../types";
import { describeError } from "../utils/keetaFormat";
import { sameIds } from "../../_shared/utils/listOrder";
import {
    basicsChanged,
    draftFromOption,
    emptyOptionDraft,
    isValidOptionPrice,
    relationOf,
    sameRelation,
    toOptionCreateRequest,
    toOptionUpdateRequest,
    toRelatedProductRequest,
} from "../utils/optionDraft";
import type { OptionDraft } from "../utils/optionDraft";
import type { UseKeetaGroupsResult } from "./useKeetaGroups";

type OptionActions = Pick<UseKeetaGroupsResult, "createOption" | "updateOption" | "setRelatedProduct" | "replaceNestedGroups">;

export interface UseKeetaProductChoicesResult {
    products: KeetaProductSummaryTO[];
    error: string | null;
}

/** Reads every live product once, for the related-product select. */
export function useKeetaProductChoices(loadProducts: UseKeetaGroupsResult["loadProducts"]): UseKeetaProductChoicesResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [products, setProducts] = useState<KeetaProductSummaryTO[]>([]);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        void (async (): Promise<void> => {
            try {
                const loaded = await loadProducts();
                if (!cancelled) setProducts(loaded);
            } catch (failure) {
                if (!cancelled) setError(describeError(failure, requestFailed));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [loadProducts, requestFailed]);

    return { products, error };
}

export interface UseKeetaOptionFormResult {
    draft: OptionDraft;
    setField: <K extends keyof OptionDraft>(key: K, value: OptionDraft[K]) => void;
    /** Picking another kind forgets the item chosen for the last one. */
    chooseSourceKind: (kind: KeetaChosenSourceKind | null) => void;
    /** Whether the option exists already, so its source is fixed. */
    exists: boolean;
    priceInvalid: boolean;
    /** A free option has nothing to take its name from. */
    nameRequired: boolean;
    /** A kind is picked for a new option but no item of it yet. */
    sourceMissing: boolean;
    /** Keeta takes a related product or nested groups, never both: the one chosen locks the other. */
    productLocked: boolean;
    groupsLocked: boolean;
    canSubmit: boolean;
    submitting: boolean;
    error: string | null;
    submit: () => Promise<void>;
}

interface OptionFormOptions {
    groupId: number;
    /** The option to edit; null for a new one. */
    option: KeetaOptionTO | null;
    actions: OptionActions;
    /** Called when something was written, so the group on screen can read itself again. */
    onChanged: () => void;
    /** Called once everything is saved and the sheet can close. */
    onDone: () => void;
}

/**
 * The option sheet's state and its save. A save is up to three writes: the option itself (created, or
 * its names and price), then its related product, then its nested groups, each only when it changed.
 * Everything after the first write is reported as such: the option itself was saved, and a repeat save
 * only retries what is left.
 */
export function useKeetaOptionForm({ groupId, option, actions, onChanged, onDone }: OptionFormOptions): UseKeetaOptionFormResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [draft, setDraft] = useState<OptionDraft>(() => (option === null ? emptyOptionDraft() : draftFromOption(option)));
    // The option the writes target: the one being edited, or the one a first save created.
    const [saved, setSaved] = useState<KeetaOptionTO | null>(option);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const setField = useCallback(<K extends keyof OptionDraft>(key: K, value: OptionDraft[K]): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
    }, []);

    const chooseSourceKind = useCallback((kind: KeetaChosenSourceKind | null): void => {
        setDraft(prev => ({ ...prev, sourceKind: kind, sourceId: null }));
    }, []);

    const exists = saved !== null;
    const priceInvalid = !isValidOptionPrice(draft.price);
    const nameRequired = saved === null ? draft.sourceKind === null : saved.sourceKind === null;
    const sourceMissing = saved === null && draft.sourceKind !== null && draft.sourceId === null;
    const productLocked = draft.nestedGroupIds.length > 0;
    const groupsLocked = draft.relatedProductId !== null;
    const canSubmit =
        !priceInvalid && !sourceMissing && !(nameRequired && draft.name.trim() === "") && !(productLocked && groupsLocked) && !submitting;

    const submit = async (): Promise<void> => {
        if (!canSubmit) return;
        setSubmitting(true);
        setError(null);
        let changed = false;
        let target: KeetaOptionTO;
        try {
            if (saved === null) {
                target = await actions.createOption(groupId, toOptionCreateRequest(draft));
                changed = true;
            } else if (basicsChanged(draft, saved)) {
                target = await actions.updateOption(saved.id, toOptionUpdateRequest(draft));
                changed = true;
            } else {
                target = saved;
            }
            setSaved(target);
        } catch (failure) {
            setError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }

        const optionId = target.id;
        const wantedRelation = toRelatedProductRequest(draft);
        const relationStep = sameRelation(wantedRelation, relationOf(target))
            ? null
            : (): Promise<KeetaOptionTO> => actions.setRelatedProduct(optionId, wantedRelation);
        const groupsStep = sameIds(draft.nestedGroupIds, target.nestedGroups.map(group => group.groupId))
            ? null
            : (): Promise<KeetaOptionTO> => actions.replaceNestedGroups(optionId, draft.nestedGroupIds);
        // The server checks what is stored, so the step that clears one of the two runs before the step
        // that sets the other.
        const steps = draft.nestedGroupIds.length > 0 ? [relationStep, groupsStep] : [groupsStep, relationStep];
        try {
            for (const step of steps) {
                if (step === null) continue;
                const updated = await step();
                setSaved(updated);
                changed = true;
            }
        } catch (failure) {
            const reason = describeError(failure, requestFailed);
            setError(changed ? t("catalog.option.relationFailed", { error: reason }) : reason);
            if (changed) onChanged();
            setSubmitting(false);
            return;
        }
        if (changed) onChanged();
        setSubmitting(false);
        onDone();
    };

    return {
        draft,
        setField,
        chooseSourceKind,
        exists,
        priceInvalid,
        nameRequired,
        sourceMissing,
        productLocked,
        groupsLocked,
        canSubmit,
        submitting,
        error,
        submit,
    };
}
