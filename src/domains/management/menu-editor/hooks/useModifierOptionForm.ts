import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    archiveModifierOption,
    createModifierOption,
    previewModifierOptionArchive,
    previewModifierOptionUpdate,
    restoreModifierOption,
    updateModifierOption,
    uploadModifierPhoto,
} from "../../../../shared/api/modifierGroups";
import { previewStaffOptionAvailability, saveStaffOptionAvailability } from "../../../../shared/api/staffModifiers";
import { describeError } from "../../_shared/utils/requestText";
import type { StaffOptionAvailabilityRequest } from "../../config/modifierAvailabilityTypes";
import { useMenuNotice } from "../context/MenuNoticeContext";
import type { ModifierOptionTO, ModifierTargetIngredientTO } from "../modifierGroupTypes";
import { hasErrorCode } from "../types";
import type { ItemSize, MenuPhotoTO, WarningTO } from "../types";
import { draftFromOption, emptyOptionDraft, hasOptionErrors, newRecipeLine, optionErrors, toOptionRequest } from "../utils/modifierOptionDraft";
import type { OptionAction, OptionDraft, OptionDraftErrors, OptionGroupContext } from "../utils/modifierOptionDraft";
import { allBranchesOn, branchDrafts, distinctWarnings, planBranchWrites, requiredGroupSentence, setEveryBranch, settleBranches } from "../utils/optionBranchPlan";
import type { BranchSwitchDraft, BranchWriteStep } from "../utils/optionBranchPlan";
import { withInlinePrice } from "../utils/optionInlineEdits";
import type { OptionInlineEdit } from "../utils/optionInlineEdits";
import { CLEARED_PHOTO, addonPhotoPreview, uploadedPhoto } from "../utils/photoDraft";
import type { PhotoPreview } from "../utils/photoDraft";
import { useDryRunConfirm } from "./useDryRunConfirm";
import type { DryRunConfirmState } from "./useDryRunConfirm";

export type OptionFormText = "name" | "nameAr";
export type OptionFormFlag = "isNew" | "isDefault";
export type OptionPriceField = "price" | "keetaPrice";

export interface UseModifierOptionFormResult {
    draft: OptionDraft;
    setText: (key: OptionFormText, value: string) => void;
    setFlag: (key: OptionFormFlag, value: boolean) => void;
    setPriceField: (size: ItemSize, field: OptionPriceField, value: string) => void;
    setOffered: (size: ItemSize, offered: boolean) => void;
    addRecipeLine: (ingredient: ModifierTargetIngredientTO) => void;
    setRecipeAmount: (componentId: number, size: ItemSize, value: string) => void;
    removeRecipeLine: (componentId: number) => void;
    /** One switch per branch; empty for a new option, which starts on everywhere. */
    branches: BranchSwitchDraft[];
    /** On when every branch is. */
    allBranches: boolean;
    setBranchAvailable: (branchId: string, available: boolean) => void;
    setAllBranches: (available: boolean) => void;
    /** The option was saved but a branch switch was refused; the staged switches stay. */
    branchError: string | null;
    errors: OptionDraftErrors;
    /** Save was pressed: from then on a missing figure or name shows too. */
    attempted: boolean;
    /** Something is not saved yet, so closing asks first. */
    dirty: boolean;
    creating: boolean;
    /** The option is archived: nothing can be edited until it is restored. */
    readOnly: boolean;
    photo: PhotoPreview;
    /** Rejects with the server's refusal, which the photo field shows; the draft photo stays as it was. */
    uploadPhoto: (file: File, keepBackground: boolean) => Promise<MenuPhotoTO>;
    removePhoto: () => void;
    submitting: boolean;
    /** The server's refusal of the save, other than a taken name. */
    error: string | null;
    /** NAME_TAKEN, for the name field. */
    nameServerError: string | null;
    submit: () => Promise<void>;
    /** The warning confirm of an update. */
    warnConfirm: DryRunConfirmState<WriteResult>;
    confirming: OptionAction | null;
    /** The server's warning sentences for the archive, shown in the confirm message. */
    archiveWarnings: string[];
    askArchive: () => Promise<void>;
    askRestore: () => void;
    cancelConfirm: () => void;
    confirmAction: () => Promise<void>;
    /** The server's refusal of the archive or the restore, kept on the confirm sheet. */
    actionError: string | null;
}

/** What an update left behind: the option as the server holds it now, and whether every write went through. */
interface WriteResult {
    option: ModifierOptionTO;
    complete: boolean;
}

/** The option with the switches the server holds now, for the group sheet's list. */
function withStoredBranches(option: ModifierOptionTO, drafts: readonly BranchSwitchDraft[]): ModifierOptionTO {
    if (drafts.length === 0) return option;
    return {
        ...option,
        branches: option.branches.map(branch => {
            const draft = drafts.find(candidate => candidate.branchId === branch.branchId);
            return draft === undefined ? branch : { ...branch, available: draft.stored };
        }),
    };
}

function stepRequest(optionId: number, step: BranchWriteStep): StaffOptionAvailabilityRequest {
    return { branchId: step.branchId, allBranches: step.allBranches, options: [{ optionId, available: step.available }] };
}

function draftKey(draft: OptionDraft, branches: readonly BranchSwitchDraft[]): string {
    return JSON.stringify([draft, branches.map(branch => branch.available)]);
}

interface OptionFormOptions {
    groupId: number;
    /** The option as the list holds it; null for a new one. */
    option: ModifierOptionTO | null;
    context: OptionGroupContext;
    /** The price and switch changed in the group's list and not saved yet; the sheet starts from them. */
    edit?: OptionInlineEdit;
    /** Called with the server's answer to every write, before the sheet closes. */
    onSaved: (option: ModifierOptionTO) => void;
    /** Called once the option is saved, archived or restored and the sheet can close. */
    onDone: () => void;
}

/**
 * The Option sheet's state and operations. Validation runs on Save: a click with errors sends nothing. A new option is
 * created straight away; an update is previewed first (`?dryRun=true`) and asks before it goes ahead when the server
 * warns. A save, an archive and a restore close the sheet.
 */
export function useModifierOptionForm({ groupId, option, context, edit, onSaved, onDone }: OptionFormOptions): UseModifierOptionFormResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const { t: tKeeta } = useTranslation("keetaAdmin");
    const notify = useMenuNotice();
    const creating = option === null;
    // The option as the server holds it: the one the form opened with, until a write that left the sheet open (a branch
    // switch refused after the option itself was saved) moves it on.
    const [stored, setStored] = useState<ModifierOptionTO | null>(option);
    const readOnly = stored !== null && stored.archived;
    const [draft, setDraft] = useState<OptionDraft>(() => (stored === null ? emptyOptionDraft(context.pricing) : withInlinePrice(draftFromOption(stored), edit)));
    const [branches, setBranches] = useState<BranchSwitchDraft[]>(() =>
        edit?.available === undefined ? branchDrafts(option) : setEveryBranch(branchDrafts(option), edit.available)
    );
    // What closing loses nothing of: the draft as it opened, or as the last partial save left it.
    const [baseline, setBaseline] = useState<string>(() => draftKey(draft, branches));
    const [branchError, setBranchError] = useState<string | null>(null);
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [nameServerError, setNameServerError] = useState<string | null>(null);
    const [confirming, setConfirming] = useState<OptionAction | null>(null);
    const [archiveWarnings, setArchiveWarnings] = useState<string[]>([]);
    const [actionError, setActionError] = useState<string | null>(null);
    const warnConfirm = useDryRunConfirm<WriteResult>();
    const mounted = useRef(true);
    // The refusal of the newest preview or commit, kept with its code: the confirm hook only keeps the text.
    const failure = useRef<unknown>(null);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const errors = useMemo(() => optionErrors(draft, context), [draft, context]);
    // A SYSTEM option and an archived one have no switches; a new one starts on everywhere.
    const branchesEditable = !creating && !readOnly && context.kind !== "SYSTEM";
    const photo = useMemo(() => addonPhotoPreview(stored?.photo ?? null, draft.photo), [stored, draft.photo]);

    const setText = useCallback((key: OptionFormText, value: string): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
        // A new name has not been refused yet.
        if (key === "name") setNameServerError(null);
    }, []);

    const setFlag = useCallback((key: OptionFormFlag, value: boolean): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
    }, []);

    const setPriceField = useCallback((size: ItemSize, field: OptionPriceField, value: string): void => {
        setDraft(prev => ({ ...prev, prices: prev.prices.map(row => (row.size === size ? { ...row, [field]: value } : row)) }));
    }, []);

    const setOffered = useCallback((size: ItemSize, offered: boolean): void => {
        setDraft(prev => ({ ...prev, prices: prev.prices.map(row => (row.size === size ? { ...row, offered } : row)) }));
    }, []);

    const pricing = context.pricing;
    const addRecipeLine = useCallback(
        (ingredient: ModifierTargetIngredientTO): void => {
            setDraft(prev =>
                prev.recipe.some(line => line.componentId === ingredient.id) ? prev : { ...prev, recipe: [...prev.recipe, newRecipeLine(ingredient, pricing)] }
            );
        },
        [pricing]
    );

    const setRecipeAmount = useCallback((componentId: number, size: ItemSize, value: string): void => {
        setDraft(prev => ({
            ...prev,
            recipe: prev.recipe.map(line => {
                if (line.componentId !== componentId) return line;
                const present = line.amounts.some(amount => amount.size === size);
                const amounts = present
                    ? line.amounts.map(amount => (amount.size === size ? { ...amount, amount: value } : amount))
                    : [...line.amounts, { size, amount: value }];
                return { ...line, amounts };
            }),
        }));
    }, []);

    const removeRecipeLine = useCallback((componentId: number): void => {
        setDraft(prev => ({ ...prev, recipe: prev.recipe.filter(line => line.componentId !== componentId) }));
    }, []);

    const setBranchAvailable = useCallback((branchId: string, available: boolean): void => {
        setBranches(prev => prev.map(branch => (branch.branchId === branchId ? { ...branch, available } : branch)));
    }, []);

    const setAllBranches = useCallback((available: boolean): void => {
        setBranches(prev => setEveryBranch(prev, available));
    }, []);

    const uploadPhoto = useCallback(async (file: File, keepBackground: boolean): Promise<MenuPhotoTO> => {
        const uploaded = await uploadModifierPhoto(file, keepBackground);
        if (mounted.current) setDraft(prev => ({ ...prev, photo: uploadedPhoto(uploaded) }));
        return uploaded;
    }, []);

    const removePhoto = useCallback((): void => {
        setDraft(prev => ({ ...prev, photo: CLEARED_PHOTO }));
    }, []);

    const showFailure = (problem: unknown): void => {
        if (hasErrorCode(problem, "NAME_TAKEN")) setNameServerError(describeError(problem, requestFailed.current));
        else setError(describeError(problem, requestFailed.current));
    };

    const finish = (saved: ModifierOptionTO, kind: "created" | "saved" | "archived" | "restored"): void => {
        onSaved(saved);
        notify({ kind, name: saved.name, warnings: [] });
        onDone();
    };

    const submit = async (): Promise<void> => {
        if (submitting || readOnly) return;
        setAttempted(true);
        if (hasOptionErrors(errors)) return;
        setSubmitting(true);
        setError(null);
        setNameServerError(null);
        setBranchError(null);
        failure.current = null;
        const request = toOptionRequest(draft);
        let saved: ModifierOptionTO | null;
        if (stored === null) {
            try {
                saved = await createModifierOption(groupId, request);
            } catch (problem) {
                if (!mounted.current) return;
                showFailure(problem);
                setSubmitting(false);
                return;
            }
        } else {
            // Keeps the refusal with its code, whether it came from the preview or the commit.
            const remember = async <T>(call: () => Promise<T>): Promise<T> => {
                try {
                    return await call();
                } catch (problem) {
                    failure.current = problem;
                    throw problem;
                }
            };
            const steps = branchesEditable ? planBranchWrites(branches) : [];
            const optionChanged = JSON.stringify(request) !== JSON.stringify(toOptionRequest(draftFromOption(stored)));
            // Nothing to write at all still saves the option, as it always did.
            const writeOption = optionChanged || steps.length === 0;
            const optionId = stored.id;

            const preview = async (): Promise<{ warnings: WarningTO[] }> => {
                const calls: Promise<{ warnings: WarningTO[] }>[] = steps.map(step => previewStaffOptionAvailability(stepRequest(optionId, step)));
                if (writeOption) calls.unshift(previewModifierOptionUpdate(optionId, request));
                return { warnings: distinctWarnings(await Promise.all(calls)) };
            };

            const commit = async (): Promise<WriteResult> => {
                const option = writeOption ? await updateModifierOption(optionId, request) : stored;
                let settled = branches;
                for (const step of steps) {
                    try {
                        const result = await saveStaffOptionAvailability(stepRequest(optionId, step));
                        settled = settleBranches(settled, step);
                        for (const effect of result.requiredGroups) {
                            notify({ kind: "message", severity: "warning", text: requiredGroupSentence(effect, (key, values) => tKeeta(key, values)) });
                        }
                    } catch (problem) {
                        // The option itself is saved: the form moves on to it and keeps what is still to be written.
                        if (mounted.current) {
                            const adopted = withStoredBranches(option, settled);
                            setStored(adopted);
                            setBranches(settled);
                            if (writeOption) setDraft(draftFromOption(adopted));
                            setBaseline(draftKey(draftFromOption(adopted), branchDrafts(adopted)));
                            setBranchError(t("modifierGroups.option.branchSaveFailed", { error: describeError(problem, requestFailed.current) }));
                            onSaved(adopted);
                        }
                        return { option, complete: false };
                    }
                }
                return { option: withStoredBranches(option, settled), complete: true };
            };

            const written = await warnConfirm.run(
                () => remember(preview),
                () => remember(commit)
            );
            if (!mounted.current) return;
            if (written === null) {
                // Cancelled at the warning, or refused: either way the draft stays.
                if (failure.current !== null) showFailure(failure.current);
                setSubmitting(false);
                return;
            }
            if (!written.complete) {
                setSubmitting(false);
                return;
            }
            saved = written.option;
        }
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        finish(saved, creating ? "created" : "saved");
    };

    const askArchive = async (): Promise<void> => {
        if (stored === null || submitting) return;
        setSubmitting(true);
        setActionError(null);
        setArchiveWarnings([]);
        try {
            const preview = await previewModifierOptionArchive(stored.id);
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
        setActionError(null);
        setConfirming("restore");
    };

    const cancelConfirm = (): void => {
        setConfirming(null);
        setActionError(null);
    };

    const confirmAction = async (): Promise<void> => {
        if (confirming === null || stored === null || submitting) return;
        setSubmitting(true);
        setActionError(null);
        let answer: ModifierOptionTO;
        try {
            answer = confirming === "archive" ? await archiveModifierOption(stored.id) : await restoreModifierOption(stored.id);
        } catch (problem) {
            if (!mounted.current) return;
            setActionError(describeError(problem, requestFailed.current));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the sheet is closing, and a second click would repeat the write.
        finish(answer, confirming === "archive" ? "archived" : "restored");
    };

    return {
        draft,
        setText,
        setFlag,
        setPriceField,
        setOffered,
        addRecipeLine,
        setRecipeAmount,
        removeRecipeLine,
        branches,
        allBranches: allBranchesOn(branches),
        setBranchAvailable,
        setAllBranches,
        branchError,
        errors,
        attempted,
        dirty: !readOnly && draftKey(draft, branches) !== baseline,
        creating,
        readOnly,
        photo,
        uploadPhoto,
        removePhoto,
        submitting,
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
