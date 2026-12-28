import * as React from "react";
import { useState } from "react";
import { Box, Button, Chip, MenuItem, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { EmptyState, ErrorState, FilterBar, LoadingState } from "../ui/LearnBlocks";
import { AdminSegmentedControl } from "../../management/_shared/components/AdminSegmentedControl";
import { SECTION_CARD_SX } from "../../delivery/components/sheetStyles";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { localizedName } from "../utils/localizedName";
import { formatLearnDateTime } from "../utils/learnDates";
import { useLearningHome } from "../hooks/useLearningHome";
import type { LearningFailure } from "../hooks/useLearningHome";
import { useTeamFilterOptions, useTeamPeople } from "../hooks/useTeamLearning";
import type { LearnView, TeamFilterQuery } from "../learnRoute";
import type { BranchOptionTO, LessonCardTO, RoleOptionTO, TeamMemberLearningTO } from "../types";
import { useLessonMeta } from "./LessonCard";

type TeamListView = Extract<LearnView, { view: "teamPeople" | "teamLessons" }>;

interface TeamLearningViewProps {
    view: TeamListView;
    onNavigate: (view: LearnView, replace?: boolean) => void;
}

/** «Waiter · Seef», with «No branch» for staff without one. */
export function useRoleBranchLine(roleName: string, branchName: string | null): string {
    const { t } = useTranslation("learning");
    return `${roleName} · ${branchName ?? t("team.noBranch")}`;
}

export function TeamErrorState({
    failure,
    onRetry,
}: {
    failure: LearningFailure;
    onRetry?: () => void;
}): React.JSX.Element {
    const { t } = useTranslation("learning");
    if (failure.status === 403)
        return (
            <ErrorState
                message={failure.code === "feature_not_enabled" ? t("errors.notAvailable") : t("errors.noTeamAccess")}
            />
        );
    if (failure.status === 404 && failure.code === "staff_not_found")
        return <ErrorState message={t("errors.staffGone")} />;
    if (failure.status === 404 && failure.code === "lesson_not_found")
        return <ErrorState message={t("errors.lessonGone")} />;
    return <ErrorState message={t("errors.generic")} onRetry={onRetry} />;
}

interface HeaderProps {
    view: TeamListView;
    branches: BranchOptionTO[];
    roles: RoleOptionTO[];
    count: number | null;
    onNavigate: (view: LearnView, replace?: boolean) => void;
}

function TeamHeader({ view, branches, roles, count, onNavigate }: HeaderProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const [open, setOpen] = useState(false);
    const { filters } = view;
    const activeCount = (filters.branchId !== undefined ? 1 : 0) + (filters.role !== undefined ? 1 : 0);
    const people = view.view === "teamPeople";
    const withFilters = (next: TeamFilterQuery): LearnView => ({ view: view.view, filters: next });
    const setFilter = (key: keyof TeamFilterQuery, value: string): void => {
        const next: TeamFilterQuery = { ...filters };
        if (value === "") delete next[key];
        else next[key] = value;
        onNavigate(withFilters(next), true);
    };

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mb: 2 }}>
            <Box sx={{ display: "flex", justifyContent: "flex-start" }}>
                <AdminSegmentedControl
                    value={people ? "people" : "lessons"}
                    ariaLabel={t("team.switchLabel")}
                    testId="learn-team-switch"
                    options={[
                        { value: "people", label: t("team.people"), testId: "learn-team-switch-people" },
                        { value: "lessons", label: t("team.lessons"), testId: "learn-team-switch-lessons" },
                    ]}
                    onChange={(next) =>
                        onNavigate({ view: next === "people" ? "teamPeople" : "teamLessons", filters }, true)
                    }
                />
            </Box>
            <FilterBar
                open={open}
                onToggle={() => setOpen((v) => !v)}
                activeCount={activeCount}
                onClear={() => onNavigate(withFilters({}), true)}
                trailing={
                    count === null ? undefined : (
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="learn-team-count">
                            {people ? t("team.peopleCount", { count }) : t("team.lessonsCount", { count })}
                        </Typography>
                    )
                }
            >
                {branches.length > 1 && (
                    <TextField
                        select
                        size="small"
                        label={t("team.branch")}
                        value={filters.branchId ?? ""}
                        onChange={(e) => setFilter("branchId", e.target.value)}
                        data-testid="learn-filter-branch"
                    >
                        <MenuItem value="">{t("team.allBranches")}</MenuItem>
                        {branches.map((b) => (
                            <MenuItem key={b.id} value={b.id}>
                                {b.name}
                            </MenuItem>
                        ))}
                    </TextField>
                )}
                <TextField
                    select
                    size="small"
                    label={t("team.role")}
                    value={filters.role ?? ""}
                    onChange={(e) => setFilter("role", e.target.value)}
                    data-testid="learn-filter-role"
                >
                    <MenuItem value="">{t("team.allRoles")}</MenuItem>
                    {roles.map((r) => (
                        <MenuItem key={r.key} value={r.key}>
                            {r.name}
                        </MenuItem>
                    ))}
                </TextField>
            </FilterBar>
        </Box>
    );
}

function PersonRow({ member, onOpen }: { member: TeamMemberLearningTO; onOpen: () => void }): React.JSX.Element {
    const { t } = useTranslation("learning");
    const roleLine = useRoleBranchLine(member.roleName, member.branchName);
    const allDone = member.completed === member.assigned;
    return (
        <Box
            component="button"
            type="button"
            data-testid={`learn-person-${member.staffId}`}
            onClick={onOpen}
            sx={{
                ...SECTION_CARD_SX,
                display: "block",
                width: "100%",
                textAlign: "start",
                font: "inherit",
                color: "inherit",
                cursor: "pointer",
                mb: 1,
            }}
        >
            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>{member.name}</Typography>
            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                {roleLine}
            </Typography>
            <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mt: 1 }}>
                <Chip
                    color={allDone ? "success" : "default"}
                    label={t("team.doneOf", { done: member.completed, total: member.assigned })}
                />
                {member.inProgress > 0 && (
                    <Chip size="small" color="info" label={t("team.inProgress", { count: member.inProgress })} />
                )}
                {member.averageQuizScore !== null && (
                    <Chip
                            variant="outlined"
                        label={t("team.quizAvg", { score: member.averageQuizScore })}
                    />
                )}
            </Box>
            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mt: 0.5 }}>
                {member.lastActivityAt === null
                    ? t("team.noActivity")
                    : t("team.lastActivity", { date: formatLearnDateTime(member.lastActivityAt) })}
            </Typography>
        </Box>
    );
}

function PeopleSection({
    view,
    onNavigate,
}: TeamLearningViewProps & { view: Extract<TeamListView, { view: "teamPeople" }> }): React.JSX.Element {
    const { t } = useTranslation("learning");
    const people = useTeamPeople(view.filters);
    const header = (
        <TeamHeader
            view={view}
            branches={people.branches}
            roles={people.roles}
            count={people.loading ? null : people.total}
            onNavigate={onNavigate}
        />
    );
    let body: React.ReactNode;
    if (people.loading) body = <LoadingState />;
    else if (people.error !== null && people.items.length === 0)
        body = <TeamErrorState failure={people.error} onRetry={people.reload} />;
    else if (people.items.length === 0) body = <EmptyState title={t("team.empty")} />;
    else {
        body = (
            <Box data-testid="learn-team-people">
                {people.items.map((member) => (
                    <PersonRow
                        key={member.staffId}
                        member={member}
                        onOpen={() => onNavigate({ view: "teamStaff", staffId: member.staffId, filters: view.filters })}
                    />
                ))}
                {people.error !== null && (
                    <Typography variant="body2" role="alert" sx={{ color: ADMIN_TEXT_MUTED, mb: 1 }}>
                        {t("errors.generic")}
                    </Typography>
                )}
                {people.hasMore && (
                    <Button
                        fullWidth
                        variant="outlined"
                        color="inherit"
                        disabled={people.loadingMore}
                        onClick={people.showMore}
                        sx={{ textTransform: "none", fontWeight: 600 }}
                    >
                        {t("team.showMore")}
                    </Button>
                )}
            </Box>
        );
    }
    return (
        <>
            {header}
            {body}
        </>
    );
}

function TeamLessonRow({ lesson, onOpen }: { lesson: LessonCardTO; onOpen: () => void }): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const meta = useLessonMeta(lesson);
    const audiences = lesson.audiences.filter((a) => a !== "INSTALLER");
    return (
        <Box
            component="button"
            type="button"
            data-testid={`learn-team-lesson-${lesson.source}-${lesson.id}`}
            onClick={onOpen}
            sx={{
                display: "block",
                width: "100%",
                minHeight: 64,
                py: 1,
                textAlign: "start",
                font: "inherit",
                color: "inherit",
                background: "none",
                border: 0,
                cursor: "pointer",
            }}
        >
            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }} dir="auto">
                {localizedName(lesson.title, lesson.titleAr, i18n.language)}
            </Typography>
            {meta !== "" && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                    {meta}
                </Typography>
            )}
            <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mt: 0.5 }}>
                {audiences.map((a) => (
                    <Chip key={a} size="small" variant="outlined" label={t(`audience.${a}`)} />
                ))}
            </Box>
        </Box>
    );
}

function LessonsSection({
    view,
    onNavigate,
}: TeamLearningViewProps & { view: Extract<TeamListView, { view: "teamLessons" }> }): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const options = useTeamFilterOptions(view.filters);
    const { home, loading, error, reload } = useLearningHome("ALL");
    const count = home === null ? null : home.courses.reduce((n, c) => n + c.lessons.length, home.lessons.length);
    const open = (lesson: LessonCardTO): void =>
        onNavigate({ view: "teamLesson", source: lesson.source, lessonId: lesson.id, filters: view.filters });
    const header = (
        <TeamHeader
            view={view}
            branches={options.branches}
            roles={options.roles}
            count={count}
            onNavigate={onNavigate}
        />
    );

    if (loading && home === null)
        return (
            <>
                {header}
                <LoadingState />
            </>
        );
    if (home === null)
        return (
            <>
                {header}
                <TeamErrorState failure={error ?? { status: null, code: null }} onRetry={reload} />
            </>
        );
    if (count === 0)
        return (
            <>
                {header}
                <EmptyState title={t("team.noLessons")} />
            </>
        );
    return (
        <>
            {header}
            <Box data-testid="learn-team-lessons" sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {home.courses
                    .filter((c) => c.lessons.length > 0)
                    .map((course) => (
                        <Box key={`${course.source}:${course.id}`} sx={SECTION_CARD_SX}>
                            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }} dir="auto">
                                {localizedName(course.title, course.titleAr, i18n.language)}
                            </Typography>
                            {course.lessons.map((lesson) => (
                                <TeamLessonRow key={lesson.id} lesson={lesson} onOpen={() => open(lesson)} />
                            ))}
                        </Box>
                    ))}
                {home.lessons.length > 0 && (
                    <Box sx={SECTION_CARD_SX}>
                        <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>{t("team.otherLessons")}</Typography>
                        {home.lessons.map((lesson) => (
                            <TeamLessonRow key={lesson.id} lesson={lesson} onOpen={() => open(lesson)} />
                        ))}
                    </Box>
                )}
            </Box>
        </>
    );
}

/** Team learning: People or Lessons, with the branch and role filters kept in the URL. The server decides the scope. */
export function TeamLearningView({ view, onNavigate }: TeamLearningViewProps): React.JSX.Element {
    return view.view === "teamPeople" ? (
        <PeopleSection view={view} onNavigate={onNavigate} />
    ) : (
        <LessonsSection view={view} onNavigate={onNavigate} />
    );
}
