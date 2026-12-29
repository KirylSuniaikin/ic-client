import * as React from "react";
import { useMemo } from "react";
import { Box, Button, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../ui/LearnBlocks";
import { SECTION_CARD_SX } from "../../delivery/components/sheetStyles";
import { ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { buildForYou } from "../utils/forYou";
import type { LearningHomeTO, LessonCardTO } from "../types";
import { CourseSection } from "./CourseSection";
import { LessonCard } from "./LessonCard";

function LessonList({
    title,
    lessons,
    onOpen,
    testId,
}: {
    title: string;
    lessons: LessonCardTO[];
    onOpen: (lesson: LessonCardTO) => void;
    testId: string;
}): React.JSX.Element | null {
    if (lessons.length === 0) return null;
    return (
        <Box component="section" data-testid={testId} sx={SECTION_CARD_SX}>
            <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{title}</Typography>
            {lessons.map((lesson) => (
                <LessonCard key={`${lesson.source}:${lesson.id}`} lesson={lesson} onOpen={onOpen} />
            ))}
        </Box>
    );
}

interface ForYouViewProps {
    home: LearningHomeTO;
    onOpen: (lesson: LessonCardTO) => void;
    onSeeDone: () => void;
}

export function ForYouView({ home, onOpen, onSeeDone }: ForYouViewProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const model = useMemo(() => buildForYou(home), [home]);

    if (model.isEmpty) {
        return <EmptyState title={t("forYou.emptyTitle")} />;
    }
    const nothingLeft =
        model.startHere.length === 0 &&
        model.continueLessons.length === 0 &&
        model.newLessons.length === 0 &&
        model.courses.length === 0 &&
        model.moreLessons.length === 0;

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }} data-testid="learn-for-you">
            {home.astraUnavailable && (
                <Typography
                    variant="body2"
                    role="status"
                    sx={{ color: ADMIN_TEXT_MUTED }}
                    data-testid="learn-some-unavailable"
                >
                    {t("forYou.someUnavailable")}
                </Typography>
            )}
            {nothingLeft && (
                <EmptyState
                    title={t("forYou.caughtUpTitle")}
                    action={
                        <Button sx={{ textTransform: "none", fontWeight: 600 }} onClick={onSeeDone}>
                            {t("forYou.caughtUpAction")}
                        </Button>
                    }
                />
            )}
            {model.startHere.map((view) => (
                <CourseSection key={`${view.course.source}:${view.course.id}`} view={view} startHere onOpen={onOpen} />
            ))}
            <LessonList
                testId="learn-continue"
                title={t("forYou.continueTitle")}
                lessons={model.continueLessons}
                onOpen={onOpen}
            />
            <LessonList testId="learn-new" title={t("forYou.newTitle")} lessons={model.newLessons} onOpen={onOpen} />
            {model.courses.map((view) => (
                <CourseSection key={`${view.course.source}:${view.course.id}`} view={view} onOpen={onOpen} />
            ))}
            <LessonList testId="learn-more" title={t("forYou.moreTitle")} lessons={model.moreLessons} onOpen={onOpen} />
        </Box>
    );
}
