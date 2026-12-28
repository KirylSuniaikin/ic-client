import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, LinearProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../management/_shared/components/adminStyles";
import ResponsiveSheet from "../../../management/_shared/components/ResponsiveSheet";
import InfoHint from "../../../management/statistics/components/business/InfoHint";
import type { LessonVideoUploadState } from "../hooks/useLessonVideoUpload";
import { useLearningEditor } from "../LearningEditorContext";
import { formatDuration } from "../../utils/lessonProgress";
import type { LearningLimitsTO, LessonEditTO, PlaybackTO } from "../../types";
import { ConfirmSheet } from "./ConfirmSheet";

const BYTES_PER_MB = 1_048_576;

interface LessonVideoSectionProps {
    /** The saved lesson; null while the lesson is new (no video yet). */
    lesson: LessonEditTO | null;
    limits: LearningLimitsTO;
    videoAvailable: boolean;
    state: LessonVideoUploadState;
    /** A published lesson whose only content is this video cannot lose it. */
    removeBlocked: boolean;
}

function PreviewSheet({ lessonId, onClose }: { lessonId: string; onClose: () => void }): React.JSX.Element {
    const { t } = useTranslation("learning");
    const { api } = useLearningEditor();
    const [playback, setPlayback] = useState<PlaybackTO | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let current = true;
        api.previewVideo(lessonId)
            .then((next) => {
                if (current) setPlayback(next);
            })
            .catch(() => {
                if (current) setFailed(true);
            });
        return () => {
            current = false;
        };
    }, [api, lessonId]);
    return (
        <ResponsiveSheet open onClose={onClose} title={t("editor.video.preview")} maxWidth={720}>
            {playback !== null && (
                <Box
                    component="video"
                    src={playback.url}
                    controls
                    playsInline
                    data-testid="editor-video-player"
                    sx={{ display: "block", width: "100%", bgcolor: "#000", borderRadius: 3, maxHeight: "60dvh" }}
                />
            )}
            {failed && <Alert severity="error">{t("editor.videoErrors.generic")}</Alert>}
        </ResponsiveSheet>
    );
}

export function LessonVideoSection({
    lesson,
    limits,
    videoAvailable,
    state,
    removeBlocked,
}: LessonVideoSectionProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const input = useRef<HTMLInputElement>(null);
    const [previewing, setPreviewing] = useState(false);
    const [confirmRemove, setConfirmRemove] = useState(false);
    const video = lesson?.video?.status === "READY" ? lesson.video : null;
    const disabled = lesson === null || !videoAvailable || state.busy;
    const uploading = state.phase !== "idle";

    const choose = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file !== undefined) void state.upload(file);
    };

    return (
        <Box data-testid="editor-video" sx={{ display: "grid", gap: 1.5 }}>
            {lesson !== null && !videoAvailable && (
                <Typography sx={{ color: ADMIN_TEXT_MUTED }}>{t("editor.library.videoOff")}</Typography>
            )}
            {video !== null && (
                <Typography data-testid="editor-video-details" sx={{ color: ADMIN_TEXT }}>
                    {[
                        formatDuration(video.durationSeconds),
                        t("editor.video.sizeMb", { size: (video.sizeBytes / BYTES_PER_MB).toFixed(1) }),
                        video.width !== null && video.height !== null ? `${video.width}×${video.height}` : null,
                    ]
                        .filter((part): part is string => part !== null)
                        .map((part, index) => (
                            // bdi keeps "1280×720" from being mirrored to "720×1280" in a right-to-left sentence
                            <React.Fragment key={part}>
                                {index > 0 && " · "}
                                <bdi>{part}</bdi>
                            </React.Fragment>
                        ))}
                </Typography>
            )}
            <input
                ref={input}
                type="file"
                accept="video/mp4,.mp4"
                hidden
                data-testid="editor-video-input"
                onChange={choose}
            />
            {uploading && (
                <Box data-testid="editor-video-progress" sx={{ display: "grid", gap: 0.5 }}>
                    {state.phase === "uploading" ? (
                        <>
                            <LinearProgress variant="determinate" value={state.percent} />
                            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                                {t("editor.video.uploading", { percent: state.percent })}
                            </Typography>
                        </>
                    ) : (
                        <>
                            <LinearProgress />
                            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                                {state.phase === "processing"
                                    ? t("editor.video.processing")
                                    : t("editor.video.checking")}
                            </Typography>
                        </>
                    )}
                    {state.phase === "uploading" && (
                        <Box>
                            <Button
                                color="inherit"
                                onClick={state.cancel}
                                sx={ADMIN_PILL_BUTTON_SX}
                                data-testid="editor-video-cancel"
                            >
                                {t("editor.video.cancel")}
                            </Button>
                        </Box>
                    )}
                </Box>
            )}
            {!uploading && (
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
                    {video !== null && (
                        <Button
                            variant="outlined"
                            color="inherit"
                            onClick={() => setPreviewing(true)}
                            sx={ADMIN_PILL_BUTTON_SX}
                            data-testid="editor-video-preview"
                        >
                            {t("editor.video.preview")}
                        </Button>
                    )}
                    <Button
                        variant="outlined"
                        disabled={disabled}
                        onClick={() => input.current?.click()}
                        sx={ADMIN_PILL_BUTTON_SX}
                        data-testid="editor-video-upload"
                    >
                        {video === null ? t("editor.video.upload") : t("editor.video.replace")}
                    </Button>
                    {video !== null && (
                        <Button
                            color="error"
                            disabled={state.busy || removeBlocked}
                            onClick={() => setConfirmRemove(true)}
                            sx={ADMIN_PILL_BUTTON_SX}
                            data-testid="editor-video-remove"
                        >
                            {t("editor.video.remove")}
                        </Button>
                    )}
                    <Box component="span" sx={{ display: "inline-flex" }} data-testid="editor-video-info">
                        <InfoHint
                            label={t("editor.form.video")}
                            text={
                                lesson === null
                                    ? t("editor.form.saveFirst")
                                    : video !== null && removeBlocked
                                      ? t("editor.video.removeBlocked")
                                      : t("editor.video.hint", {
                                            mb: Math.round(limits.maxVideoBytes / BYTES_PER_MB),
                                            minutes: Math.round(limits.maxVideoSeconds / 60),
                                        })
                            }
                        />
                    </Box>
                </Box>
            )}
            {state.errorKey !== null && (
                <Alert severity="error" role="alert" data-testid="editor-video-error">
                    {t(`editor.videoErrors.${state.errorKey}`)}
                </Alert>
            )}
            {previewing && lesson !== null && (
                <PreviewSheet lessonId={lesson.id} onClose={() => setPreviewing(false)} />
            )}
            <ConfirmSheet
                open={confirmRemove}
                title={t("editor.video.removeConfirm")}
                confirmLabel={t("editor.video.remove")}
                cancelLabel={t("editor.cancel")}
                onCancel={() => setConfirmRemove(false)}
                onConfirm={() => {
                    setConfirmRemove(false);
                    void state.removeVideo();
                }}
            />
        </Box>
    );
}
