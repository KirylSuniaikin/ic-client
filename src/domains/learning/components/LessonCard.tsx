import * as React from "react";
import { Box, Chip, LinearProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { localizedName } from "../utils/localizedName";
import { formatLearnDate } from "../utils/learnDates";
import { lessonCoverKind } from "../utils/lessonCover";
import { formatDuration, lessonMetaParts } from "../utils/lessonProgress";
import type { LessonMetaInput } from "../utils/lessonProgress";
import { LearningImage } from "./LearningImage";
import type { LessonCardTO, LessonProgressStatus } from "../types";

interface StatusChipProps {
    status: LessonProgressStatus;
    isNew?: boolean;
    /** The team view names «Not started» too; the learner list shows nothing for a plain not-started lesson. */
    showNotStarted?: boolean;
}

export function LessonStatusChip({
    status,
    isNew = false,
    showNotStarted = false,
}: StatusChipProps): React.JSX.Element | null {
    const { t } = useTranslation("learning");
    if (status === "COMPLETED") return <Chip size="small" color="success" label={t("status.COMPLETED")} />;
    if (status === "IN_PROGRESS") return <Chip size="small" color="info" label={t("status.IN_PROGRESS")} />;
    if (isNew) return <Chip size="small" color="primary" variant="outlined" label={t("status.NEW")} />;
    return showNotStarted ? <Chip size="small" variant="outlined" label={t("status.NOT_STARTED")} /> : null;
}

/** «Video · 4 min · Quiz» */
export function useLessonMeta(card: LessonMetaInput): string {
    const { t } = useTranslation("learning");
    return lessonMetaParts(card)
        .map((part) => {
            if (part.kind === "video")
                return part.minutes === null ? t("card.videoOnly") : t("card.video", { minutes: part.minutes });
            if (part.kind === "minutes") return t("card.minutes", { minutes: part.minutes });
            if (part.kind === "steps") return t("card.steps", { count: part.count });
            return t("card.quiz");
        })
        .join(" · ");
}

function progressLine(
    card: LessonCardTO,
    t: (key: string, options?: Record<string, unknown>) => string
): { fraction: number; text: string } | null {
    const { progress } = card;
    if (progress.status !== "IN_PROGRESS") return null;
    if (card.hasVideo && card.videoSeconds !== null && card.videoSeconds > 0) {
        return {
            fraction: Math.min(1, progress.positionSeconds / card.videoSeconds),
            text: t("card.resumeAt", { time: formatDuration(progress.positionSeconds) }),
        };
    }
    if (card.stepCount > 0 && progress.lastStep !== null) {
        const step = Math.min(card.stepCount, progress.lastStep + 1);
        return { fraction: step / card.stepCount, text: t("card.stepOf", { step, total: card.stepCount }) };
    }
    return null;
}

interface LessonCardProps {
    lesson: LessonCardTO;
    /** Absent: a read-only row (the team's person view). */
    onOpen?: (lesson: LessonCardTO) => void;
}

/** One lesson as a row: poster, title, meta, status, and for an in-progress lesson a bar with where to resume. */
export function LessonCard({ lesson, onOpen }: LessonCardProps): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const meta = useLessonMeta(lesson);
    const title = localizedName(lesson.title, lesson.titleAr, i18n.language);
    const line = progressLine(lesson, t);
    const { progress } = lesson;
    const finished =
        progress.status === "COMPLETED" && progress.completedAt !== null
            ? t("done.doneOn", { date: formatLearnDate(progress.completedAt) })
            : null;
    const score = progress.bestScorePercent !== null ? t("card.quizScore", { score: progress.bestScorePercent }) : null;
    const secondary = [finished, score].filter((part): part is string => part !== null).join(" · ");

    return (
        <Box
            component={onOpen === undefined ? "div" : "button"}
            type={onOpen === undefined ? undefined : "button"}
            data-testid={`learn-lesson-${lesson.source}-${lesson.id}`}
            onClick={onOpen === undefined ? undefined : () => onOpen(lesson)}
            sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                width: "100%",
                minHeight: 64,
                py: 1,
                px: 0,
                textAlign: "start",
                font: "inherit",
                color: "inherit",
                background: "none",
                border: 0,
                cursor: onOpen === undefined ? "default" : "pointer",
                "&:focus-visible": {
                    outline: "2px solid",
                    outlineColor: "primary.main",
                    outlineOffset: 2,
                    borderRadius: 1,
                },
            }}
        >
            <LearningImage
                path={lesson.coverPath}
                kind={lessonCoverKind(lesson.hasVideo)}
                alt=""
                sx={{ width: 96, height: 54, flex: "0 0 96px", borderRadius: "8px", objectFit: "cover" }}
            />
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }} dir="auto">
                    {title}
                </Typography>
                {meta !== "" && (
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                        {meta}
                    </Typography>
                )}
                {secondary !== "" && (
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                        {secondary}
                    </Typography>
                )}
                {line !== null && (
                    <Box sx={{ mt: 0.5 }}>
                        <LinearProgress
                            variant="determinate"
                            value={Math.round(line.fraction * 100)}
                            sx={{ height: 4, borderRadius: 2 }}
                        />
                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>
                            {line.text}
                        </Typography>
                    </Box>
                )}
            </Box>
            <LessonStatusChip status={progress.status} isNew={lesson.isNew} />
        </Box>
    );
}
