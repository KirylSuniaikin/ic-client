import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    createKeetaGroup,
    createKeetaOption,
    deleteKeetaGroup,
    deleteKeetaOption,
    fetchKeetaGroup,
    fetchKeetaGroupUsage,
    fetchKeetaGroups,
    reorderKeetaOptions,
    replaceKeetaGroupProducts,
    replaceKeetaOptionGroups,
    setKeetaOptionRelatedProduct,
    updateKeetaGroup,
    updateKeetaOption,
} from "../../../../shared/api/keeta";
import { describeError } from "../../_shared/utils/requestText";
import { useMenuNotice } from "../../menu-editor/context/MenuNoticeContext";
import type { LoadStatus } from "../../menu-editor/types";
import { KeetaApiError } from "../types";
import type {
    GroupRequest,
    KeetaGroupDetailTO,
    KeetaGroupSummaryTO,
    KeetaGroupUsageTO,
    KeetaOptionTO,
    OptionCreateRequest,
    OptionUpdateRequest,
    RelatedProductRequest,
} from "../types";
import {
    draftFromGroup,
    emptyGroupDraft,
    groupDraftErrors,
    hasGroupErrors,
    isCustomGroup,
    sortGroups,
    toGroupRequest,
} from "../utils/groupDraft";
import type { GroupDraft, GroupDraftErrors } from "../utils/groupDraft";

export interface UseKeetaGroupListResult {
    /** Sorted by sortGroups: the owner's groups first, then the ones built from the menu. */
    groups: KeetaGroupSummaryTO[];
    status: LoadStatus;
    error: string | null;
    /** Idle: reads the list once. Any other state: nothing. Safe to call from an effect that runs twice. */
    ensureLoaded: () => void;
    /** Reads the list again; the rows on screen stay meanwhile. */
    reload: () => Promise<void>;
}

/**
 * Every choice group, seeded and custom. Nothing is requested until the list asks (`ensureLoaded`), so a folded
 * card costs nothing. Shaped like useMenuCategories.
 */
export function useKeetaGroupList(): UseKeetaGroupListResult {
    const { t } = useTranslation("keetaAdmin");
    // Through a ref, so `reload` stays the same function when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [groups, setGroups] = useState<KeetaGroupSummaryTO[]>([]);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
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
        // A slower answer to an earlier read must not overwrite the one awaited now.
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setError(null);
        try {
            const rows = sortGroups(await fetchKeetaGroups());
            if (!mounted.current || sequence !== loadSequence.current) return;
            setGroups(rows);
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

    // Handed to a prop, so a fresh object per render would re-render every consumer on every render.
    return useMemo(() => ({ groups, status, error, ensureLoaded, reload }), [groups, status, error, ensureLoaded, reload]);
}

export interface UseKeetaGroupsResult {
    // Every action rejects with the KeetaApiError of a refusal, for the caller to show.
    loadGroup: (id: number) => Promise<KeetaGroupDetailTO>;
    createGroup: (request: GroupRequest) => Promise<KeetaGroupDetailTO>;
    updateGroup: (id: number, request: GroupRequest) => Promise<KeetaGroupDetailTO>;
    loadUsage: (id: number) => Promise<KeetaGroupUsageTO>;
    /** `productIds` is every product that must offer the group afterwards; answers the usage read after the write. */
    replaceGroupProducts: (id: number, productIds: number[]) => Promise<KeetaGroupUsageTO>;
    deleteGroup: (id: number) => Promise<void>;
    createOption: (groupId: number, request: OptionCreateRequest) => Promise<KeetaOptionTO>;
    updateOption: (id: number, request: OptionUpdateRequest) => Promise<KeetaOptionTO>;
    /** `ids` is every live option of the group, in the wanted order. */
    reorderOptions: (groupId: number, ids: number[]) => Promise<KeetaOptionTO[]>;
    deleteOption: (id: number) => Promise<void>;
    /** `{productId: null, kind: null}` clears the relation. */
    setRelatedProduct: (id: number, request: RelatedProductRequest) => Promise<KeetaOptionTO>;
    /** `groupIds` is every group the option opens, in the wanted order; empty detaches them all. */
    replaceNestedGroups: (id: number, groupIds: number[]) => Promise<KeetaOptionTO>;
}

/**
 * Every call the group and option sheets make. The group list is read again after each write (its counts
 * changed), and after a 404 (the row went away under an open sheet and the list still shows it), so no sheet
 * has to remember to. Nothing here reaches Keeta: the menu is sent from the Menu tab alone.
 */
export function useKeetaGroups(reloadGroups: () => Promise<void>): UseKeetaGroupsResult {
    const run = useCallback(
        async <T,>(call: () => Promise<T>, changesSummaries: boolean): Promise<T> => {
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
    const replaceGroupProducts = useCallback(
        (id: number, productIds: number[]) => run(() => replaceKeetaGroupProducts(id, productIds), true),
        [run]
    );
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

    return useMemo(
        () => ({
            loadGroup,
            createGroup,
            updateGroup,
            loadUsage,
            replaceGroupProducts,
            deleteGroup,
            createOption,
            updateOption,
            reorderOptions,
            deleteOption,
            setRelatedProduct,
            replaceNestedGroups,
        }),
        [
            loadGroup,
            createGroup,
            updateGroup,
            loadUsage,
            replaceGroupProducts,
            deleteGroup,
            createOption,
            updateOption,
            reorderOptions,
            deleteOption,
            setRelatedProduct,
            replaceNestedGroups,
        ]
    );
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

export interface UseKeetaGroupSheetResult {
    /** The group on screen: null until a new group has been saved once. */
    detail: KeetaGroupDetailTO | null;
    draft: GroupDraft;
    setField: <K extends keyof GroupDraft>(key: K, value: GroupDraft[K]) => void;
    errors: GroupDraftErrors;
    /** Save was pressed: from then on a missing name shows too. */
    attempted: boolean;
    /** A custom group (or a new one) has no standard wording to fall back on, so it must be named. */
    nameRequired: boolean;
    submitting: boolean;
    error: string | null;
    /** The group was just created here, so the sheet stays open for its options. */
    created: boolean;
    submit: () => Promise<void>;
    /** Reads the group again after an option changed; a failure is shown in `error`. */
    refresh: () => Promise<void>;
    /** Rejects with the refusal, for the list to show; a stale list (409) reads the group again first. */
    reorderOptions: (ids: number[]) => Promise<void>;
    checkingUsage: boolean;
    usage: KeetaGroupUsageTO | null;
    confirmingDelete: boolean;
    deleting: boolean;
    deleteError: string | null;
    /** Reads what uses the group, then asks. Does nothing for a group built from the menu (K3). */
    askDelete: () => Promise<void>;
    cancelDelete: () => void;
    confirmDelete: () => Promise<void>;
}

interface GroupSheetOptions {
    /** The loaded group to edit; null for a new one. */
    initial: KeetaGroupDetailTO | null;
    actions: UseKeetaGroupsResult;
    /** Called once the group is updated, or deleted, and the sheet can close. */
    onDone: () => void;
    /** Runs after an update (never a create) is written; a rejection keeps the sheet open with its message. */
    afterUpdate?: () => Promise<void>;
}

function nameOf(group: KeetaGroupSummaryTO): string {
    return group.displayName ?? group.code;
}

/**
 * The group sheet's state and operations. A new group is created by its first save and the sheet stays open on
 * it, since a group without options is useless; saving an existing group closes the sheet. Validation runs on
 * Save: a click with errors sends nothing. Options are written at once by their own sheet, never by this save.
 */
export function useKeetaGroupSheet({ initial, actions, onDone, afterUpdate }: GroupSheetOptions): UseKeetaGroupSheetResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const notify = useMenuNotice();
    const [detail, setDetail] = useState<KeetaGroupDetailTO | null>(initial);
    const [draft, setDraft] = useState<GroupDraft>(() => (initial === null ? emptyGroupDraft() : draftFromGroup(initial.group)));
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [created, setCreated] = useState(false);
    const [checkingUsage, setCheckingUsage] = useState(false);
    const [usage, setUsage] = useState<KeetaGroupUsageTO | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const setField = useCallback(<K extends keyof GroupDraft>(key: K, value: GroupDraft[K]): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
    }, []);

    const nameRequired = detail === null || isCustomGroup(detail.group);
    const errors = useMemo(() => groupDraftErrors(draft, nameRequired), [draft, nameRequired]);

    const submit = async (): Promise<void> => {
        if (submitting) return;
        setAttempted(true);
        if (hasGroupErrors(errors)) return;
        setSubmitting(true);
        setError(null);
        const request = toGroupRequest(draft);
        let saved: KeetaGroupDetailTO;
        try {
            saved = detail === null ? await actions.createGroup(request) : await actions.updateGroup(detail.group.id, request);
        } catch (failure) {
            if (!mounted.current) return;
            setError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        if (!mounted.current) return;
        if (detail !== null && afterUpdate !== undefined) {
            try {
                await afterUpdate();
            } catch (failure) {
                if (!mounted.current) return;
                // The group's own fields are written by now; only what afterUpdate wrote is missing.
                setError(t("modifiers.groupProducts.saveFailed", { error: describeError(failure, requestFailed) }));
                setSubmitting(false);
                return;
            }
            if (!mounted.current) return;
        }
        if (detail !== null) {
            // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
            notify({ kind: "saved", name: nameOf(saved.group), warnings: [] });
            onDone();
            return;
        }
        notify({ kind: "created", name: nameOf(saved.group), warnings: [] });
        setDetail(saved);
        setDraft(draftFromGroup(saved.group));
        setAttempted(false);
        setCreated(true);
        setSubmitting(false);
    };

    const groupId = detail?.group.id ?? null;
    const { loadGroup, reorderOptions: reorder } = actions;

    const refresh = useCallback(async (): Promise<void> => {
        if (groupId === null) return;
        try {
            const loaded = await loadGroup(groupId);
            if (mounted.current) setDetail(loaded);
        } catch (failure) {
            if (mounted.current) setError(t("modifiers.group.refreshFailed", { error: describeError(failure, requestFailed) }));
        }
    }, [groupId, loadGroup, requestFailed, t]);

    const reorderOptions = useCallback(
        async (ids: number[]): Promise<void> => {
            if (groupId === null) return;
            try {
                const options = await reorder(groupId, ids);
                if (mounted.current) setDetail(prev => (prev === null ? prev : { ...prev, options }));
            } catch (failure) {
                // A stale list (409) means the options changed elsewhere: show the owner the real order.
                if (failure instanceof KeetaApiError && failure.status === 409) await refresh();
                throw failure;
            }
        },
        [groupId, reorder, refresh]
    );

    const askDelete = async (): Promise<void> => {
        if (detail === null || !isCustomGroup(detail.group) || checkingUsage) return;
        setCheckingUsage(true);
        setError(null);
        try {
            const read = await actions.loadUsage(detail.group.id);
            if (!mounted.current) return;
            setUsage(read);
            setDeleteError(null);
            setConfirmingDelete(true);
        } catch (failure) {
            if (mounted.current) setError(t("modifiers.group.usageFailed", { error: describeError(failure, requestFailed) }));
        }
        if (mounted.current) setCheckingUsage(false);
    };

    const confirmDelete = async (): Promise<void> => {
        if (detail === null || deleting) return;
        setDeleting(true);
        setDeleteError(null);
        try {
            await actions.deleteGroup(detail.group.id);
        } catch (failure) {
            if (!mounted.current) return;
            setDeleteError(describeError(failure, requestFailed));
            setDeleting(false);
            return;
        }
        if (!mounted.current) return;
        // `deleting` stays on: the sheet is closing, and a second click would repeat the write. The confirm
        // closes with it rather than outliving the sheet's fade-out.
        setConfirmingDelete(false);
        notify({ kind: "deleted", name: nameOf(detail.group), warnings: [] });
        onDone();
    };

    return {
        detail,
        draft,
        setField,
        errors,
        attempted,
        nameRequired,
        submitting,
        error,
        created,
        submit,
        refresh,
        reorderOptions,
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
