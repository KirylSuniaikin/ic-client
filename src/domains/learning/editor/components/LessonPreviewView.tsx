import * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Chip, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ErrorState, LoadingState } from "../../ui/LearnBlocks";
import { ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../management/_shared/components/adminStyles";
import { localizedName } from "../../utils/localizedName";
import { useLessonMeta } from "../../components/LessonCard";
import { LessonVideo } from "../../components/LessonVideo";
import { LessonSteps } from "../../components/LessonSteps";
import { LearningApiError } from "../../types";
import type { LessonEditTO, LessonProgressTO, LessonStepTO, LessonVideoTO } from "../../types";
import type { LessonMetaInput } from "../../utils/lessonProgress";
import { editorHref } from "../editorRoute";
import { useLearningEditor } from "../LearningEditorContext";

const NOT_STARTED: LessonProgressTO = {
    status: "NOT_STARTED",
    positionSeconds: 0,
    watchedSeconds: 0,
    lastStep: null,
    contentDone: false,
    quizPassed: false,
    bestScorePercent: null,
    completedAt: null,
    updatedAt: null,
};

// The preview never writes progress: no pings, no step marks, no quiz attempts.
const NO_POSITION = (): void => undefined;
const NO_STEP = (): void => undefined;

const NO_META: LessonMetaInput = {
    hasVideo: false,
    videoSeconds: null,
    estimatedMinutes: null,
    stepCount: 0,
    hasQuiz: false,
};

function previewMetaInput(lesson: LessonEditTO): LessonMetaInput {
    const video = lesson.video?.status === "READY" ? lesson.video : null;
    return {
        hasVideo: video !== null,
        videoSeconds: video?.durationSeconds ?? null,
        estimatedMinutes: lesson.estimatedMinutes,
        stepCount: lesson.steps.length,
        hasQuiz: lesson.quiz !== null,
    };
}

type Gone = "gone" | "unavailable" | "error" | null;

export function LessonPreviewView({ lessonId }: { lessonId: string }): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const { api, Frame, base, canEdit, navigate } = useLearningEditor();
    const [lesson, setLesson] = useState<LessonEditTO | null>(null);
    const [video, setVideo] = useState<LessonVideoTO | null>(null);
    const [problem, setProblem] = useState<Gone>(null);
    const [videoFailed, setVideoFailed] = useState(false);
    const meta = useLessonMeta(lesson === null ? NO_META : previewMetaInput(lesson));

    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, [lessonId]);

    const loadVideo = useCallback(
        async (edit: LessonEditTO): Promise<void> => {
            if (edit.video?.status !== "READY") return;
            try {
                const playback = await api.previewVideo(edit.id);
                if (!mounted.current) return;
                setVideo({
                    url: playback.url,
                    expiresAt: playback.expiresAt,
                    durationSeconds: edit.video.durationSeconds,
                    width: edit.video.width,
                    height: edit.video.height,
                });
                setVideoFailed(false);
            } catch {
                if (mounted.current) setVideoFailed(true);
            }
        },
        [api]
    );

    useEffect(() => {
        let current = true;
        setProblem(null);
        api.fetchLesson(lessonId)
            .then(async (edit) => {
                if (!current) return;
                setLesson(edit);
                await loadVideo(edit);
            })
            .catch((failure: unknown) => {
                if (!current) return;
                if (failure instanceof LearningApiError && failure.code === "lesson_not_found") setProblem("gone");
                else if (
                    failure instanceof LearningApiError &&
                    (failure.code === "feature_not_enabled" ||
                        failure.code === "learning_not_available" ||
                        failure.status === 403)
                )
                    setProblem("unavailable");
                else setProblem("error");
            });
        return () => {
            current = false;
        };
    }, [api, lessonId, loadVideo]);

    const toLibrary = (): void => navigate(editorHref(base, { view: "library" }));
    const edit = canEdit ? (
        <Button
            variant="contained"
            onClick={() => navigate(editorHref(base, { view: "lesson", lessonId }))}
            sx={ADMIN_PILL_BUTTON_SX}
            data-testid="preview-edit"
        >
            {t("editor.preview.edit")}
        </Button>
    ) : undefined;

    if (problem !== null) {
        const message =
            problem === "gone"
                ? t(canEdit ? "editor.form.gone" : "editor.preview.notPublished")
                : problem === "unavailable"
                  ? t("editor.library.unavailable")
                  : t("editor.library.loadFailed");
        return (
            <Frame title={t("editor.preview.title")} onBack={toLibrary}>
                <ErrorState message={message} />
                <Box sx={{ textAlign: "center" }}>
                    <Button onClick={toLibrary} sx={{ textTransform: "none", fontWeight: 600 }}>
                        {t("editor.form.backToLessons")}
                    </Button>
                </Box>
            </Frame>
        );
    }
    if (lesson === null)
        return (
            <Frame title={t("editor.preview.title")} onBack={toLibrary}>
                <LoadingState />
            </Frame>
        );

    const steps: LessonStepTO[] = lesson.steps.map((step, index) => ({
        index,
        text: step.text,
        textAr: step.textAr,
        imagePath: step.imagePath,
    }));
    const summary = lesson.summary === null ? "" : localizedName(lesson.summary, lesson.summaryAr, i18n.language);
    return (
        <Frame title={t("editor.preview.title")} onBack={toLibrary} actions={edit}>
            <Box sx={{ maxWidth: 720, mx: "auto", display: "grid", gap: 2 }} data-testid="editor-preview">
                <Box>
                    <Typography
                        variant="h5"
                        dir="auto"
                        sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }}
                    >
                        {localizedName(lesson.title, lesson.titleAr, i18n.language)}
                    </Typography>
                    {summary !== "" && (
                        <Typography dir="auto" sx={{ color: ADMIN_TEXT_MUTED, whiteSpace: "pre-line" }}>
                            {summary}
                        </Typography>
                    )}
                    {meta !== "" && (
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                            {meta}
                        </Typography>
                    )}
                </Box>
                {video !== null && (
                    <LessonVideo
                        video={video}
                        posterPath={lesson.posterPath}
                        progress={NOT_STARTED}
                        fetchImage={api.fetchImage}
                        onPosition={NO_POSITION}
                        onError={() => void loadVideo(lesson)}
                    />
                )}
                {videoFailed && <Alert severity="warning">{t("player.videoUnavailable")}</Alert>}
                {video === null && !videoFailed && lesson.video?.status === "READY" && <LoadingState />}
                {steps.length > 0 && (
                    <LessonSteps steps={steps} startIndex={0} onStepShown={NO_STEP} fetchImage={api.fetchImage} />
                )}
                {lesson.quiz !== null && (
                    <Box data-testid="preview-quiz" sx={{ display: "grid", gap: 1.5 }}>
                        <Typography sx={{ fontWeight: 700 }}>
                            {t("quiz.title")} · {t("quiz.passMark", { percent: lesson.quiz.passPercent })}
                        </Typography>
                        {lesson.quiz.questions.map((question, qi) => (
                            <Box key={question.id} sx={{ border: 1, borderColor: "divider", borderRadius: 3, p: 1.5 }}>
                                <Typography dir="auto" sx={{ fontWeight: 600 }}>
                                    {qi + 1}. {localizedName(question.text, question.textAr, i18n.language)}
                                </Typography>
                                {question.kind === "MULTI" && (
                                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                                        {t("quiz.chooseAll")}
                                    </Typography>
                                )}
                                <Box
                                    component="ul"
                                    sx={{ m: 0, mt: 0.5, p: 0, listStyle: "none", display: "grid", gap: 0.5 }}
                                >
                                    {question.options.map((option) => (
                                        <Box
                                            component="li"
                                            key={option.id}
                                            sx={{ display: "flex", alignItems: "center", gap: 1 }}
                                        >
                                            <Typography dir="auto" sx={{ flex: 1 }}>
                                                {localizedName(option.text, option.textAr, i18n.language)}
                                            </Typography>
                                            {option.correct && (
                                                <Chip size="small" color="success" label={t("quiz.correct")} />
                                            )}
                                        </Box>
                                    ))}
                                </Box>
                            </Box>
                        ))}
                    </Box>
                )}
            </Box>
        </Frame>
    );
}
