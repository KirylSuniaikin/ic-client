import * as React from "react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Box, Button } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { ErrorState, LoadingState } from "../ui/LearnBlocks";
import { SectionTabs } from "../../management/_shared/components/SectionTabs";
import { ManagementTopBar } from "../../management/_shared/components/ManagementTopBar";
import { ADMIN_PAGE_BG } from "../../management/_shared/components/adminStyles";
import { useLearningHome } from "../hooks/useLearningHome";
import { LEARN_BASE, LEARN_MANAGE_BASE, learnHref, parseLearnPath } from "../learnRoute";
import type { LearnView } from "../learnRoute";
import { buildDone } from "../utils/forYou";
import type { LessonCardTO } from "../types";
import { DoneView } from "./DoneView";
import { ForYouView } from "./ForYouView";
import { LessonPlayer } from "./LessonPlayer";
import { TeamLearningView } from "./TeamLearningView";
import { TeamLessonView } from "./TeamLessonView";
import { TeamPersonView } from "./TeamPersonView";

// `learnBack` marks an in-page navigation, so Back can step through history instead of leaving the section.
const NAV_STATE = { learnBack: true } as const;
type TabKey = "forYou" | "done" | "team";

function tabOf(view: LearnView): TabKey | null {
    if (view.view === "forYou" || view.view === "done") return view.view;
    if (view.view === "teamPeople" || view.view === "teamLessons") return "team";
    return null;
}

const isTeamView = (view: LearnView): boolean => view.view.startsWith("team");

interface LearnPageProps {
    /** Back from the tab views: closes Learn. */
    onExit: () => void;
}

/** /admin/learn: lessons for the signed-in person, and team progress for those who may see it. */
export default function LearnPage({ onExit }: LearnPageProps): React.JSX.Element | null {
    const { t } = useTranslation("learning");
    const { pathname, search, state } = useLocation();
    const navigate = useNavigate();
    const { view, invalid } = useMemo(() => parseLearnPath(pathname, search), [pathname, search]);
    const { home, loading, error, reload } = useLearningHome("MINE");
    // The server says who may see the team; until the home has loaded nothing of the team is shown.
    const teamBlocked = isTeamView(view) && home !== null && !home.canViewTeam;
    const previousKind = useRef(view.view);

    const go = useCallback(
        (next: LearnView, replace = false): void => {
            navigate(learnHref(next), { replace, state: NAV_STATE });
        },
        [navigate]
    );

    useEffect(() => {
        if (invalid || teamBlocked) navigate(LEARN_BASE, { replace: true, state: NAV_STATE });
    }, [invalid, teamBlocked, navigate]);

    // Coming back from the player: the lesson's progress changed, so the lists must be fresh.
    useEffect(() => {
        if (previousKind.current === "lesson" && view.view !== "lesson") reload();
        previousKind.current = view.view;
    }, [view.view, reload]);

    const openLesson = useCallback(
        (lesson: LessonCardTO): void => go({ view: "lesson", source: lesson.source, lessonId: lesson.id }),
        [go]
    );
    const backToLearn = useCallback((): void => go({ view: "forYou" }), [go]);
    const playerBack = (): void => {
        const internal =
            typeof state === "object" && state !== null && "learnBack" in state && state.learnBack === true;
        if (internal) navigate(-1);
        else backToLearn();
    };

    if (invalid || teamBlocked) return null;

    if (view.view === "lesson") {
        return (
            <LessonPlayer
                key={`${view.source}/${view.lessonId}`}
                source={view.source}
                lessonId={view.lessonId}
                home={home}
                onBack={playerBack}
                onBackToLearn={backToLearn}
                onOpenLesson={openLesson}
            />
        );
    }

    const detailBack =
        view.view === "teamStaff"
            ? () => go({ view: "teamPeople", filters: view.filters })
            : view.view === "teamLesson"
              ? () => go({ view: "teamLessons", filters: view.filters })
              : onExit;
    const wide = isTeamView(view);
    const activeTab = tabOf(view);
    const doneCount = home === null ? 0 : buildDone(home).length;

    let body: React.ReactNode;
    if (home === null) {
        const unavailable = error?.code === "feature_not_enabled" || error?.code === "learning_not_available";
        body =
            loading || error === null ? (
                <LoadingState />
            ) : (
                <ErrorState
                    message={unavailable ? t("errors.notAvailable") : t("errors.generic")}
                    onRetry={unavailable ? undefined : reload}
                />
            );
    } else if (view.view === "forYou")
        body = <ForYouView home={home} onOpen={openLesson} onSeeDone={() => go({ view: "done" })} />;
    else if (view.view === "done") body = <DoneView home={home} onOpen={openLesson} />;
    else if (view.view === "teamStaff") body = <TeamPersonView staffId={view.staffId} />;
    else if (view.view === "teamLesson")
        body = <TeamLessonView source={view.source} lessonId={view.lessonId} filters={view.filters} />;
    else body = <TeamLearningView view={view} onNavigate={go} />;

    const editLessons = activeTab !== null && home !== null && home.canManage ? (
        <Button
            color="primary"
            onClick={() => navigate(LEARN_MANAGE_BASE)}
            sx={{ textTransform: "none", fontWeight: 700 }}
            data-testid="learn-edit-lessons"
        >
            {t("editor.editLessons")}
        </Button>
    ) : undefined;

    return (
        <Box data-testid="learn-page" sx={{ minHeight: "100%", backgroundColor: ADMIN_PAGE_BG }}>
            <ManagementTopBar title={t("page.title")} onBack={detailBack} actions={editLessons} />
            <Box sx={{ p: 2, maxWidth: wide ? 960 : 720, mx: "auto" }}>
                {activeTab !== null && home !== null && (
                    <Box sx={{ mb: 2 }}>
                        <SectionTabs<TabKey>
                            value={activeTab}
                            onChange={(next) => go(next === "team" ? { view: "teamPeople", filters: {} } : { view: next })}
                            ariaLabel={t("tabs.label")}
                            options={[
                                { value: "forYou", label: t("tabs.forYou") },
                                { value: "done", label: t("tabs.done", { count: doneCount }) },
                                { value: "team", label: t("tabs.team"), visible: home.canViewTeam },
                            ]}
                        />
                    </Box>
                )}
                {body}
            </Box>
        </Box>
    );
}
