import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { describeError } from "../../_shared/utils/requestText";
import { hasErrorCode } from "../types";
import type { ExtraGroupTO, MenuPhotoTO, MenuSize } from "../types";
import {
    draftFromExtra,
    emptyExtraDraft,
    extraErrors,
    hasExtraErrors,
    isAddonRenamed,
    toExtraRequest,
} from "../utils/addonDraft";
import type { AddonAction, ExtraDraft, ExtraDraftErrors } from "../utils/addonDraft";
import { CLEARED_PHOTO, addonPhotoPreview, uploadedPhoto } from "../utils/photoDraft";
import type { PhotoPreview } from "../utils/photoDraft";
import type { UseAddonsResult } from "./useAddons";

type ExtraActions = Pick<UseAddonsResult, "saveExtra" | "archiveExtra" | "restoreExtra" | "uploadPhoto">;

export interface UseExtraFormResult {
    draft: ExtraDraft;
    setField: (key: "name" | "nameAr", value: string) => void;
    setSizeField: (size: MenuSize, field: "price" | "keetaPrice", value: string) => void;
    setOffered: (size: MenuSize, offered: boolean) => void;
    errors: ExtraDraftErrors;
    /** Save was pressed: from then on a missing figure shows too (a malformed one shows from the first keystroke). */
    attempted: boolean;
    /** The stored name has been changed, which past orders and receipts will show. */
    renamed: boolean;
    creating: boolean;
    /** The extra is archived: nothing can be edited until it is restored. */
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

interface ExtraFormOptions {
    /** The extra being edited, as the list holds it; null for a new one. */
    extra: ExtraGroupTO | null;
    addons: ExtraActions;
    /** Called once the extra is saved or archived and the sheet can close. */
    onDone: () => void;
}

/**
 * The extra sheet's state and operations. Validation runs on Save (D3): a click with errors sends nothing. A
 * save and an archive close the sheet; a restore keeps it open on the extra the server answered with.
 */
export function useExtraForm({ extra, addons, onDone }: ExtraFormOptions): UseExtraFormResult {
    const { t } = useTranslation("menuAdmin");
    const requestFailed = t("common.requestFailed");
    const { saveExtra, archiveExtra, restoreExtra, uploadPhoto: uploadMenuPhoto } = addons;
    // The extra the form stands on: the one it opened with, then the server's answer to a restore.
    const [stored, setStored] = useState<ExtraGroupTO | null>(extra);
    const [draft, setDraft] = useState<ExtraDraft>(() => (extra === null ? emptyExtraDraft() : draftFromExtra(extra)));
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
    const errors = useMemo(() => extraErrors(draft, creating), [draft, creating]);
    const renamed = isAddonRenamed(draft.name, stored?.name ?? null);
    const photo = useMemo(() => addonPhotoPreview(stored?.photo ?? null, draft.photo), [stored, draft.photo]);

    const setField = useCallback((key: "name" | "nameAr", value: string): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
        // A new name has not been refused yet.
        if (key === "name") setNameServerError(null);
    }, []);

    const setSizeField = useCallback((size: MenuSize, field: "price" | "keetaPrice", value: string): void => {
        setDraft(prev => ({
            ...prev,
            sizes: prev.sizes.map(row => {
                if (row.size !== size) return row;
                return field === "price" ? { ...row, price: value } : { ...row, keetaPrice: value };
            }),
        }));
    }, []);

    const setOffered = useCallback((size: MenuSize, offered: boolean): void => {
        setDraft(prev => ({ ...prev, sizes: prev.sizes.map(row => (row.size === size ? { ...row, available: offered } : row)) }));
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
        if (hasExtraErrors(errors)) return;
        setSubmitting(true);
        setError(null);
        setNameServerError(null);
        try {
            await saveExtra(stored?.groupId ?? null, toExtraRequest(draft));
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
        let restored: ExtraGroupTO | null = null;
        try {
            if (confirming === "archive") await archiveExtra(stored.groupId);
            else restored = await restoreExtra(stored.groupId);
        } catch (failure) {
            if (!mounted.current) return;
            setActionError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        if (restored === null) {
            // `submitting` stays on: an archived extra has left the menu and the sheet is closing.
            onDone();
            return;
        }
        if (!mounted.current) return;
        setStored(restored);
        setDraft(draftFromExtra(restored));
        setAttempted(false);
        setError(null);
        setNameServerError(null);
        setConfirming(null);
        setSubmitting(false);
    };

    return {
        draft,
        setField,
        setSizeField,
        setOffered,
        errors,
        attempted,
        renamed,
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
