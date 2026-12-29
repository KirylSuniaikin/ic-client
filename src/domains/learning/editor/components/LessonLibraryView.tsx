import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, Chip, IconButton, Snackbar, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import SchoolOutlinedIcon from "@mui/icons-material/SchoolOutlined";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "./ConfirmSheet";
import { EmptyState, ErrorState, LoadingState, SectionCard } from "../../ui/LearnBlocks";
import {
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../management/_shared/components/adminStyles";
import { localizedName } from "../../utils/localizedName";
import { LearningImage } from "../../components/LearningImage";
import { editLessonCoverPath, lessonCoverKind } from "../../utils/lessonCover";
import { formatDuration } from "../../utils/lessonProgress";
import type { CourseEditTO, LessonEditTO } from "../../types";
import { editorHref } from "../editorRoute";
import { libraryErrorKind } from "../hooks/useContentLibrary";
import type { ContentLibraryState } from "../hooks/useContentLibrary";
import { useLearningEditor } from "../LearningEditorContext";
import { CourseSheet } from "./CourseSheet";

interface ReorderArrowsProps {
    index: number;
    count: number;
    onMove: (delta: -1 | 1) => void;
}

/** Vertical arrows: they stay vertical in RTL. */
function ReorderArrows({ index, count, onMove }: ReorderArrowsProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    return (
        <Box sx={{ display: "flex", flex: "none" }}>
            <IconButton size="small" aria-label={t("editor.moveUp")} disabled={index === 0} onClick={() => onMove(-1)}>
                <ArrowUpwardRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton
                size="small"
                aria-label={t("editor.moveDown")}
                disabled={index === count - 1}
                onClick={() => onMove(1)}
            >
                <ArrowDownwardRoundedIcon fontSize="small" />
            </IconButton>
        </Box>
    );
}

interface LessonRowProps {
    lesson: LessonEditTO;
    onOpen: () => void;
    /** Present in reorder mode: the row is not a button then. */
    arrows?: { index: number; count: number; onMove: (delta: -1 | 1) => void };
    /** Reorder mode for rows that have no arrows (loose lessons): not clickable either. */
    locked?: boolean;
}

function LessonRow({ lesson, onOpen, arrows, locked = false }: LessonRowProps): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const { api, audiences: shownAudiences } = useLearningEditor();
    const parts = [
        lesson.video?.status === "READY"
            ? t("editor.library.metaVideo", { time: formatDuration(lesson.video.durationSeconds) })
            : null,
        lesson.steps.length > 0 ? t("editor.library.steps", { count: lesson.steps.length }) : null,
        lesson.quiz !== null ? t("card.quiz") : null,
    ].filter((part): part is string => part !== null);
    const audiences = lesson.audiences.filter((audience) => shownAudiences.includes(audience));
    const reordering = arrows !== undefined || locked;
    return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box
                component={reordering ? "div" : "button"}
                type={reordering ? undefined : "button"}
                data-testid={`editor-lesson-${lesson.id}`}
                onClick={reordering ? undefined : onOpen}
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    flex: 1,
                    minWidth: 0,
                    minHeight: 56,
                    py: 1,
                    textAlign: "start",
                    font: "inherit",
                    color: "inherit",
                    background: "none",
                    border: 0,
                    cursor: reordering ? "default" : "pointer",
                    "&:focus-visible": {
                        outline: "2px solid",
                        outlineColor: "primary.main",
                        outlineOffset: 2,
                        borderRadius: 1,
                    },
                }}
            >
                <LearningImage
                    path={editLessonCoverPath(lesson)}
                    kind={lessonCoverKind(lesson.video !== null)}
                    alt=""
                    fetchImage={api.fetchImage}
                    sx={{ width: 72, height: 40, flex: "0 0 72px", borderRadius: "8px", objectFit: "cover" }}
                />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography dir="auto" sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>
                        {localizedName(lesson.title, lesson.titleAr, i18n.language)}
                    </Typography>
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                        {parts.length === 0 ? t("editor.library.noContent") : parts.join(" · ")}
                    </Typography>
                    <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mt: 0.5 }}>
                        {audiences.map((audience) => (
                            <Chip key={audience} size="small" variant="outlined" label={t(`audience.${audience}`)} />
                        ))}
                    </Box>
                </Box>
                {lesson.published ? (
                    <Chip size="small" color="success" label={t("editor.library.published")} />
                ) : (
                    <Chip
                        size="small"
                        variant="outlined"
                        label={t("editor.library.draft")}
                        sx={{ color: ADMIN_TEXT_MUTED }}
                    />
                )}
            </Box>
            {arrows !== undefined && <ReorderArrows {...arrows} />}
        </Box>
    );
}

function CourseCard({
    course,
    children,
    canEdit,
    onEdit,
    onAdd,
    arrows,
}: {
    course: CourseEditTO;
    children: React.ReactNode;
    canEdit: boolean;
    onEdit: () => void;
    onAdd: () => void;
    arrows?: { index: number; count: number; onMove: (delta: -1 | 1) => void };
}): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const description = localizedName(course.description ?? "", course.descriptionAr, i18n.language);
    return (
        <Box data-testid={`editor-course-${course.id}`}>
            <SectionCard>
                <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, mb: 1 }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                            <Typography dir="auto" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
                                {localizedName(course.title, course.titleAr, i18n.language)}
                            </Typography>
                            {course.startHere && (
                                <Chip
                                    size="small"
                                    color="primary"
                                    variant="outlined"
                                    label={t("editor.library.startHere")}
                                />
                            )}
                        </Box>
                        {description !== "" && (
                            <Typography
                                dir="auto"
                                variant="body2"
                                sx={{
                                    color: ADMIN_TEXT_MUTED,
                                    display: "-webkit-box",
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: "vertical",
                                    overflow: "hidden",
                                }}
                            >
                                {description}
                            </Typography>
                        )}
                    </Box>
                    {arrows !== undefined && <ReorderArrows {...arrows} />}
                    {canEdit && arrows === undefined && (
                        <IconButton
                            size="small"
                            aria-label={t("editor.library.editCourse")}
                            onClick={onEdit}
                            data-testid={`editor-course-edit-${course.id}`}
                        >
                            <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                    )}
                </Box>
                {children}
                {canEdit && arrows === undefined && (
                    <Button
                        size="small"
                        startIcon={<AddRoundedIcon />}
                        onClick={onAdd}
                        sx={{ textTransform: "none", fontWeight: 600 }}
                    >
                        {t("editor.library.addLesson")}
                    </Button>
                )}
            </SectionCard>
        </Box>
    );
}

export function LessonLibraryView({ state }: { state: ContentLibraryState }): React.JSX.Element {
    const { t } = useTranslation("learning");
    const config = useLearningEditor();
    const { base, canEdit, navigate, onSeed } = config;
    const { library, order } = state;
    const [courseSheet, setCourseSheet] = useState<{ course: CourseEditTO | null } | null>(null);
    const [snack, setSnack] = useState<string | null>(null);
    const [seedConfirm, setSeedConfirm] = useState(false);
    const [stale, setStale] = useState(false);
    const [orderError, setOrderError] = useState<string | null>(null);

    if (library === null) {
        if (state.loading) return <LoadingState />;
        const kind = libraryErrorKind(state.error);
        if (kind === "unavailable") return <ErrorState message={t("editor.library.unavailable")} />;
        return <ErrorState message={t("editor.library.loadFailed")} onRetry={() => void state.reload()} />;
    }

    const open = (lesson: LessonEditTO): void =>
        navigate(editorHref(base, { view: canEdit ? "lesson" : "preview", lessonId: lesson.id }));
    const newLesson = (courseId: string | null): void => navigate(editorHref(base, { view: "newLesson", courseId }));
    const byPosition = <T extends { position: number }>(items: T[]): T[] =>
        [...items].sort((a, b) => a.position - b.position);
    const lessonsOf = (courseId: string): LessonEditTO[] => {
        const inCourse = library.lessons.filter((lesson) => lesson.courseId === courseId);
        if (order === null) return byPosition(inCourse);
        return (order.lessonsByCourse[courseId] ?? []).flatMap((id) => inCourse.filter((lesson) => lesson.id === id));
    };
    const courses =
        order === null
            ? byPosition(library.courses)
            : order.courseIds.flatMap((id) => library.courses.filter((course) => course.id === id));
    const loose = library.lessons
        .filter((lesson) => lesson.courseId === null)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const reorderable = courses.length > 1 || courses.some((course) => lessonsOf(course.id).length > 1);

    const saveOrder = async (): Promise<void> => {
        const outcome = await state.saveOrder();
        setStale(outcome === "stale");
        setOrderError(
            outcome === "failed"
                ? t("editor.saveErrors.generic")
                : outcome === "readOnly"
                  ? t("editor.saveErrors.readOnly")
                  : outcome === "unavailable"
                    ? t("editor.library.unavailable")
                    : null
        );
        if (outcome === "saved") setSnack(t("editor.library.orderSaved"));
    };

    if (library.lessons.length === 0 && courses.length === 0) {
        return (
            <>
                <EmptyState
                    icon={<SchoolOutlinedIcon fontSize="large" />}
                    title={t("editor.library.emptyTitle")}
                    action={
                        canEdit ? (
                            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
                                <Button
                                    variant="contained"
                                    onClick={() => newLesson(null)}
                                    sx={ADMIN_PRIMARY_BUTTON_SX}
                                    data-testid="editor-new-lesson"
                                >
                                    {t("editor.library.newLesson")}
                                </Button>
                                {seedButton()}
                            </Box>
                        ) : undefined
                    }
                />
                {seedAlerts()}
                {renderOverlays()}
            </>
        );
    }

    function seedButton(): React.JSX.Element | null {
        if (onSeed === undefined) return null;
        return (
            <Button
                variant="outlined"
                onClick={() => setSeedConfirm(true)}
                disabled={state.seeding}
                sx={ADMIN_PILL_BUTTON_SX}
                data-testid="editor-seed"
            >
                {t("editor.library.loadStarter")}
            </Button>
        );
    }

    function seedAlerts(): React.JSX.Element {
        return (
            <>
                {state.seedResult !== null && (
                    <Alert severity="success" data-testid="editor-seed-result">
                        {t("editor.library.seedResult", {
                            courses: state.seedResult.coursesCreated,
                            lessons: state.seedResult.lessonsCreated,
                            kept: state.seedResult.lessonsSkipped,
                            images: state.seedResult.imagesStored,
                        })}
                    </Alert>
                )}
                {state.seedFailure !== null && (
                    <Alert severity="error" data-testid="editor-seed-failed">
                        {t(`editor.library.seedErrors.${state.seedFailure}`)}
                    </Alert>
                )}
            </>
        );
    }

    function renderOverlays(): React.JSX.Element {
        return (
            <>
                {courseSheet !== null && (
                    <CourseSheet course={courseSheet.course} state={state} onClose={() => setCourseSheet(null)} />
                )}
                {onSeed !== undefined && (
                    <ConfirmSheet
                        open={seedConfirm}
                        title={t("editor.library.loadStarter")}
                        body={t("editor.library.seedConfirm")}
                        confirmLabel={t("editor.library.seedAction")}
                        cancelLabel={t("editor.cancel")}
                        busy={state.seeding}
                        testId="editor-seed-confirm"
                        onCancel={() => setSeedConfirm(false)}
                        onConfirm={() => {
                            setSeedConfirm(false);
                            void state.runSeed(onSeed);
                        }}
                    />
                )}
                <Snackbar
                    open={snack !== null}
                    autoHideDuration={3000}
                    onClose={() => setSnack(null)}
                    message={snack ?? ""}
                />
            </>
        );
    }

    return (
        <Box sx={{ display: "grid", gap: 2 }} data-testid="editor-library">
            {canEdit && order === null && (
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                    <Button
                        variant="outlined"
                        onClick={() => setCourseSheet({ course: null })}
                        sx={ADMIN_PILL_BUTTON_SX}
                        data-testid="editor-new-course"
                    >
                        {t("editor.library.newCourse")}
                    </Button>
                    <Button
                        variant="contained"
                        onClick={() => newLesson(null)}
                        sx={ADMIN_PRIMARY_BUTTON_SX}
                        data-testid="editor-new-lesson"
                    >
                        {t("editor.library.newLesson")}
                    </Button>
                    {reorderable && (
                        <Button
                            color="inherit"
                            onClick={state.startReorder}
                            sx={ADMIN_PILL_BUTTON_SX}
                            data-testid="editor-reorder"
                        >
                            {t("editor.library.reorder")}
                        </Button>
                    )}
                    {seedButton()}
                </Box>
            )}
            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                {t("editor.library.limit", { count: library.lessons.length, max: library.limits.maxLessons })}
            </Typography>
            {!library.videoAvailable && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="editor-video-off">
                    {t("editor.library.videoOff")}
                </Typography>
            )}
            {seedAlerts()}
            {stale && order !== null && (
                <Alert severity="warning" data-testid="editor-order-stale">
                    {t("editor.library.orderStale")}
                </Alert>
            )}
            {orderError !== null && order !== null && (
                <Alert severity="error" role="alert" data-testid="editor-order-error">
                    {orderError}
                </Alert>
            )}
            {courses.map((course, ci) => {
                const lessons = lessonsOf(course.id);
                return (
                    <CourseCard
                        key={course.id}
                        course={course}
                        canEdit={canEdit}
                        onEdit={() => setCourseSheet({ course })}
                        onAdd={() => newLesson(course.id)}
                        arrows={
                            order === null
                                ? undefined
                                : {
                                      index: ci,
                                      count: courses.length,
                                      onMove: (delta) => state.moveCourseBy(ci, delta),
                                  }
                        }
                    >
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                            {t("editor.library.lessonCount", { count: lessons.length })}
                        </Typography>
                        {lessons.map((lesson, li) => (
                            <LessonRow
                                key={lesson.id}
                                lesson={lesson}
                                onOpen={() => open(lesson)}
                                arrows={
                                    order === null
                                        ? undefined
                                        : {
                                              index: li,
                                              count: lessons.length,
                                              onMove: (delta) => state.moveLessonBy(course.id, li, delta),
                                          }
                                }
                            />
                        ))}
                    </CourseCard>
                );
            })}
            {loose.length > 0 && (
                <SectionCard title={t("editor.library.noCourse")}>
                    {loose.map((lesson) => (
                        <LessonRow
                            key={lesson.id}
                            lesson={lesson}
                            onOpen={() => open(lesson)}
                            locked={order !== null}
                        />
                    ))}
                </SectionCard>
            )}
            {order !== null && (
                <Box
                    sx={{
                        position: "sticky",
                        bottom: 0,
                        display: "flex",
                        gap: 1,
                        justifyContent: "flex-end",
                        p: 1.5,
                        bgcolor: "background.paper",
                        borderTop: 1,
                        borderColor: "divider",
                        mx: -2,
                        px: 2,
                        zIndex: 1,
                    }}
                    data-testid="editor-order-bar"
                >
                    <Button
                        color="inherit"
                        onClick={() => {
                            setStale(false);
                            setOrderError(null);
                            state.cancelReorder();
                        }}
                        sx={ADMIN_PILL_BUTTON_SX}
                        data-testid="editor-order-cancel"
                    >
                        {t("editor.cancel")}
                    </Button>
                    <Button
                        variant="contained"
                        disabled={!state.orderDirty || state.orderSaving}
                        onClick={() => void saveOrder()}
                        sx={ADMIN_PRIMARY_BUTTON_SX}
                        data-testid="editor-order-save"
                    >
                        {t("editor.library.saveOrder")}
                    </Button>
                </Box>
            )}
            {renderOverlays()}
        </Box>
    );
}
