import * as React from "react";
import { useMemo } from "react";
import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../ui/LearnBlocks";
import { SECTION_CARD_SX } from "../../delivery/components/sheetStyles";
import { buildDone } from "../utils/forYou";
import type { LearningHomeTO, LessonCardTO } from "../types";
import { LessonCard } from "./LessonCard";

export function DoneView({
    home,
    onOpen,
}: {
    home: LearningHomeTO;
    onOpen: (lesson: LessonCardTO) => void;
}): React.JSX.Element {
    const { t } = useTranslation("learning");
    const lessons = useMemo(() => buildDone(home), [home]);
    if (lessons.length === 0) return <EmptyState title={t("done.emptyTitle")} />;
    return (
        <Box data-testid="learn-done" sx={SECTION_CARD_SX}>
            {lessons.map((lesson) => (
                <LessonCard key={`${lesson.source}:${lesson.id}`} lesson={lesson} onOpen={onOpen} />
            ))}
        </Box>
    );
}
