import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { createPrep, fetchPrep, updatePrep } from "../../../../shared/api/recipes";
import { describeError } from "../../_shared/utils/requestText";
import { useIngredientStore } from "../context/IngredientStoreContext";
import { useMenuNotice } from "../context/MenuNoticeContext";
import { hasErrorCode } from "../types";
import type { IngredientUnit, PrepTO, WarningTO } from "../types";
import {
    addComponentLine,
    addProductLine,
    draftFromPrep,
    emptyPrepDraft,
    hasPrepErrors,
    prepErrors,
    removeLine,
    samePrepDraft,
    setLineAmount,
    toPrepRequest,
} from "../utils/prepDraft";
import type { PrepDraft, PrepDraftErrors } from "../utils/prepDraft";

export interface UsePrepFormResult {
    draft: PrepDraft;
    /** The stored prep; null for a new one until its first save, and while an existing one is being read. */
    prep: PrepTO | null;
    /** True for a prep that exists, so its unit is fixed. */
    stored: boolean;
    loading: boolean;
    loadError: string | null;
    retryLoad: () => void;
    errors: PrepDraftErrors;
    /** Save was pressed: from then on a missing figure shows too. */
    attempted: boolean;
    dirty: boolean;
    submitting: boolean;
    /** The server's refusal other than a taken name; the draft is kept. */
    error: string | null;
    /** NAME_TAKEN, for the name field. */
    nameServerError: string | null;
    /** The warnings of the last saved response. */
    warnings: WarningTO[];
    setName: (name: string) => void;
    setUnit: (unit: IngredientUnit) => void;
    setBatchYield: (text: string) => void;
    addProduct: (product: { id: number; name: string; unit: IngredientUnit }) => void;
    addComponent: (ingredient: { id: number; name: string; unit: IngredientUnit }) => void;
    removeLineByKey: (key: string) => void;
    commitAmount: (key: string, raw: string) => void;
    submit: () => Promise<void>;
}

interface PrepFormOptions {
    /** The component to edit (or give a recipe to); null for a new prep. */
    prepId: number | null;
    /** Called with the stored prep after every save, so the list can read again. */
    onSaved: (saved: PrepTO) => void;
}

/**
 * One prep being edited. A new prep becomes a stored one at its first save and the sheet stays open on the answer, so
 * the costs and warnings the server worked out are readable; a second save then updates rather than creates. After
 * every save the ingredient store is read again, so the new prep is a pickable ingredient everywhere.
 */
export function usePrepForm({ prepId, onSaved }: PrepFormOptions): UsePrepFormResult {
    const { t } = useTranslation("menuAdmin");
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const onSavedRef = useRef(onSaved);
    onSavedRef.current = onSaved;
    const store = useIngredientStore();
    const reloadIngredients = store.reload;
    const notify = useMenuNotice();

    const [storedId, setStoredId] = useState<number | null>(prepId);
    const [prep, setPrep] = useState<PrepTO | null>(null);
    const [draft, setDraft] = useState<PrepDraft>(emptyPrepDraft);
    const [baseline, setBaseline] = useState<PrepDraft>(emptyPrepDraft);
    const [loading, setLoading] = useState(prepId !== null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [nameServerError, setNameServerError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (prepId === null) return;
        let cancelled = false;
        setLoading(true);
        setLoadError(null);
        void (async (): Promise<void> => {
            try {
                const loaded = await fetchPrep(prepId);
                if (cancelled) return;
                const loadedDraft = draftFromPrep(loaded);
                setPrep(loaded);
                setDraft(loadedDraft);
                setBaseline(loadedDraft);
            } catch (failure) {
                if (!cancelled) setLoadError(describeError(failure, requestFailed.current));
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [prepId, loadAttempt]);

    const retryLoad = useCallback((): void => setLoadAttempt(attempt => attempt + 1), []);

    const errors = useMemo(() => prepErrors(draft), [draft]);
    const dirty = useMemo(() => !samePrepDraft(draft, baseline), [draft, baseline]);

    const setName = useCallback((name: string): void => {
        setDraft(prev => ({ ...prev, name }));
        // A new name has not been refused yet.
        setNameServerError(null);
    }, []);
    const setUnit = useCallback((unit: IngredientUnit): void => setDraft(prev => ({ ...prev, unit })), []);
    const setBatchYield = useCallback((text: string): void => setDraft(prev => ({ ...prev, batchYield: text })), []);
    const addProduct = useCallback(
        (product: { id: number; name: string; unit: IngredientUnit }): void => setDraft(prev => addProductLine(prev, product)),
        []
    );
    const addComponent = useCallback(
        (ingredient: { id: number; name: string; unit: IngredientUnit }): void => setDraft(prev => addComponentLine(prev, ingredient)),
        []
    );
    const removeLineByKey = useCallback((key: string): void => setDraft(prev => removeLine(prev, key)), []);
    const commitAmount = useCallback((key: string, raw: string): void => setDraft(prev => setLineAmount(prev, key, raw)), []);

    const submit = async (): Promise<void> => {
        if (submitting || loading || loadError !== null) return;
        setAttempted(true);
        if (hasPrepErrors(errors)) return;
        setSubmitting(true);
        setError(null);
        setNameServerError(null);
        let saved: PrepTO;
        try {
            const request = toPrepRequest(draft);
            saved = storedId === null ? await createPrep(request) : await updatePrep(storedId, request);
        } catch (failure) {
            if (!mounted.current) return;
            if (hasErrorCode(failure, "NAME_TAKEN")) setNameServerError(describeError(failure, requestFailed.current));
            else setError(describeError(failure, requestFailed.current));
            setSubmitting(false);
            return;
        }
        notify({ kind: storedId === null ? "created" : "saved", name: saved.name, warnings: saved.warnings.map(warning => warning.message) });
        void reloadIngredients();
        onSavedRef.current(saved);
        if (!mounted.current) return;
        const savedDraft = draftFromPrep(saved);
        setStoredId(saved.id);
        setPrep(saved);
        setDraft(savedDraft);
        setBaseline(savedDraft);
        setAttempted(false);
        setSubmitting(false);
    };

    return {
        draft,
        prep,
        stored: storedId !== null,
        loading,
        loadError,
        retryLoad,
        errors,
        attempted,
        dirty,
        submitting,
        error,
        nameServerError,
        warnings: prep?.warnings ?? [],
        setName,
        setUnit,
        setBatchYield,
        addProduct,
        addComponent,
        removeLineByKey,
        commitAmount,
        submit,
    };
}
