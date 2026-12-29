import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Button, LinearProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ErrorState, LoadingState, SectionCard } from "../ui/LearnBlocks";
import InfoHint from "../../management/statistics/components/business/InfoHint";
import { ManagementTopBar } from "../../management/_shared/components/ManagementTopBar";
import { ADMIN_PAGE_BG, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { localizedName } from "../utils/localizedName";
import { formatLearnDate } from "../utils/learnDates";
import { useLessonPlayer } from "../hooks/useLessonPlayer";
import { completionSheetDue } from "../utils/lessonCompletion";
import { lessonProgressFraction } from "../utils/lessonProgress";
import { nextLesson } from "../utils/forYou";
import type { LearningHomeTO, LessonCardTO, LessonSource } from "../types";
import { useLessonMeta } from "./LessonCard";
import { LessonCompleteSheet } from "./LessonCompleteSheet";
import { LessonQuiz } from "./LessonQuiz";
import { LessonSteps } from "./LessonSteps";
import { LessonVideo } from "./LessonVideo";

interface LessonPlayerProps {
    source: LessonSource;
    lessonId: string;
    /** The learner's home, for «Next lesson»; null until it loaded. */
    home: LearningHomeTO | null;
    onBack: () => void;
    onBackToLearn: () => void;
    onOpenLesson: (lesson: LessonCardTO) => void;
}

function Message({
    detail,
    onBackToLearn,
    reload,
    status,
    code,
}: {
    detail: string;
    onBackToLearn: () => void;
    reload: () => void;
    status: number | null;
    code: string | null;
}): React.JSX.Element {
    const { t } = useTranslation("learning");
    if (status === 404 && code === "lesson_not_found") {
        return (
            <>
                <ErrorState message={t("errors.lessonGone")} />
                <Box sx={{ textAlign: "center" }}>
                    <Button onClick={onBackToLearn} sx={{ textTransform: "none", fontWeight: 600 }}>
                        {t("player.backToLearn")}
                    </Button>
                </Box>
            </>
        );
    }
    if (status === 503 && code === "control_plane_unavailable")
        return <ErrorState message={t("errors.temporarilyUnavailable")} onRetry={reload} />;
    if (code === "feature_not_enabled" || code === "learning_not_available")
        return <ErrorState message={t("errors.notAvailable")} />;
    return <ErrorState message={detail} onRetry={reload} />;
}

export function LessonPlayer({
    source,
    lessonId,
    home,
    onBack,
    onBackToLearn,
    onOpenLesson,
}: LessonPlayerProps): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const player = useLessonPlayer(source, lessonId);
    const { detail, progress } = player;
    const [quizOpen, setQuizOpen] = useState(false);
    const startedCompleted = useRef<boolean | null>(null);
    const doneCard = useRef<HTMLDivElement>(null);
    const scrolled = useRef(false);
    const sheetShown = useRef(false);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [videoPlaying, setVideoPlaying] = useState(false);
    const meta = useLessonMeta(detail?.lesson ?? EMPTY_CARD);

    useEffect(() => {
        if (detail !== null && startedCompleted.current === null)
            startedCompleted.current = detail.lesson.progress.status === "COMPLETED";
    }, [detail]);

    const completed = progress?.status === "COMPLETED";
    // Runs before the sheet effect on purpose: the card scrolls into view only once the sheet it sat under is closed.
    useEffect(() => {
        if (completed && sheetShown.current && !sheetOpen && !scrolled.current) {
            scrolled.current = true;
            doneCard.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
        }
    }, [completed, sheetOpen]);

    useEffect(() => {
        const due = completionSheetDue({
            // Not known yet counts as «opened completed»: never celebrate a lesson we cannot prove was open.
            openedCompleted: startedCompleted.current !== false,
            completed,
            alreadyShown: sheetShown.current,
            quizOpen,
            videoPlaying,
        });
        if (!due) return;
        sheetShown.current = true;
        setSheetOpen(true);
    }, [completed, quizOpen, videoPlaying]);

    const next = useMemo(
        () => (home === null || detail === null ? null : nextLesson(home, detail.lesson)),
        [home, detail]
    );

    if (player.loading && detail === null) {
        return (
            <Shell title={t("page.title")} onBack={onBack}>
                <LoadingState />
            </Shell>
        );
    }
    if (detail === null || progress === null) {
        const failure = player.error;
        return (
            <Shell title={t("page.title")} onBack={onBack}>
                <Message
                    detail={t("errors.generic")}
                    onBackToLearn={onBackToLearn}
                    reload={player.reload}
                    status={failure?.status ?? null}
                    code={failure?.code ?? null}
                />
            </Shell>
        );
    }

    const { lesson } = detail;
    const title = localizedName(lesson.title, lesson.titleAr, i18n.language);
    const summary = lesson.summary === null ? null : localizedName(lesson.summary, lesson.summaryAr, i18n.language);
    const fraction = lessonProgressFraction(detail, progress);
    const topBack = quizOpen ? () => setQuizOpen(false) : onBack;
    const videoMissing = lesson.hasVideo && (detail.video === null || player.videoUnavailable);
    const startStep = completed ? 0 : Math.min(progress.lastStep ?? 0, Math.max(0, detail.steps.length - 1));

    return (
        <Shell title={t("page.title")} onBack={topBack}>
            {quizOpen && detail.quiz !== null ? (
                <LessonQuiz
                    source={source}
                    lessonId={lessonId}
                    quiz={detail.quiz}
                    adoptProgress={player.adoptProgress}
                    onClose={() => setQuizOpen(false)}
                />
            ) : (
                <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <Box>
                        <Typography
                            variant="h6"
                            component="h2"
                            sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }}
                            dir="auto"
                        >
                            {title}
                        </Typography>
                        {summary !== null && (
                            <Typography sx={{ color: ADMIN_TEXT_MUTED, overflowWrap: "anywhere" }} dir="auto">
                                {summary}
                            </Typography>
                        )}
                        {meta !== "" && (
                            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                                {meta}
                            </Typography>
                        )}
                        <LinearProgress
                            variant="determinate"
                            value={Math.round(fraction * 100)}
                            aria-label={t("player.progress")}
                            data-testid="learn-progress"
                            sx={{ height: 6, borderRadius: 3, mt: 1.5 }}
                        />
                    </Box>
                    {detail.video !== null && !player.videoUnavailable && (
                        <LessonVideo
                            video={detail.video}
                            posterPath={lesson.posterPath}
                            progress={progress}
                            onPosition={player.reportVideoPosition}
                            onError={() => void player.refreshAfterVideoError()}
                            onPlayingChange={setVideoPlaying}
                        />
                    )}
                    {videoMissing && (
                        <Typography
                            variant="body2"
                            role="status"
                            sx={{ color: ADMIN_TEXT_MUTED }}
                            data-testid="learn-video-unavailable"
                        >
                            {t("player.videoUnavailable")}
                        </Typography>
                    )}
                    {detail.steps.length > 0 && (
                        <LessonSteps steps={detail.steps} startIndex={startStep} onStepShown={player.reportStep} />
                    )}
                    {detail.quiz !== null && (
                        <SectionCard
                            title={`${t("quiz.title")} · ${t("quiz.passMark", { percent: detail.quiz.passPercent })}`}
                            action={<InfoHint label={t("quiz.title")} text={t("quiz.countsHint")} />}
                        >
                            {progress.bestScorePercent !== null && (
                                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mb: 1 }}>
                                    {t("quiz.best", { percent: progress.bestScorePercent })}
                                </Typography>
                            )}
                            <Button
                                variant="contained"
                                sx={{ textTransform: "none", fontWeight: 700 }}
                                data-testid="learn-start-quiz"
                                onClick={() => setQuizOpen(true)}
                            >
                                {t("quiz.start")}
                            </Button>
                        </SectionCard>
                    )}
                    {player.pingBlocked && (
                        <Typography
                            variant="body2"
                            role="status"
                            sx={{ color: ADMIN_TEXT_MUTED }}
                            data-testid="learn-not-saved"
                        >
                            {t("player.notSaved")}
                        </Typography>
                    )}
                    {completed && (
                        <Box
                            ref={doneCard}
                            data-testid="learn-done-card"
                            sx={{ p: 2, borderRadius: "16px", border: "1px solid", borderColor: "success.main" }}
                        >
                            <Typography sx={{ fontWeight: 700, color: "success.main" }}>
                                {t("player.doneTitle")}
                            </Typography>
                            {progress.completedAt !== null && (
                                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                                    {t("player.doneOn", { date: formatLearnDate(progress.completedAt) })}
                                </Typography>
                            )}
                            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 1.5 }}>
                                {next !== null && (
                                    <Button
                                        variant="contained"
                                        sx={{ textTransform: "none", fontWeight: 700 }}
                                        data-testid="learn-next-lesson"
                                        onClick={() => onOpenLesson(next)}
                                    >
                                        {t("player.nextLesson")}
                                    </Button>
                                )}
                                <Button
                                    variant="outlined"
                                    color="inherit"
                                    sx={{ textTransform: "none", fontWeight: 600 }}
                                    onClick={onBackToLearn}
                                >
                                    {t("player.backToLearn")}
                                </Button>
                            </Box>
                        </Box>
                    )}
                </Box>
            )}
            <LessonCompleteSheet
                open={sheetOpen}
                title={t("player.completeSheet.title")}
                message={t("player.completeSheet.message", { title })}
                primaryLabel={next === null ? t("player.backToLearn") : t("player.nextLesson")}
                onPrimary={() => {
                    setSheetOpen(false);
                    if (next !== null) onOpenLesson(next);
                    else onBackToLearn();
                }}
                secondaryLabel={next === null ? undefined : t("player.backToLearn")}
                onSecondary={next === null ? undefined : onBackToLearn}
                onClose={() => setSheetOpen(false)}
            />
        </Shell>
    );
}

const EMPTY_CARD: LessonCardTO = {
    source: "business",
    id: "",
    courseId: null,
    position: 0,
    title: "",
    titleAr: null,
    summary: null,
    summaryAr: null,
    audiences: [],
    hasVideo: false,
    videoSeconds: null,
    estimatedMinutes: null,
    stepCount: 0,
    hasQuiz: false,
    posterPath: null,
    coverPath: null,
    publishedAt: null,
    isNew: false,
    progress: {
        status: "NOT_STARTED",
        positionSeconds: 0,
        watchedSeconds: 0,
        lastStep: null,
        contentDone: false,
        quizPassed: false,
        bestScorePercent: null,
        completedAt: null,
        updatedAt: null,
    },
};

function Shell({
    title,
    onBack,
    children,
}: {
    title: string;
    onBack: () => void;
    children: React.ReactNode;
}): React.JSX.Element {
    return (
        <Box data-testid="learn-player" sx={{ minHeight: "100%", backgroundColor: ADMIN_PAGE_BG }}>
            <ManagementTopBar title={title} onBack={onBack} />
            <Box sx={{ p: 2, maxWidth: 720, mx: "auto" }}>{children}</Box>
        </Box>
    );
}
