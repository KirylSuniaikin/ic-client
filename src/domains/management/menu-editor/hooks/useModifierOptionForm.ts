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
import { describeError } from "../../_shared/utils/requestText";
import { useMenuNotice } from "../context/MenuNoticeContext";
import type { ModifierOptionTO } from "../modifierGroupTypes";
import { hasErrorCode } from "../types";
import type { ItemSize, MenuPhotoTO } from "../types";
import { draftFromOption, emptyOptionDraft, hasOptionErrors, optionErrors, toOptionRequest } from "../utils/modifierOptionDraft";
import type { OptionAction, OptionDraft, OptionDraftErrors, OptionGroupContext } from "../utils/modifierOptionDraft";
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
    errors: OptionDraftErrors;
    /** Save was pressed: from then on a missing figure or name shows too. */
    attempted: boolean;
    creating: boolean;
    /** The option is archived: nothing can be edited until it is restored. */
    readOnly: boolean;
    photo: PhotoPreview;
    /** Rejects with the server's refusal, which the photo field shows; the draft photo stays as it was. */
    uploadPhoto: (file: File) => Promise<MenuPhotoTO>;
    removePhoto: () => void;
    submitting: boolean;
    /** The server's refusal of the save, other than a taken name. */
    error: string | null;
    /** NAME_TAKEN, for the name field. */
    nameServerError: string | null;
    submit: () => Promise<void>;
    /** The warning confirm of an update. */
    warnConfirm: DryRunConfirmState<ModifierOptionTO>;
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

interface OptionFormOptions {
    groupId: number;
    /** The option as the list holds it; null for a new one. */
    option: ModifierOptionTO | null;
    context: OptionGroupContext;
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
export function useModifierOptionForm({ groupId, option, context, onSaved, onDone }: OptionFormOptions): UseModifierOptionFormResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const notify = useMenuNotice();
    // The option the form was opened with: every write closes the sheet, so it never changes.
    const stored = option;
    const creating = stored === null;
    const readOnly = stored !== null && stored.archived;
    const [draft, setDraft] = useState<OptionDraft>(() => (stored === null ? emptyOptionDraft(context.pricing) : draftFromOption(stored)));
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [nameServerError, setNameServerError] = useState<string | null>(null);
    const [confirming, setConfirming] = useState<OptionAction | null>(null);
    const [archiveWarnings, setArchiveWarnings] = useState<string[]>([]);
    const [actionError, setActionError] = useState<string | null>(null);
    const warnConfirm = useDryRunConfirm<ModifierOptionTO>();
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

    const uploadPhoto = useCallback(async (file: File): Promise<MenuPhotoTO> => {
        const uploaded = await uploadModifierPhoto(file);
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
            saved = await warnConfirm.run(
                () => remember(() => previewModifierOptionUpdate(stored.id, request)),
                () => remember(() => updateModifierOption(stored.id, request))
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
        errors,
        attempted,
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
