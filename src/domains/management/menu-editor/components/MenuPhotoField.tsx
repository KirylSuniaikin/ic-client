import * as React from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../_shared/components/ConfirmSheet";
import { PhotoUploadField } from "../../_shared/components/PhotoUploadField";
import type { MenuPhotoTO } from "../types";
import type { PhotoPreview } from "../utils/photoDraft";

interface MenuPhotoFieldProps {
    /** What customers will see after the save, and where it comes from. */
    preview: PhotoPreview;
    /** Rejects with the server's refusal of the file, which the field shows; resolves with the stored photo and its remarks. */
    onUpload: (file: File, keepBackground: boolean) => Promise<MenuPhotoTO>;
    /** Omitted: no Delete button (nothing is stored to delete). Called only once the owner confirms. */
    onRemove?: () => void;
    disabled?: boolean;
    testId: string;
}

/** The shared photo field with the menu editor's wording. It never decides what it shows: the caller passes the preview. */
export function MenuPhotoField({ preview, onUpload, onRemove, disabled, testId }: MenuPhotoFieldProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [confirmOpen, setConfirmOpen] = useState(false);

    const confirmDelete = (): void => {
        onRemove?.();
        setConfirmOpen(false);
    };

    return (
        <>
            <PhotoUploadField
                previewUrl={preview.url}
                sourceCaption={t(`photo.source.${preview.source}`)}
                labels={{
                    upload: t("photo.upload"),
                    replace: t("photo.replace"),
                    remove: t("photo.remove"),
                    useOriginal: t("photo.useOriginal"),
                    alt: t("photo.alt"),
                    hint: t("photo.hint"),
                    requestFailed: t("common.requestFailed"),
                }}
                onUpload={onUpload}
                onRemove={onRemove ? () => setConfirmOpen(true) : undefined}
                disabled={disabled}
                testId={testId}
            />
            <ConfirmSheet
                open={confirmOpen}
                title={t("photo.deleteConfirm.title")}
                // S6: a stored link the bundled photo hides is still what Keeta is sent, so deleting it only changes Keeta.
                message={preview.source === "builtIn" ? t("photo.deleteConfirm.messageBuiltIn") : t("photo.deleteConfirm.message")}
                confirmLabel={t("photo.deleteConfirm.confirm")}
                cancelLabel={t("common.cancel")}
                busy={false}
                error={null}
                onConfirm={confirmDelete}
                onCancel={() => setConfirmOpen(false)}
                testId={`${testId}-delete-confirm`}
            />
        </>
    );
}
