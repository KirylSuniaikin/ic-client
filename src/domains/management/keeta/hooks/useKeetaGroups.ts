import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    createKeetaGroup,
    createKeetaOption,
    deleteKeetaGroup,
    deleteKeetaOption,
    fetchKeetaGroup,
    fetchKeetaGroupUsage,
    fetchKeetaProducts,
    reorderKeetaOptions,
    replaceKeetaOptionGroups,
    setKeetaOptionRelatedProduct,
    updateKeetaGroup,
    updateKeetaOption,
} from "../../../../shared/api/keeta";
import { KeetaApiError } from "../types";
import type {
    GroupRequest,
    KeetaGroupDetailTO,
    KeetaGroupUsageTO,
    KeetaOptionTO,
    KeetaProductSummaryTO,
    OptionCreateRequest,
    OptionUpdateRequest,
    RelatedProductRequest,
} from "../types";
import { draftFromGroup, emptyGroupDraft, isValidMax, isValidMin, toGroupRequest } from "../utils/groupDraft";
import type { GroupDraft } from "../utils/groupDraft";
import { describeError } from "../utils/keetaFormat";

export interface UseKeetaGroupsResult {
    // Every action rejects with the KeetaApiError of a refusal, for the caller to show.
    loadGroup: (id: number) => Promise<KeetaGroupDetailTO>;
    createGroup: (request: GroupRequest) => Promise<KeetaGroupDetailTO>;
    updateGroup: (id: number, request: GroupRequest) => Promise<KeetaGroupDetailTO>;
    loadUsage: (id: number) => Promise<KeetaGroupUsageTO>;
    deleteGroup: (id: number) => Promise<void>;
    createOption: (groupId: number, request: OptionCreateRequest) => Promise<KeetaOptionTO>;
    updateOption: (id: number, request: OptionUpdateRequest) => Promise<KeetaOptionTO>;
    /** `ids` is every live option of the group, in the wanted order. */
    reorderOptions: (groupId: number, ids: number[]) => Promise<KeetaOptionTO[]>;
    deleteOption: (id: number) => Promise<void>;
    setRelatedProduct: (id: number, request: RelatedProductRequest) => Promise<KeetaOptionTO>;
    replaceNestedGroups: (id: number, groupIds: number[]) => Promise<KeetaOptionTO>;
    /** Every live product, for the related-product select. */
    loadProducts: () => Promise<KeetaProductSummaryTO[]>;
}

/**
 * Every call the group manager makes. The groups summary behind the group list and the group pickers is
 * reloaded after each write, and after a 404 (the row went away under an open sheet and the list still
 * shows it), so no sheet has to remember to. Nothing here reaches Keeta: the menu is sent by the sync
 * panel alone.
 */
export function useKeetaGroups(reloadGroups: () => Promise<void>): UseKeetaGroupsResult {
    const run = useCallback(
        async <T>(call: () => Promise<T>, changesSummaries: boolean): Promise<T> => {
            try {
                const result = await call();
                if (changesSummaries) void reloadGroups();
                return result;
            } catch (failure) {
                if (failure instanceof KeetaApiError && failure.status === 404) void reloadGroups();
                throw failure;
            }
        },
        [reloadGroups]
    );

    const loadGroup = useCallback((id: number) => run(() => fetchKeetaGroup(id), false), [run]);
    const createGroup = useCallback((request: GroupRequest) => run(() => createKeetaGroup(request), true), [run]);
    const updateGroup = useCallback((id: number, request: GroupRequest) => run(() => updateKeetaGroup(id, request), true), [run]);
    const loadUsage = useCallback((id: number) => run(() => fetchKeetaGroupUsage(id), false), [run]);
    const deleteGroup = useCallback((id: number) => run(() => deleteKeetaGroup(id), true), [run]);
    const createOption = useCallback(
        (groupId: number, request: OptionCreateRequest) => run(() => createKeetaOption(groupId, request), true),
        [run]
    );
    const updateOption = useCallback((id: number, request: OptionUpdateRequest) => run(() => updateKeetaOption(id, request), true), [run]);
    const reorderOptions = useCallback((groupId: number, ids: number[]) => run(() => reorderKeetaOptions(groupId, ids), true), [run]);
    const deleteOption = useCallback((id: number) => run(() => deleteKeetaOption(id), true), [run]);
    const setRelatedProduct = useCallback(
        (id: number, request: RelatedProductRequest) => run(() => setKeetaOptionRelatedProduct(id, request), true),
        [run]
    );
    const replaceNestedGroups = useCallback(
        (id: number, groupIds: number[]) => run(() => replaceKeetaOptionGroups(id, groupIds), true),
        [run]
    );
    const loadProducts = useCallback(() => fetchKeetaProducts(), []);

    return {
        loadGroup,
        createGroup,
        updateGroup,
        loadUsage,
        deleteGroup,
        createOption,
        updateOption,
        reorderOptions,
        deleteOption,
        setRelatedProduct,
        replaceNestedGroups,
        loadProducts,
    };
}

export interface UseKeetaGroupLoadResult {
    detail: KeetaGroupDetailTO | null;
    error: string | null;
}

/** Reads the group a sheet was opened on. With no id (a new group) there is nothing to read. */
export function useKeetaGroupLoad(groupId: number | null, loadGroup: UseKeetaGroupsResult["loadGroup"]): UseKeetaGroupLoadResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [detail, setDetail] = useState<KeetaGroupDetailTO | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (groupId === null) return;
        let cancelled = false;
        setDetail(null);
        setError(null);
        void (async (): Promise<void> => {
            try {
                const loaded = await loadGroup(groupId);
                if (!cancelled) setDetail(loaded);
            } catch (failure) {
                if (!cancelled) setError(describeError(failure, requestFailed));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [groupId, loadGroup, requestFailed]);

    return { detail, error };
}

type SheetActions = Pick<
    UseKeetaGroupsResult,
    "loadGroup" | "createGroup" | "updateGroup" | "loadUsage" | "deleteGroup" | "reorderOptions" | "deleteOption"
>;

export interface UseKeetaGroupSheetResult {
    /** The group on screen: null until a new group has been saved once. */
    detail: KeetaGroupDetailTO | null;
    draft: GroupDraft;
    setField: <K extends keyof GroupDraft>(key: K, value: GroupDraft[K]) => void;
    minInvalid: boolean;
    maxInvalid: boolean;
    /** A custom group has no standard wording to fall back on, so it must be named. */
    nameRequired: boolean;
    canSubmit: boolean;
    submitting: boolean;
    error: string | null;
    /** The group was just created here, so the sheet stays open for its options. */
    created: boolean;
    submit: () => Promise<void>;
    /** Reads the group again after an option changed; a failure is shown in `error`. */
    refresh: () => Promise<void>;
    reorderOptions: (ids: number[]) => Promise<void>;
    deleteOption: (id: number) => Promise<void>;
    checkingUsage: boolean;
    usage: KeetaGroupUsageTO | null;
    confirmingDelete: boolean;
    deleting: boolean;
    deleteError: string | null;
    /** Reads what uses the group, then asks. */
    askDelete: () => Promise<void>;
    cancelDelete: () => void;
    confirmDelete: () => Promise<void>;
}

interface GroupSheetOptions {
    /** The loaded group to edit; null for a new one. */
    initial: KeetaGroupDetailTO | null;
    actions: SheetActions;
    /** Called once the group is updated, or deleted, and the sheet can close. */
    onDone: () => void;
}

/**
 * The group sheet's state and operations. A new group is created by its first save and the sheet stays
 * open on it, since a group without options is useless; saving an existing group closes the sheet.
 * Options are written at once by their own sheet, never by this save.
 */
export function useKeetaGroupSheet({ initial, actions, onDone }: GroupSheetOptions): UseKeetaGroupSheetResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [detail, setDetail] = useState<KeetaGroupDetailTO | null>(initial);
    const [draft, setDraft] = useState<GroupDraft>(() => (initial === null ? emptyGroupDraft() : draftFromGroup(initial.group)));
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [created, setCreated] = useState(false);
    const [checkingUsage, setCheckingUsage] = useState(false);
    const [usage, setUsage] = useState<KeetaGroupUsageTO | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const setField = useCallback(<K extends keyof GroupDraft>(key: K, value: GroupDraft[K]): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
    }, []);

    const minInvalid = !isValidMin(draft.min);
    const maxInvalid = !isValidMax(draft.max);
    const nameRequired = detail === null || detail.group.role === "CUSTOM";
    const canSubmit = !minInvalid && !maxInvalid && !(nameRequired && draft.name.trim() === "") && !submitting;

    const submit = async (): Promise<void> => {
        if (!canSubmit) return;
        setSubmitting(true);
        setError(null);
        const request = toGroupRequest(draft);
        try {
            const saved = detail === null ? await actions.createGroup(request) : await actions.updateGroup(detail.group.id, request);
            setSubmitting(false);
            if (detail !== null) {
                onDone();
                return;
            }
            setDetail(saved);
            setDraft(draftFromGroup(saved.group));
            setCreated(true);
        } catch (failure) {
            setError(describeError(failure, requestFailed));
            setSubmitting(false);
        }
    };

    const refresh = async (): Promise<void> => {
        if (detail === null) return;
        try {
            setDetail(await actions.loadGroup(detail.group.id));
        } catch (failure) {
            setError(t("catalog.group.refreshFailed", { error: describeError(failure, requestFailed) }));
        }
    };

    const reorderOptions = async (ids: number[]): Promise<void> => {
        if (detail === null) return;
        try {
            const options = await actions.reorderOptions(detail.group.id, ids);
            setDetail(prev => (prev === null ? prev : { ...prev, options }));
        } catch (failure) {
            // A stale list (409) means the options changed elsewhere: show the owner the real order.
            if (failure instanceof KeetaApiError && failure.status === 409) await refresh();
            throw failure;
        }
    };

    const deleteOption = async (id: number): Promise<void> => {
        await actions.deleteOption(id);
        await refresh();
    };

    const askDelete = async (): Promise<void> => {
        if (detail === null) return;
        setCheckingUsage(true);
        setError(null);
        try {
            setUsage(await actions.loadUsage(detail.group.id));
            setDeleteError(null);
            setConfirmingDelete(true);
        } catch (failure) {
            setError(t("catalog.group.usageFailed", { error: describeError(failure, requestFailed) }));
        } finally {
            setCheckingUsage(false);
        }
    };

    const confirmDelete = async (): Promise<void> => {
        if (detail === null) return;
        setDeleting(true);
        setDeleteError(null);
        try {
            await actions.deleteGroup(detail.group.id);
            onDone();
        } catch (failure) {
            setDeleteError(describeError(failure, requestFailed));
            setDeleting(false);
        }
    };

    return {
        detail,
        draft,
        setField,
        minInvalid,
        maxInvalid,
        nameRequired,
        canSubmit,
        submitting,
        error,
        created,
        submit,
        refresh,
        reorderOptions,
        deleteOption,
        checkingUsage,
        usage,
        confirmingDelete,
        deleting,
        deleteError,
        askDelete,
        cancelDelete: () => {
            setConfirmingDelete(false);
            setDeleteError(null);
        },
        confirmDelete,
    };
}
