import * as React from "react";
import { useTranslation } from "react-i18next";
import { PhotoUploadField } from "../../_shared/components/PhotoUploadField";
import type { MenuPhotoTO } from "../types";
import type { PhotoPreview } from "../utils/photoDraft";

interface MenuPhotoFieldProps {
    /** What customers will see after the save, and where it comes from. */
    preview: PhotoPreview;
    /** Rejects with the server's refusal of the file, which the field shows; resolves with the stored photo and its remarks. */
    onUpload: (file: File) => Promise<MenuPhotoTO>;
    /** Omitted: no Remove button (a built-in photo has nothing stored to remove). */
    onRemove?: () => void;
    disabled?: boolean;
    testId: string;
}

/** The shared photo field with the menu editor's wording. It never decides what it shows: the caller passes the preview. */
export function MenuPhotoField({ preview, onUpload, onRemove, disabled, testId }: MenuPhotoFieldProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <PhotoUploadField
            previewUrl={preview.url}
            sourceCaption={t(`photo.source.${preview.source}`)}
            labels={{
                upload: t("photo.upload"),
                replace: t("photo.replace"),
                remove: t("photo.remove"),
                alt: t("photo.alt"),
                hint: t("photo.hint"),
                requestFailed: t("common.requestFailed"),
            }}
            onUpload={onUpload}
            onRemove={onRemove}
            disabled={disabled}
            testId={testId}
        />
    );
}
