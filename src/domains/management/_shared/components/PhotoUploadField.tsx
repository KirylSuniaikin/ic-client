import * as React from "react";
import { useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import InfoHint from "../../statistics/components/business/InfoHint";
import { describeError } from "../utils/requestText";
import { ADMIN_HAIRLINE, ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "./adminStyles";

export interface PhotoUploadFieldLabels {
    /** The button while there is no preview. */
    upload: string;
    /** The button while there is a preview. */
    replace: string;
    remove: string;
    /** Undoes the background removal of the photo just uploaded. */
    useOriginal: string;
    /** The thumbnail's alt text. */
    alt: string;
    /** What the ⓘ beside the source caption says. */
    hint?: string;
    /** Shown for a failure that carries no message of its own. */
    requestFailed: string;
}

export interface PhotoUploadResult {
    /** Remarks on a photo the server accepted, such as "smaller than 600×450"; shown together as one warning. */
    warnings: readonly string[];
    /** The stored photo's address, by which the field knows that its preview still is this upload. */
    url?: string;
    backgroundRemoved?: boolean;
}

export interface PhotoUploadFieldProps {
    /** What the thumbnail shows; null shows the placeholder. */
    previewUrl: string | null;
    /** Where the shown photo comes from, worded by the caller. */
    sourceCaption: string;
    labels: PhotoUploadFieldLabels;
    onUpload: (file: File, keepBackground: boolean) => Promise<PhotoUploadResult>;
    /** Omitted: no remove button. */
    onRemove?: () => Promise<void> | void;
    disabled?: boolean;
    testId: string;
}

type Busy = "upload" | "original" | "remove";

/** An upload whose background was cut away, with the file as chosen. */
interface CutPhoto {
    url: string;
    original: File;
}

/**
 * A photo's thumbnail, where it comes from, and the Upload (or Replace) and Remove actions. The field never
 * decides what it shows: once an upload or a remove has landed, the caller passes the new `previewUrl` and
 * `sourceCaption`. It makes no size check; the server judges the file and the field shows its answer.
 */
export function PhotoUploadField({
    previewUrl,
    sourceCaption,
    labels,
    onUpload,
    onRemove,
    disabled,
    testId,
}: PhotoUploadFieldProps): React.JSX.Element {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [busy, setBusy] = useState<Busy | null>(null);
    const [warnings, setWarnings] = useState<readonly string[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [cutPhoto, setCutPhoto] = useState<CutPhoto | null>(null);
    const hasPreview = previewUrl !== null;
    const locked = disabled === true || busy !== null;

    const runAction = async (kind: Busy, action: () => Promise<void> | void): Promise<void> => {
        setBusy(kind);
        setError(null);
        setWarnings([]);
        try {
            await action();
        } catch (failure) {
            setError(describeError(failure, labels.requestFailed));
        } finally {
            setBusy(null);
        }
    };

    const upload = (file: File, keepBackground: boolean): Promise<void> =>
        runAction(keepBackground ? "original" : "upload", async () => {
            const result = await onUpload(file, keepBackground);
            setWarnings(result.warnings);
            setCutPhoto(result.backgroundRemoved === true && result.url !== undefined ? { url: result.url, original: file } : null);
        });

    const chooseFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const file = event.target.files?.[0];
        // Reset at once so choosing the same file again still fires a change event.
        event.target.value = "";
        if (!file) return;
        void upload(file, false);
    };

    return (
        <Box data-testid={testId}>
            <Box sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
                {hasPreview ? (
                    <Box
                        component="img"
                        src={previewUrl}
                        alt={labels.alt}
                        data-testid={`${testId}-thumb`}
                        sx={{ width: 112, height: 112, objectFit: "contain", bgcolor: "#fff", borderRadius: 2, border: `1px solid ${ADMIN_HAIRLINE}` }}
                    />
                ) : (
                    <Box
                        data-testid={`${testId}-placeholder`}
                        sx={{ width: 112, height: 112, borderRadius: 2, border: `1px dashed ${ADMIN_HAIRLINE}`, display: "grid", placeItems: "center", color: ADMIN_TEXT_MUTED }}
                    >
                        <ImageRoundedIcon />
                    </Box>
                )}
                <Box sx={{ minWidth: 0, display: "flex", alignItems: "center", gap: 0.5 }}>
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT, fontWeight: 600 }} data-testid={`${testId}-source`}>
                        {sourceCaption}
                    </Typography>
                    {labels.hint && (
                        <Box component="span" sx={{ display: "inline-flex" }} data-testid={`${testId}-hint`}>
                            <InfoHint text={labels.hint} label={labels.alt} />
                        </Box>
                    )}
                </Box>
            </Box>

            <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                data-testid={`${testId}-input`}
                onChange={chooseFile}
            />
            <Box sx={{ display: "flex", gap: 1, mt: 1.5, flexWrap: "wrap" }}>
                <Button
                    variant="outlined"
                    onClick={() => inputRef.current?.click()}
                    disabled={locked}
                    startIcon={busy === "upload" ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={ADMIN_PILL_BUTTON_SX}
                    data-testid={`${testId}-upload`}
                >
                    {hasPreview ? labels.replace : labels.upload}
                </Button>
                {cutPhoto !== null && cutPhoto.url === previewUrl && (
                    <Button
                        variant="outlined"
                        onClick={() => void upload(cutPhoto.original, true)}
                        disabled={locked}
                        startIcon={busy === "original" ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={ADMIN_PILL_BUTTON_SX}
                        data-testid={`${testId}-original`}
                    >
                        {labels.useOriginal}
                    </Button>
                )}
                {onRemove && hasPreview && (
                    <Button
                        color="error"
                        onClick={() => void runAction("remove", onRemove)}
                        disabled={locked}
                        startIcon={busy === "remove" ? <CircularProgress size={16} color="inherit" /> : <DeleteOutlineRoundedIcon fontSize="small" />}
                        sx={ADMIN_PILL_BUTTON_SX}
                        data-testid={`${testId}-remove`}
                    >
                        {labels.remove}
                    </Button>
                )}
            </Box>

            {error && (
                <Alert severity="error" sx={{ mt: 1.5 }} data-testid={`${testId}-error`}>
                    {error}
                </Alert>
            )}
            {warnings.length > 0 && (
                <Alert severity="warning" sx={{ mt: 1.5 }} data-testid={`${testId}-warnings`}>
                    {warnings.map((warning, index) => (
                        // The server may repeat a remark, so the text alone is not a unique key.
                        <Typography key={`${index}-${warning}`} variant="body2">
                            {warning}
                        </Typography>
                    ))}
                </Alert>
            )}
        </Box>
    );
}
