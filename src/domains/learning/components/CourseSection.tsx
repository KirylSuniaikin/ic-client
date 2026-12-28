import * as React from "react";
import { Box, Button, LinearProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { SECTION_CARD_SX } from "../../delivery/components/sheetStyles";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { localizedName } from "../utils/localizedName";
import type { CourseView } from "../utils/forYou";
import type { LessonCardTO } from "../types";
import { LessonCard } from "./LessonCard";

interface CourseSectionProps {
    view: CourseView;
    /** The «Start here» card: accent border, progress and a Start / Continue button. */
    startHere?: boolean;
    onOpen: (lesson: LessonCardTO) => void;
}

export function CourseSection({ view, startHere = false, onOpen }: CourseSectionProps): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const { course } = view;
    const title = localizedName(course.title, course.titleAr, i18n.language);
    const description =
        course.description === null ? null : localizedName(course.description, course.descriptionAr, i18n.language);
    const started = view.lessons.some((lesson) => lesson.progress.status !== "NOT_STARTED");
    const next = view.nextLesson;

    return (
        <Box
            component="section"
            data-testid={`learn-course-${course.id}`}
            sx={{ ...SECTION_CARD_SX, ...(startHere ? { border: "2px solid", borderColor: "primary.main" } : {}) }}
        >
            {startHere && (
                <Typography variant="overline" sx={{ color: "primary.main", fontWeight: 700 }}>
                    {t("forYou.startHere")}
                </Typography>
            )}
            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }} dir="auto">
                {title}
            </Typography>
            {description !== null && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, overflowWrap: "anywhere" }} dir="auto">
                    {description}
                </Typography>
            )}
            {startHere && (
                <Box sx={{ mt: 1 }}>
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                        {t("forYou.courseProgress", { done: view.doneCount, total: view.total })}
                    </Typography>
                    <LinearProgress
                        variant="determinate"
                        value={view.total === 0 ? 0 : Math.round((view.doneCount / view.total) * 100)}
                        sx={{ height: 4, borderRadius: 2, mt: 0.5 }}
                    />
                </Box>
            )}
            <Box sx={{ mt: 1 }}>
                {view.lessons.map((lesson) => (
                    <LessonCard key={`${lesson.source}:${lesson.id}`} lesson={lesson} onOpen={onOpen} />
                ))}
            </Box>
            {startHere && next !== null && (
                <Button
                    variant="contained"
                    sx={{ mt: 1, textTransform: "none", fontWeight: 700 }}
                    data-testid={`learn-course-start-${course.id}`}
                    onClick={() => onOpen(next)}
                >
                    {started ? t("forYou.continue") : t("forYou.start")}
                </Button>
            )}
        </Box>
    );
}
