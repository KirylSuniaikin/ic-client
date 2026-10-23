import * as React from "react";
import { useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import { useTranslation } from "react-i18next";
import type { KeetaPhotoResultTO, KeetaProductPhoto, KeetaProductTO } from "../../types";
import { describeError } from "../../utils/keetaFormat";
import { KEETA_HAIRLINE, KEETA_PILL_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaOutcomeNotice } from "../KeetaOutcomeNotice";

type PhotoSource = "uploaded" | "inherited" | "removed" | "none";

interface KeetaPhotoFieldProps {
    /** What the product shows now; later changes are tracked here, from the answers to upload and remove. */
    initial: KeetaProductPhoto;
    onUpload: (file: File) => Promise<KeetaPhotoResultTO>;
    onRemove: () => Promise<KeetaProductTO>;
}

function sourceOf(photo: KeetaProductPhoto): PhotoSource {
    if (photo.pictureRemoved) return "removed";
    if (photo.pictureOverrideUrl !== null) return "uploaded";
    return photo.pictureUrl !== null ? "inherited" : "none";
}

/**
 * A product's photo: what it shows, where that comes from (uploaded to Keeta, inherited from the web
 * menu, or removed on purpose), and the upload and remove actions. Every answer is shown in words:
 * Keeta's refusal with its code and message, and a refusal before any upload with the server's message.
 */
export function KeetaPhotoField({ initial, onUpload, onRemove }: KeetaPhotoFieldProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [photo, setPhoto] = useState<KeetaProductPhoto>(initial);
    const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
    const [result, setResult] = useState<KeetaPhotoResultTO | null>(null);
    const [error, setError] = useState<string | null>(null);
    const source = sourceOf(photo);
    const hasPhoto = source === "uploaded" || source === "inherited";

    const upload = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
        const file = event.target.files?.[0];
        // Reset at once so choosing the same file again still fires a change event.
        event.target.value = "";
        if (!file) return;
        setBusy("upload");
        setError(null);
        setResult(null);
        try {
            const answer = await onUpload(file);
            setResult(answer);
            const stored = answer.outcome === "UPLOADED" || answer.outcome === "UNCHANGED" ? answer.pictureUrl : null;
            if (stored !== null) setPhoto({ pictureUrl: stored, pictureOverrideUrl: stored, pictureRemoved: false });
        } catch (failure) {
            setError(describeError(failure, t("common.requestFailed")));
        } finally {
            setBusy(null);
        }
    };

    const remove = async (): Promise<void> => {
        setBusy("remove");
        setError(null);
        setResult(null);
        try {
            const product = await onRemove();
            setPhoto({
                pictureUrl: product.pictureUrl,
                pictureOverrideUrl: product.pictureOverrideUrl,
                pictureRemoved: product.pictureRemoved,
            });
        } catch (failure) {
            setError(describeError(failure, t("common.requestFailed")));
        } finally {
            setBusy(null);
        }
    };

    return (
        <Box data-testid="keeta-photo-field">
            <Box sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
                {photo.pictureUrl !== null && source !== "removed" ? (
                    <Box
                        component="img"
                        src={photo.pictureUrl}
                        alt={t("catalog.photo.alt")}
                        data-testid="keeta-photo-thumb"
                        sx={{ width: 96, height: 72, objectFit: "cover", borderRadius: 2, border: `1px solid ${KEETA_HAIRLINE}` }}
                    />
                ) : (
                    <Box
                        data-testid="keeta-photo-placeholder"
                        sx={{ width: 96, height: 72, borderRadius: 2, border: `1px dashed ${KEETA_HAIRLINE}`, display: "grid", placeItems: "center", color: KEETA_TEXT_MUTED }}
                    >
                        <ImageRoundedIcon />
                    </Box>
                )}
                <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ color: KEETA_TEXT, fontWeight: 600 }} data-testid="keeta-photo-source">
                        {t(`catalog.photo.source.${source}`)}
                    </Typography>
                    <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block" }}>
                        {t("catalog.photo.hint")}
                    </Typography>
                </Box>
            </Box>

            <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                data-testid="keeta-photo-input"
                onChange={event => void upload(event)}
            />
            <Box sx={{ display: "flex", gap: 1, mt: 1.5, flexWrap: "wrap" }}>
                <Button
                    variant="outlined"
                    onClick={() => inputRef.current?.click()}
                    disabled={busy !== null}
                    startIcon={busy === "upload" ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={KEETA_PILL_BUTTON_SX}
                    data-testid="keeta-photo-upload"
                >
                    {hasPhoto ? t("catalog.photo.replace") : t("catalog.photo.upload")}
                </Button>
                {hasPhoto && (
                    <Button
                        color="error"
                        onClick={() => void remove()}
                        disabled={busy !== null}
                        startIcon={busy === "remove" ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={KEETA_PILL_BUTTON_SX}
                        data-testid="keeta-photo-remove"
                    >
                        {t("catalog.photo.remove")}
                    </Button>
                )}
            </Box>

            {error && (
                <Alert severity="error" sx={{ mt: 1.5 }} data-testid="keeta-photo-error">
                    {error}
                </Alert>
            )}
            {result && (
                <Box sx={{ display: "grid", gap: 1, mt: 1.5 }}>
                    <KeetaOutcomeNotice
                        outcome={result.outcome}
                        keetaCode={result.keetaCode}
                        keetaMessage={result.keetaMessage}
                        testId="keeta-photo-result"
                    />
                    {result.warnings.length > 0 && (
                        <Alert severity="warning" data-testid="keeta-photo-warnings">
                            {result.warnings.map(warning => (
                                <Typography key={warning} variant="body2">{warning}</Typography>
                            ))}
                        </Alert>
                    )}
                </Box>
            )}
        </Box>
    );
}
