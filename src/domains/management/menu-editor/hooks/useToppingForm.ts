import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { describeError } from "../../_shared/utils/requestText";
import { hasErrorCode } from "../types";
import type { MenuPhotoTO, ToppingTO } from "../types";
import {
    draftFromTopping,
    emptyToppingDraft,
    hasToppingErrors,
    toToppingRequest,
    toppingErrors,
} from "../utils/addonDraft";
import type { AddonAction, ToppingDraft, ToppingDraftErrors } from "../utils/addonDraft";
import { CLEARED_PHOTO, addonPhotoPreview, uploadedPhoto } from "../utils/photoDraft";
import type { PhotoPreview } from "../utils/photoDraft";
import type { UseAddonsResult } from "./useAddons";

type ToppingActions = Pick<UseAddonsResult, "saveTopping" | "archiveTopping" | "restoreTopping" | "uploadPhoto">;

export interface UseToppingFormResult {
    draft: ToppingDraft;
    setField: <K extends "name" | "nameAr" | "price" | "keetaPrice" | "available">(key: K, value: ToppingDraft[K]) => void;
    errors: ToppingDraftErrors;
    /** Save was pressed: from then on a missing figure shows too (a malformed one shows from the first keystroke). */
    attempted: boolean;
    creating: boolean;
    /** The drizzle is archived: nothing can be edited until it is restored. */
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
    confirming: AddonAction | null;
    askArchive: () => void;
    askRestore: () => void;
    cancelConfirm: () => void;
    confirmAction: () => Promise<void>;
    /** The server's refusal of the archive or the restore, kept on the confirm sheet. */
    actionError: string | null;
}

interface ToppingFormOptions {
    /** The drizzle being edited, as the list holds it; null for a new one. */
    topping: ToppingTO | null;
    addons: ToppingActions;
    /** Called once the drizzle is saved or archived and the sheet can close. */
    onDone: () => void;
}

/**
 * The drizzle sheet's state and operations, the extra sheet's with a single price. Validation runs on Save
 * (D3): a click with errors sends nothing. A save and an archive close the sheet; a restore keeps it open on
 * the drizzle the server answered with.
 */
export function useToppingForm({ topping, addons, onDone }: ToppingFormOptions): UseToppingFormResult {
    const { t } = useTranslation("menuAdmin");
    const requestFailed = t("common.requestFailed");
    const { saveTopping, archiveTopping, restoreTopping, uploadPhoto: uploadMenuPhoto } = addons;
    // The drizzle the form stands on: the one it opened with, then the server's answer to a restore.
    const [stored, setStored] = useState<ToppingTO | null>(topping);
    const [draft, setDraft] = useState<ToppingDraft>(() => (topping === null ? emptyToppingDraft() : draftFromTopping(topping)));
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [nameServerError, setNameServerError] = useState<string | null>(null);
    const [confirming, setConfirming] = useState<AddonAction | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const creating = stored === null;
    const readOnly = stored !== null && stored.archived;
    const errors = useMemo(() => toppingErrors(draft, creating), [draft, creating]);
    const photo = useMemo(() => addonPhotoPreview(stored?.photo ?? null, draft.photo), [stored, draft.photo]);

    const setField = useCallback(<K extends "name" | "nameAr" | "price" | "keetaPrice" | "available">(key: K, value: ToppingDraft[K]): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
        // A new name has not been refused yet.
        if (key === "name") setNameServerError(null);
    }, []);

    const uploadPhoto = useCallback(
        async (file: File): Promise<MenuPhotoTO> => {
            const uploaded = await uploadMenuPhoto(file);
            if (mounted.current) setDraft(prev => ({ ...prev, photo: uploadedPhoto(uploaded) }));
            return uploaded;
        },
        [uploadMenuPhoto]
    );

    const removePhoto = useCallback((): void => {
        setDraft(prev => ({ ...prev, photo: CLEARED_PHOTO }));
    }, []);

    const submit = async (): Promise<void> => {
        if (submitting || readOnly) return;
        setAttempted(true);
        if (hasToppingErrors(errors)) return;
        setSubmitting(true);
        setError(null);
        setNameServerError(null);
        try {
            await saveTopping(stored?.id ?? null, toToppingRequest(draft));
        } catch (failure) {
            if (!mounted.current) return;
            if (hasErrorCode(failure, "NAME_TAKEN")) setNameServerError(describeError(failure, requestFailed));
            else setError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        onDone();
    };

    const confirmAction = async (): Promise<void> => {
        if (confirming === null || stored === null || submitting) return;
        setSubmitting(true);
        setActionError(null);
        let restored: ToppingTO | null = null;
        try {
            if (confirming === "archive") await archiveTopping(stored.id);
            else restored = await restoreTopping(stored.id);
        } catch (failure) {
            if (!mounted.current) return;
            setActionError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        if (restored === null) {
            // `submitting` stays on: an archived drizzle has left the menu and the sheet is closing.
            onDone();
            return;
        }
        if (!mounted.current) return;
        setStored(restored);
        setDraft(draftFromTopping(restored));
        setAttempted(false);
        setError(null);
        setNameServerError(null);
        setConfirming(null);
        setSubmitting(false);
    };

    return {
        draft,
        setField,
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
        confirming,
        askArchive: () => {
            setActionError(null);
            setConfirming("archive");
        },
        askRestore: () => {
            setActionError(null);
            setConfirming("restore");
        },
        cancelConfirm: () => {
            setConfirming(null);
            setActionError(null);
        },
        confirmAction,
        actionError,
    };
}
