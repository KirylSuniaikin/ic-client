import * as React from "react";
import { Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { LoadingState } from "../ui/LearnBlocks";
import { SECTION_CARD_SX } from "../../delivery/components/sheetStyles";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { localizedName } from "../utils/localizedName";
import { formatLearnDate } from "../utils/learnDates";
import { useLessonTeamProgress } from "../hooks/useTeamLearning";
import type { TeamFilterQuery } from "../learnRoute";
import type { LessonSource, LessonTeamProgressTO, TeamLessonEntryTO } from "../types";
import { LessonStatusChip, useLessonMeta } from "./LessonCard";
import { TeamErrorState, useRoleBranchLine } from "./TeamLearningView";

/** The server caps each list; reaching the cap means there may be more. */
const LIST_CAP = 500;

function Entry({ entry, finished }: { entry: TeamLessonEntryTO; finished: boolean }): React.JSX.Element {
    const { t } = useTranslation("learning");
    const roleLine = useRoleBranchLine(entry.roleName, entry.branchName);
    const detail = finished
        ? [
              entry.completedAt === null
                  ? null
                  : t("team.doneOn", { date: formatLearnDate(entry.completedAt) }),
              entry.bestScorePercent === null ? null : t("card.quizScore", { score: entry.bestScorePercent }),
          ]
              .filter((part): part is string => part !== null)
              .join(" · ")
        : entry.lastActivityAt === null
          ? t("team.noActivity")
          : t("team.lastActivity", { date: formatLearnDate(entry.lastActivityAt) });
    return (
        <Box data-testid={`learn-entry-${entry.staffId}`} sx={{ display: "flex", alignItems: "center", gap: 1, py: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>
                    {entry.name}
                </Typography>
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                    {roleLine}
                </Typography>
                {detail !== "" && (
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                        {detail}
                    </Typography>
                )}
            </Box>
            {!finished && <LessonStatusChip status={entry.status} showNotStarted />}
        </Box>
    );
}

function Section({
    testId,
    title,
    entries,
    finished,
}: {
    testId: string;
    title: string;
    entries: TeamLessonEntryTO[];
    finished: boolean;
}): React.JSX.Element {
    const { t } = useTranslation("learning");
    return (
        <Box data-testid={testId} sx={SECTION_CARD_SX}>
            <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
            {entries.map((entry) => (
                <Entry key={entry.staffId} entry={entry} finished={finished} />
            ))}
            {entries.length >= LIST_CAP && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                    {t("team.capped")}
                </Typography>
            )}
        </Box>
    );
}

function Body({ data }: { data: LessonTeamProgressTO }): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const meta = useLessonMeta(data.lesson);
    return (
        <Box data-testid="learn-team-lesson" sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Box>
                <Typography
                    variant="h6"
                    sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }}
                    dir="auto"
                >
                    {localizedName(data.lesson.title, data.lesson.titleAr, i18n.language)}
                </Typography>
                {meta !== "" && (
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                        {meta}
                    </Typography>
                )}
            </Box>
            <Section
                testId="learn-finished"
                title={t("team.finished", { count: data.finished.length })}
                entries={data.finished}
                finished
            />
            <Section
                testId="learn-not-finished"
                title={t("team.notFinished", { count: data.notFinished.length })}
                entries={data.notFinished}
                finished={false}
            />
        </Box>
    );
}

export function TeamLessonView({
    source,
    lessonId,
    filters,
}: {
    source: LessonSource;
    lessonId: string;
    filters: TeamFilterQuery;
}): React.JSX.Element {
    const { data, loading, error, reload } = useLessonTeamProgress(source, lessonId, filters);
    if (loading) return <LoadingState />;
    if (data === null) return <TeamErrorState failure={error ?? { status: null, code: null }} onRetry={reload} />;
    return <Body data={data} />;
}
