import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    archiveModifierGroup,
    createModifierGroup,
    fetchModifierGroup,
    previewModifierGroupArchive,
    previewModifierGroupUpdate,
    reorderModifierOptions,
    restoreModifierGroup,
    updateModifierGroup,
} from "../../../../shared/api/modifierGroups";
import { describeError } from "../../_shared/utils/requestText";
import { useMenuNotice } from "../context/MenuNoticeContext";
import type { ModifierGroupSummaryTO, ModifierGroupTO, ModifierOptionTO, ModifierTargetsTO } from "../modifierGroupTypes";
import { hasErrorCode } from "../types";
import type { LoadStatus, MenuSize } from "../types";
import {
    attachmentFromCategory,
    attachmentFromItem,
    draftFromGroup,
    emptyGroupDraft,
    groupErrors,
    hasGroupErrors,
    toGroupRequest,
} from "../utils/modifierGroupDraft";
import type { AttachmentDraft, GroupAction, GroupDraft, GroupDraftErrors } from "../utils/modifierGroupDraft";
import { PIZZA_SIZES } from "../utils/menuRules";
import type { UseModifierGroupsResult } from "./useModifierGroups";
import { useDryRunConfirm } from "./useDryRunConfirm";
import type { DryRunConfirmState } from "./useDryRunConfirm";

export type GroupFormScalar = "name" | "nameAr" | "min" | "max" | "maxPerOption";
export type GroupFormFlag = "required" | "unlimited" | "repeatable" | "soldOnOurs" | "soldOnKeeta" | "enabled";

export interface UseModifierGroupFormResult {
    draft: GroupDraft;
    setText: (key: GroupFormScalar, value: string) => void;
    setFlag: (key: GroupFormFlag, value: boolean) => void;
    setPricing: (pricing: GroupDraft["pricing"]) => void;
    addCategory: (id: number) => void;
    addItem: (itemGroupId: number) => void;
    removeAttachment: (index: number) => void;
    toggleSize: (index: number, size: MenuSize) => void;
    errors: GroupDraftErrors;
    /** Save was pressed: from then on a blank name shows too. */
    attempted: boolean;
    /** The stored group; null while it is read and for a new group. */
    group: ModifierGroupTO | null;
    status: LoadStatus;
    loadError: string | null;
    reloadGroup: () => void;
    creating: boolean;
    /** The group is archived: nothing can be edited until it is restored. */
    readOnly: boolean;
    /** Live options in position order, then archived ones. */
    options: ModifierOptionTO[];
    /** Rejects with the refusal (the list then shows it); STALE_LIST also reads the group again. */
    reorderOptions: (ids: number[]) => Promise<void>;
    /** The option sheet saved, archived or restored an option: put the answer in the list and the panel's count. */
    adoptOption: (option: ModifierOptionTO) => void;
    submitting: boolean;
    /** An option reorder is in flight: saving, archiving and restoring wait for it. */
    reorderPending: boolean;
    /** The server's refusal of the save, other than a taken name. */
    error: string | null;
    /** NAME_TAKEN, for the name field. */
    nameServerError: string | null;
    submit: () => Promise<void>;
    /** The warning confirm of an update. */
    warnConfirm: DryRunConfirmState<ModifierGroupTO>;
    confirming: GroupAction | null;
    /** The server's warning sentences for the archive, shown in the confirm message. */
    archiveWarnings: string[];
    askArchive: () => Promise<void>;
    askRestore: () => void;
    cancelConfirm: () => void;
    confirmAction: () => Promise<void>;
    /** The server's refusal of the archive or the restore, kept on the confirm sheet. */
    actionError: string | null;
}

interface GroupFormOptions {
    /** The group to edit; null for a new one. */
    groupId: number | null;
    list: Pick<UseModifierGroupsResult, "patch">;
    /** Read from GET /targets; tells a category with sizes from one without. Null while it is not read. */
    targets: ModifierTargetsTO | null;
    /** Called once the group is saved, archived or restored and the sheet can close. */
    onDone: () => void;
}

function summaryOf(group: ModifierGroupTO): ModifierGroupSummaryTO {
    const { options: _options, warnings: _warnings, ...summary } = group;
    return summary;
}

function liveFirst(options: readonly ModifierOptionTO[]): ModifierOptionTO[] {
    const byPosition = (first: ModifierOptionTO, second: ModifierOptionTO): number => first.position - second.position || first.id - second.id;
    return [...options.filter(option => !option.archived).sort(byPosition), ...options.filter(option => option.archived).sort(byPosition)];
}

/**
 * The group sheet's state and operations. Validation runs on Save: a click with errors sends nothing. A new group is
 * created straight away; an update is previewed first (`?dryRun=true`) and asks before it goes ahead when the server
 * warns. A save, an archive and a restore close the sheet.
 */
export function useModifierGroupForm({ groupId, list, targets, onDone }: GroupFormOptions): UseModifierGroupFormResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const notify = useMenuNotice();
    const creating = groupId === null;
    const [group, setGroup] = useState<ModifierGroupTO | null>(null);
    const [status, setStatus] = useState<LoadStatus>(creating ? "ready" : "loading");
    const [loadError, setLoadError] = useState<string | null>(null);
    const [draft, setDraft] = useState<GroupDraft>(emptyGroupDraft);
    const [options, setOptions] = useState<ModifierOptionTO[]>([]);
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [reorderPending, setReorderPending] = useState(false);
    const reordering = useRef(false);
    const [error, setError] = useState<string | null>(null);
    const [nameServerError, setNameServerError] = useState<string | null>(null);
    const [confirming, setConfirming] = useState<GroupAction | null>(null);
    const [archiveWarnings, setArchiveWarnings] = useState<string[]>([]);
    const [actionError, setActionError] = useState<string | null>(null);
    const warnConfirm = useDryRunConfirm<ModifierGroupTO>();
    const mounted = useRef(true);
    const loadSequence = useRef(0);
    // The refusal of the newest preview or commit, kept with its code: the confirm hook only keeps the text.
    const failure = useRef<unknown>(null);
    // The categories the draft was last matched against, so a later read of the targets matches it once.
    const matchedTargets = useRef<ModifierTargetsTO | null>(null);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const loadGroup = useCallback(async (id: number): Promise<void> => {
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setLoadError(null);
        try {
            const answer = await fetchModifierGroup(id);
            if (!mounted.current || sequence !== loadSequence.current) return;
            setGroup(answer);
            setOptions(liveFirst(answer.options));
            setDraft(draftFromGroup(answer));
            matchedTargets.current = null;
            setStatus("ready");
        } catch (problem) {
            if (!mounted.current || sequence !== loadSequence.current) return;
            setLoadError(describeError(problem, requestFailed.current));
            setStatus("error");
        }
    }, []);

    useEffect(() => {
        if (groupId !== null) void loadGroup(groupId);
    }, [groupId, loadGroup]);

    // A stored attachment alone cannot say that a category has sizes when it applies to every size, so the toggles
    // wait for the targets. Only attachments the owner has not touched are matched.
    useEffect(() => {
        if (targets === null || status !== "ready" || matchedTargets.current === targets || group === null) return;
        matchedTargets.current = targets;
        setDraft(prev => ({
            ...prev,
            attachments: prev.attachments.map(row => {
                if (row.target !== "CATEGORY") return row;
                const known = targets.categories.find(category => category.id === row.categoryId);
                if (known === undefined || known.sizes === row.categorySizes) return row;
                return { ...row, categorySizes: known.sizes, sizes: known.sizes === "SML" ? [...PIZZA_SIZES] : [] };
            }),
        }));
    }, [targets, status, group]);

    const readOnly = group !== null && group.archived;
    const errors = useMemo(() => groupErrors(draft), [draft]);

    const setText = useCallback((key: GroupFormScalar, value: string): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
        // A new name has not been refused yet.
        if (key === "name") setNameServerError(null);
    }, []);

    const setFlag = useCallback((key: GroupFormFlag, value: boolean): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
    }, []);

    const setPricing = useCallback((pricing: GroupDraft["pricing"]): void => {
        setDraft(prev => ({ ...prev, pricing }));
    }, []);

    const addCategory = useCallback(
        (id: number): void => {
            const category = targets?.categories.find(candidate => candidate.id === id);
            if (category === undefined) return;
            setDraft(prev => ({ ...prev, attachments: [...prev.attachments, attachmentFromCategory(category)] }));
        },
        [targets]
    );

    const addItem = useCallback(
        (itemGroupId: number): void => {
            const item = targets?.items.find(candidate => candidate.itemGroupId === itemGroupId);
            if (item === undefined) return;
            setDraft(prev => ({ ...prev, attachments: [...prev.attachments, attachmentFromItem(item)] }));
        },
        [targets]
    );

    const removeAttachment = useCallback((index: number): void => {
        setDraft(prev => ({ ...prev, attachments: prev.attachments.filter((_row, position) => position !== index) }));
    }, []);

    const toggleSize = useCallback((index: number, size: MenuSize): void => {
        setDraft(prev => ({
            ...prev,
            attachments: prev.attachments.map((row, position): AttachmentDraft => {
                if (position !== index) return row;
                const sizes = row.sizes.includes(size) ? row.sizes.filter(picked => picked !== size) : PIZZA_SIZES.filter(wanted => wanted === size || row.sizes.includes(wanted));
                return { ...row, sizes };
            }),
        }));
    }, []);

    const reorderOptions = useCallback(
        async (ids: number[]): Promise<void> => {
            if (groupId === null || reordering.current) return;
            reordering.current = true;
            setReorderPending(true);
            try {
                const live = await reorderModifierOptions(groupId, ids);
                if (mounted.current) setOptions(prev => liveFirst([...live, ...prev.filter(option => option.archived)]));
            } catch (problem) {
                // Another screen changed the options since the group was read: show what is really there. Only the
                // options are taken, so the owner's unsaved edits survive and the list keeps its refusal on screen.
                if (hasErrorCode(problem, "STALE_LIST")) {
                    try {
                        const fresh = await fetchModifierGroup(groupId);
                        if (mounted.current) setOptions(liveFirst(fresh.options));
                    } catch (readProblem) {
                        // The refusal below is the one to show; a failed re-read leaves the list as it is.
                        if (mounted.current) setError(describeError(readProblem, requestFailed.current));
                    }
                }
                throw problem;
            } finally {
                reordering.current = false;
                if (mounted.current) setReorderPending(false);
            }
        },
        [groupId]
    );

    // The option sheet's write: the list and the panel's count follow it without a second read.
    const adoptOption = (saved: ModifierOptionTO): void => {
        const next = liveFirst([...options.filter(option => option.id !== saved.id), saved]);
        setOptions(next);
        if (group === null) return;
        const optionCount = next.filter(option => !option.archived).length;
        setGroup({ ...group, optionCount });
        list.patch({ ...summaryOf(group), optionCount });
    };

    const finish = (saved: ModifierGroupTO, kind: "created" | "saved" | "archived" | "restored"): void => {
        list.patch(summaryOf(saved));
        notify({ kind, name: saved.name, warnings: saved.warnings.map(warning => warning.message) });
        onDone();
    };

    const showFailure = (problem: unknown): void => {
        if (hasErrorCode(problem, "NAME_TAKEN")) setNameServerError(describeError(problem, requestFailed.current));
        else setError(describeError(problem, requestFailed.current));
    };

    const submit = async (): Promise<void> => {
        if (submitting || reordering.current || readOnly || status !== "ready") return;
        setAttempted(true);
        if (hasGroupErrors(errors)) return;
        setSubmitting(true);
        setError(null);
        setNameServerError(null);
        failure.current = null;
        let saved: ModifierGroupTO | null;
        if (group === null) {
            try {
                saved = await createModifierGroup(toGroupRequest(draft, "CHOICE"));
            } catch (problem) {
                if (!mounted.current) return;
                showFailure(problem);
                setSubmitting(false);
                return;
            }
        } else {
            const request = toGroupRequest(draft, group.kind);
            // Keeps the refusal with its code, whether it came from the preview or the commit.
            const remember = async <T>(call: () => Promise<T>): Promise<T> => {
                try {
                    return await call();
                } catch (problem) {
                    failure.current = problem;
                    throw problem;
                }
            };
            saved = await warnConfirm.run(
                () => remember(() => previewModifierGroupUpdate(group.id, request)),
                () => remember(() => updateModifierGroup(group.id, request))
            );
            if (!mounted.current) return;
            if (saved === null) {
                // Cancelled at the warning, or refused: either way the draft stays.
                if (failure.current !== null) showFailure(failure.current);
                setSubmitting(false);
                return;
            }
        }
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        finish(saved, creating ? "created" : "saved");
    };

    const askArchive = async (): Promise<void> => {
        if (group === null || submitting || reordering.current) return;
        setSubmitting(true);
        setActionError(null);
        setArchiveWarnings([]);
        try {
            const preview = await previewModifierGroupArchive(group.id);
            if (!mounted.current) return;
            setArchiveWarnings(preview.warnings.map(warning => warning.message));
            setConfirming("archive");
        } catch (problem) {
            if (!mounted.current) return;
            // The dry run failing is a failed archive: nothing is asked, nothing is written.
            setError(describeError(problem, requestFailed.current));
        }
        setSubmitting(false);
    };

    const askRestore = (): void => {
        if (reordering.current) return;
        setActionError(null);
        setConfirming("restore");
    };

    const cancelConfirm = (): void => {
        setConfirming(null);
        setActionError(null);
    };

    const confirmAction = async (): Promise<void> => {
        if (confirming === null || group === null || submitting || reordering.current) return;
        setSubmitting(true);
        setActionError(null);
        let answer: ModifierGroupTO;
        try {
            answer = confirming === "archive" ? await archiveModifierGroup(group.id) : await restoreModifierGroup(group.id);
        } catch (problem) {
            if (!mounted.current) return;
            setActionError(describeError(problem, requestFailed.current));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the sheet is closing, and a second click would repeat the write.
        finish(answer, confirming === "archive" ? "archived" : "restored");
    };

    const reloadGroup = useCallback((): void => {
        if (groupId !== null) void loadGroup(groupId);
    }, [groupId, loadGroup]);

    return {
        draft,
        setText,
        setFlag,
        setPricing,
        addCategory,
        addItem,
        removeAttachment,
        toggleSize,
        errors,
        attempted,
        group,
        status,
        loadError,
        reloadGroup,
        creating,
        readOnly,
        options,
        reorderOptions,
        adoptOption,
        submitting,
        reorderPending,
        error,
        nameServerError,
        submit,
        warnConfirm,
        confirming,
        archiveWarnings,
        askArchive,
        askRestore,
        cancelConfirm,
        confirmAction,
        actionError,
    };
}
