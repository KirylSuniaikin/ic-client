import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    archiveModifierGroup,
    createModifierGroup,
    fetchModifierGroup,
    previewModifierGroupArchive,
    previewModifierGroupUpdate,
    previewModifierOptionUpdate,
    reorderModifierOptions,
    restoreModifierGroup,
    updateModifierGroup,
    updateModifierOption,
} from "../../../../shared/api/modifierGroups";
import { previewStaffOptionAvailability, saveStaffOptionAvailability } from "../../../../shared/api/staffModifiers";
import { describeError } from "../../_shared/utils/requestText";
import { useMenuNotice } from "../context/MenuNoticeContext";
import type { ModifierGroupSummaryTO, ModifierGroupTO, ModifierOptionTO, ModifierTargetsTO } from "../modifierGroupTypes";
import { hasErrorCode } from "../types";
import type { LoadStatus, MenuSize, WarningTO } from "../types";
import {
    attachmentFromCategory,
    attachmentFromItem,
    draftFromGroup,
    emptyGroupDraft,
    groupDraftKey,
    groupErrors,
    hasGroupErrors,
    toGroupRequest,
} from "../utils/modifierGroupDraft";
import type { AttachmentDraft, GroupAction, GroupDraft, GroupDraftErrors } from "../utils/modifierGroupDraft";
import { PIZZA_SIZES } from "../utils/menuRules";
import { distinctWarnings, requiredGroupSentence } from "../utils/optionBranchPlan";
import { hasInlineEdits, hasInlineErrors, planInlineWrites, withSwitchWritten } from "../utils/optionInlineEdits";
import type { InlineWrites, OptionInlineEdit, OptionInlineEdits } from "../utils/optionInlineEdits";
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
    /** Prices and switches changed in the list; they wait for Save with the rest of the sheet. */
    optionEdits: OptionInlineEdits;
    setOptionPrice: (optionId: number, price: string) => void;
    setOptionAvailable: (optionId: number, available: boolean) => void;
    /** An inline price is not a valid figure. */
    optionErrors: boolean;
    /** Something is not saved yet, so closing asks first. */
    dirty: boolean;
    submitting: boolean;
    /** An option reorder is in flight: saving, archiving and restoring wait for it. */
    reorderPending: boolean;
    /** The server's refusal of the save, other than a taken name. */
    error: string | null;
    /** NAME_TAKEN, for the name field. */
    nameServerError: string | null;
    submit: () => Promise<void>;
    /** A new group only: creates it and keeps the sheet open, so its options can be added. True once it is created. */
    createAndStay: () => Promise<boolean>;
    /** The warning confirm of an update. */
    warnConfirm: DryRunConfirmState<GroupSaveResult>;
    /** The second question, only when the saved rule makes a switch hurt in a way the first one could not know. */
    switchConfirm: DryRunConfirmState<GroupSaveResult>;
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

/** What a save has written so far. */
export interface GroupSaveResult {
    group: ModifierGroupTO | null;
    options: ModifierOptionTO[];
    complete: boolean;
}

/** A refused preview or write, and whether it was the group's own (only that one can be about the group's name). */
interface SaveFailure {
    problem: unknown;
    ofGroup: boolean;
}

/** Thrown for a refused option write, so the message says which option it is about. */
class OptionWriteError extends Error {
    constructor(name: string, reason: string) {
        super(`${name}: ${reason}`);
        this.name = "OptionWriteError";
    }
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
 * warns. A save, an archive and a restore close the sheet. Prices and switches changed in the option list are part of
 * the same save: nothing on the sheet is written before Save, and only what changed is written.
 */
export function useModifierGroupForm({ groupId, list, targets, onDone }: GroupFormOptions): UseModifierGroupFormResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const { t: tKeeta } = useTranslation("keetaAdmin");
    const notify = useMenuNotice();
    const [group, setGroup] = useState<ModifierGroupTO | null>(null);
    // Creating a group to add its options turns this same sheet into the editor of the group it made.
    const creating = groupId === null && group === null;
    const storedId = groupId ?? group?.id ?? null;
    const [status, setStatus] = useState<LoadStatus>(creating ? "ready" : "loading");
    const [loadError, setLoadError] = useState<string | null>(null);
    const [draft, setDraft] = useState<GroupDraft>(emptyGroupDraft);
    const [options, setOptions] = useState<ModifierOptionTO[]>([]);
    const [optionEdits, setOptionEdits] = useState<OptionInlineEdits>({});
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [reorderPending, setReorderPending] = useState(false);
    const reordering = useRef(false);
    const [error, setError] = useState<string | null>(null);
    const [nameServerError, setNameServerError] = useState<string | null>(null);
    const [confirming, setConfirming] = useState<GroupAction | null>(null);
    const [archiveWarnings, setArchiveWarnings] = useState<string[]>([]);
    const [actionError, setActionError] = useState<string | null>(null);
    const warnConfirm = useDryRunConfirm<GroupSaveResult>();
    const switchConfirm = useDryRunConfirm<GroupSaveResult>();
    const mounted = useRef(true);
    const loadSequence = useRef(0);
    // The refusal of the newest preview or commit, kept with its code: the confirm hook only keeps the text.
    const failure = useRef<SaveFailure | null>(null);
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
            setOptionEdits({});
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
    const groupChanged = groupDraftKey(draft) !== groupDraftKey(group === null ? emptyGroupDraft() : draftFromGroup(group));
    const optionsChanged = group !== null && hasInlineEdits(options, optionEdits, group);
    const optionErrors = group !== null && hasInlineErrors(options, optionEdits, group);
    const dirty = status === "ready" && !readOnly && (groupChanged || optionsChanged);

    const editOption = useCallback((optionId: number, edit: OptionInlineEdit): void => {
        setOptionEdits(prev => ({ ...prev, [optionId]: { ...prev[optionId], ...edit } }));
    }, []);
    const setOptionPrice = useCallback((optionId: number, price: string): void => editOption(optionId, { price }), [editOption]);
    const setOptionAvailable = useCallback((optionId: number, available: boolean): void => editOption(optionId, { available }), [editOption]);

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
            if (storedId === null || reordering.current) return;
            reordering.current = true;
            setReorderPending(true);
            try {
                const live = await reorderModifierOptions(storedId, ids);
                if (mounted.current) setOptions(prev => liveFirst([...live, ...prev.filter(option => option.archived)]));
            } catch (problem) {
                // Another screen changed the options since the group was read: show what is really there. Only the
                // options are taken, so the owner's unsaved edits survive and the list keeps its refusal on screen.
                if (hasErrorCode(problem, "STALE_LIST")) {
                    try {
                        const fresh = await fetchModifierGroup(storedId);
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
        [storedId]
    );

    // The option sheet's write: the list and the panel's count follow it without a second read.
    const adoptOption = (saved: ModifierOptionTO): void => {
        const next = liveFirst([...options.filter(option => option.id !== saved.id), saved]);
        setOptions(next);
        // The option sheet opened with the inline edits in it, so its save settled them.
        setOptionEdits(prev => ({ ...prev, [saved.id]: {} }));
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

    /** Runs one call of a save, keeping its refusal: the confirm hook only keeps the text. */
    const remember = async <T>(call: () => Promise<T>, optionName: string | null = null): Promise<T> => {
        try {
            return await call();
        } catch (problem) {
            const shown = optionName === null ? problem : new OptionWriteError(optionName, describeError(problem, requestFailed.current));
            failure.current = { problem: shown, ofGroup: optionName === null };
            throw shown;
        }
    };

    const switchNames = (request: InlineWrites["switches"][number]): string =>
        request.options.map(change => options.find(option => option.id === change.optionId)?.name ?? String(change.optionId)).join(", ");

    const previewSwitches = async (switches: InlineWrites["switches"]): Promise<{ warnings: WarningTO[] }[]> => {
        const answers: { warnings: WarningTO[] }[] = [];
        for (const request of switches) answers.push(await remember(() => previewStaffOptionAvailability(request), switchNames(request)));
        return answers;
    };

    /** The sheet stays open after a part of the save went through: it moves on to what is stored and keeps the rest. */
    const adoptWritten = (written: GroupSaveResult): void => {
        if (written.group !== null) {
            setGroup(written.group);
            setDraft(draftFromGroup(written.group));
            matchedTargets.current = null;
            list.patch(summaryOf(written.group));
        }
        setOptions(prev => prev.map(option => written.options.find(saved => saved.id === option.id) ?? option));
    };

    /** The changes of an existing group: the group itself, then the option prices, then the switches. Null: the draft stays. */
    const saveChanges = async (stored: ModifierGroupTO): Promise<GroupSaveResult | null> => {
        const writes = planInlineWrites(options, optionEdits, stored);
        const { prices, switches } = writes;
        // Nothing changed at all still saves the group, as it always did.
        const writeGroup = groupChanged || !optionsChanged;
        const request = toGroupRequest(draft, stored.kind);
        const written: GroupSaveResult = { group: null, options: [], complete: false };
        const accepted = new Set<string>();

        // One at a time: every dry run is a rolled-back write on the same group.
        const previewAll = async (): Promise<{ warnings: WarningTO[] }> => {
            const answers: { warnings: WarningTO[] }[] = [];
            if (writeGroup) answers.push(await remember(() => previewModifierGroupUpdate(stored.id, request)));
            for (const price of prices) {
                answers.push(await remember(() => previewModifierOptionUpdate(price.option.id, price.request), price.option.name));
            }
            answers.push(...(await previewSwitches(switches)));
            const warnings = distinctWarnings(answers);
            warnings.forEach(warning => accepted.add(warning.message));
            return { warnings };
        };
        const writeGroupAndPrices = async (): Promise<GroupSaveResult> => {
            if (writeGroup) written.group = await remember(() => updateModifierGroup(stored.id, request));
            for (const price of prices) {
                written.options.push(await remember(() => updateModifierOption(price.option.id, price.request), price.option.name));
            }
            return written;
        };
        // The first dry run judged the switches against the old rule. With the new one stored, ask again if that changes the answer.
        const previewAgain = async (): Promise<{ warnings: WarningTO[] }> => {
            if (!writeGroup) return { warnings: [] };
            const warnings = distinctWarnings(await previewSwitches(switches));
            return { warnings: warnings.filter(warning => !accepted.has(warning.message)) };
        };
        const writeSwitches = async (): Promise<GroupSaveResult> => {
            for (const change of switches) {
                const result = await remember(() => saveStaffOptionAvailability(change), switchNames(change));
                for (const { optionId } of change.options) {
                    const before = written.options.find(option => option.id === optionId) ?? options.find(option => option.id === optionId);
                    if (before === undefined) continue;
                    written.options = [...written.options.filter(option => option.id !== optionId), withSwitchWritten(before, change)];
                }
                for (const effect of result.requiredGroups) {
                    notify({ kind: "message", severity: "warning", text: requiredGroupSentence(effect, (key, values) => tKeeta(key, values)) });
                }
            }
            return written;
        };

        let done = await warnConfirm.run(previewAll, writeGroupAndPrices);
        if (done !== null && switches.length > 0) done = await switchConfirm.run(previewAgain, writeSwitches);
        if (done !== null) return { ...written, complete: true };
        if (mounted.current) adoptWritten(written);
        return written.group !== null || written.options.length > 0 ? written : null;
    };

    /** Checks the form and marks it as being saved; false when there is a mistake to show. */
    const beginSave = (): boolean => {
        if (submitting || reordering.current || readOnly || status !== "ready") return false;
        setAttempted(true);
        if (hasGroupErrors(errors) || optionErrors) return false;
        setSubmitting(true);
        setError(null);
        setNameServerError(null);
        failure.current = null;
        return true;
    };

    /** Null when the server refused it, which the sheet then shows. */
    const createGroup = async (): Promise<ModifierGroupTO | null> => {
        try {
            return await createModifierGroup(toGroupRequest(draft, "CHOICE"));
        } catch (problem) {
            if (!mounted.current) return null;
            showFailure(problem);
            setSubmitting(false);
            return null;
        }
    };

    const createAndStay = async (): Promise<boolean> => {
        if (group !== null || !beginSave()) return false;
        const created = await createGroup();
        if (created === null) return false;
        list.patch(summaryOf(created));
        if (!mounted.current) return false;
        setGroup(created);
        setOptions(liveFirst(created.options));
        setDraft(draftFromGroup(created));
        matchedTargets.current = null;
        setAttempted(false);
        setSubmitting(false);
        return true;
    };

    const submit = async (): Promise<void> => {
        if (!beginSave()) return;
        if (group === null) {
            const created = await createGroup();
            if (created !== null) finish(created, "created");
            return;
        }
        const result = await saveChanges(group);
        if (!mounted.current) return;
        if (result === null || !result.complete) {
            // Cancelled at a warning, or refused: what was not written stays in the draft.
            const refused = failure.current;
            if (result !== null) {
                const reason = refused === null ? t("modifierGroups.sheet.notConfirmed") : describeError(refused.problem, requestFailed.current);
                setError(t("modifierGroups.sheet.partlySaved", { error: reason }));
            } else if (refused !== null) {
                if (refused.ofGroup) showFailure(refused.problem);
                else setError(describeError(refused.problem, requestFailed.current));
            }
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        finish(result.group ?? { ...group, warnings: [] }, "saved");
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
        optionEdits,
        setOptionPrice,
        setOptionAvailable,
        optionErrors,
        dirty,
        submitting,
        reorderPending,
        error,
        nameServerError,
        submit,
        createAndStay,
        warnConfirm,
        switchConfirm,
        confirming,
        archiveWarnings,
        askArchive,
        askRestore,
        cancelConfirm,
        confirmAction,
        actionError,
    };
}
