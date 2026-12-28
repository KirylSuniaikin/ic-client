import * as React from "react";
import { useEffect, useRef, useState } from "react";
import {
    Alert,
    Box,
    Button,
    Checkbox,
    FormControlLabel,
    MenuItem,
    Snackbar,
    Switch,
    TextField,
    Typography,
    alpha,
} from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ErrorState, LoadingState, SectionCard } from "../../ui/LearnBlocks";
import InfoHint from "../../../management/statistics/components/business/InfoHint";
import {
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
} from "../../../management/_shared/components/adminStyles";
import { localizedName } from "../../utils/localizedName";
import { LEARNING_AUDIENCES } from "../../types";
import type { LearningLimitsTO } from "../../types";
import { editorHref } from "../editorRoute";
import { useLessonEditor } from "../hooks/useLessonEditor";
import { useLessonQuizEditor } from "../hooks/useLessonQuizEditor";
import { useLessonVideoUpload } from "../hooks/useLessonVideoUpload";
import { useLearningEditor } from "../LearningEditorContext";
import { MAX_AUDIENCES } from "../utils/lessonDraft";
import { BilingualTextField } from "./BilingualTextField";
import { ConfirmSheet } from "./ConfirmSheet";
import { EditorPicture, LessonStepsEditor } from "./LessonStepsEditor";
import { LessonVideoSection } from "./LessonVideoSection";
import { QuizBuilder } from "./QuizBuilder";

const NO_LIMITS: Pick<LearningLimitsTO, "maxVideoBytes" | "maxVideoSeconds"> = { maxVideoBytes: 0, maxVideoSeconds: 0 };
const NO_COURSE = "";

/** The save bar names the state in one word; the switch's own accessible name says what it controls. */
export function publishStatusWord(published: boolean): "published" | "draft" {
    return published ? "published" : "draft";
}

function publishedSwitchInput(label: string): React.InputHTMLAttributes<HTMLInputElement> {
    // `data-*` is not part of the typed slot props, but React passes it through to the input.
    const attributes = { role: "switch", "aria-label": label, "data-testid": "editor-published" };
    return attributes;
}

/** Equal-height pills: the check mark and the label share one centre line, and the text keeps clear of the edge. */
const audiencePillSx =
    (checked: boolean): SxProps<Theme> =>
    (theme: Theme) => {
        const accent = theme.palette.primary.main;
        const border = theme.palette.divider;
        return {
            display: "inline-flex",
            alignItems: "center",
            boxSizing: "border-box",
            height: 40,
            m: 0,
            paddingInlineStart: 0.5,
            paddingInlineEnd: 2,
            gap: 0.5,
            border: `1px solid ${checked ? accent : border}`,
            bgcolor: checked ? alpha(accent, 0.12) : "transparent",
            borderRadius: "999px",
            "& .MuiFormControlLabel-label": { display: "flex", alignItems: "center" },
        };
    };

interface LessonEditorViewProps {
    /** null: the new-lesson form. */
    lessonId: string | null;
    presetCourseId: string | null;
}

export function LessonEditorView({ lessonId, presetCourseId }: LessonEditorViewProps): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const config = useLearningEditor();
    const { Frame, api, audiences, base, navigate } = config;
    const editor = useLessonEditor(config, lessonId, presetCourseId);
    const { draft, lesson, library, fieldErrors } = editor;
    const video = useLessonVideoUpload(api, lesson?.id ?? null, library?.limits ?? NO_LIMITS, editor.adoptLesson);
    const quiz = useLessonQuizEditor(api, lesson, editor.adoptLesson);
    const [leave, setLeave] = useState<(() => void) | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const sections = useRef<Record<string, HTMLElement | null>>({});
    const message = (path: string): string | undefined =>
        fieldErrors[path] === undefined ? undefined : t(`editor.errors.${fieldErrors[path]}`);
    const unsaved = editor.dirty || video.busy || quiz.dirty;

    useEffect(() => {
        const field = editor.errorField;
        if (field === null) return;
        const section = field.startsWith("steps")
            ? "steps"
            : field === "audiences"
              ? "audiences"
              : field === "posterImageId"
                ? "poster"
                : "basics";
        sections.current[section]?.scrollIntoView?.({ block: "center" });
    }, [editor.errorField]);

    const goTo = (href: string): void => {
        const go = (): void => navigate(href);
        if (unsaved) setLeave(() => go);
        else go();
    };
    const backToLibrary = (): void => goTo(editorHref(base, { view: "library" }));

    if (editor.status === "loading")
        return (
            <Frame title={t("editor.form.titleEdit")} onBack={backToLibrary}>
                <LoadingState />
            </Frame>
        );
    if (editor.status === "gone") {
        return (
            <Frame title={t("editor.form.titleEdit")} onBack={backToLibrary}>
                <ErrorState message={t("editor.form.gone")} />
                <Box sx={{ textAlign: "center" }}>
                    <Button
                        onClick={() => navigate(editorHref(base, { view: "library" }), true)}
                        sx={{ textTransform: "none", fontWeight: 600 }}
                    >
                        {t("editor.form.backToLessons")}
                    </Button>
                </Box>
            </Frame>
        );
    }
    if (editor.status === "unavailable")
        return (
            <Frame title={t("editor.form.titleEdit")} onBack={backToLibrary}>
                <ErrorState message={t("editor.library.unavailable")} />
            </Frame>
        );
    if (editor.status === "error" || library === null)
        return (
            <Frame title={t("editor.form.titleEdit")} onBack={backToLibrary}>
                <ErrorState message={t("editor.library.loadFailed")} onRetry={() => void editor.reload()} />
            </Frame>
        );

    const saved = lesson !== null;
    const title = saved ? localizedName(lesson.title, lesson.titleAr, i18n.language) : t("editor.form.titleNew");
    const toggleAudience = (audience: (typeof LEARNING_AUDIENCES)[number]): void =>
        editor.edit((d) => ({
            ...d,
            audiences: d.audiences.includes(audience)
                ? d.audiences.filter((a) => a !== audience)
                : [...d.audiences, audience],
        }));
    const attach =
        (name: string) =>
        (element: HTMLElement | null): void => {
            sections.current[name] = element;
        };
    const section = (name: string, heading: string, children: React.ReactNode, info?: string): React.JSX.Element => (
        <Box ref={attach(name)} data-testid={`editor-section-${name}`}>
            <SectionCard
                title={heading}
                action={info === undefined ? undefined : <InfoHint label={heading} text={info} />}
            >
                {children}
            </SectionCard>
        </Box>
    );

    return (
        <Frame title={title} onBack={backToLibrary}>
            <Box sx={{ maxWidth: 760, mx: "auto", display: "grid", gap: 2 }} data-testid="editor-lesson-form">
                {section(
                    "basics",
                    t("editor.form.basics"),
                    <Box sx={{ display: "grid", gap: 2 }}>
                        <BilingualTextField
                            label={t("editor.form.title")}
                            value={draft.title}
                            valueAr={draft.titleAr}
                            required
                            error={message("title")}
                            errorAr={message("titleAr")}
                            testId="editor-title"
                            onChange={(value) => editor.edit((d) => ({ ...d, title: value }))}
                            onChangeAr={(value) => editor.edit((d) => ({ ...d, titleAr: value }))}
                        />
                        <BilingualTextField
                            label={t("editor.form.summary")}
                            value={draft.summary}
                            valueAr={draft.summaryAr}
                            multiline
                            minRows={2}
                            maxRows={4}
                            error={message("summary")}
                            errorAr={message("summaryAr")}
                            testId="editor-summary"
                            onChange={(value) => editor.edit((d) => ({ ...d, summary: value }))}
                            onChangeAr={(value) => editor.edit((d) => ({ ...d, summaryAr: value }))}
                        />
                        <TextField
                            select
                            size="small"
                            label={t("editor.form.course")}
                            value={draft.courseId ?? NO_COURSE}
                            error={message("courseId") !== undefined}
                            helperText={message("courseId")}
                            onChange={(e) => editor.setCourse(e.target.value === NO_COURSE ? null : e.target.value)}
                            inputProps={{ "data-testid": "editor-course" }}
                        >
                            <MenuItem value={NO_COURSE}>{t("editor.form.noCourse")}</MenuItem>
                            {library.courses.map((course) => (
                                <MenuItem key={course.id} value={course.id}>
                                    {localizedName(course.title, course.titleAr, i18n.language)}
                                </MenuItem>
                            ))}
                        </TextField>
                        <TextField
                            size="small"
                            type="number"
                            label={t("editor.form.minutes")}
                            value={draft.estimatedMinutes}
                            error={message("estimatedMinutes") !== undefined}
                            helperText={message("estimatedMinutes")}
                            onChange={(e) => editor.edit((d) => ({ ...d, estimatedMinutes: e.target.value }))}
                            inputProps={{ min: 1, max: 120, "data-testid": "editor-minutes" }}
                        />
                    </Box>
                )}
                {section(
                    "audiences",
                    t("editor.form.audiences"),
                    <Box sx={{ display: "grid", gap: 1 }}>
                        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>
                            {LEARNING_AUDIENCES.filter((audience) => audiences.includes(audience)).map((audience) => {
                                const checked = draft.audiences.includes(audience);
                                return (
                                    <FormControlLabel
                                        key={audience}
                                        data-testid={`editor-audience-${audience}`}
                                        data-checked={checked}
                                        sx={audiencePillSx(checked)}
                                        control={
                                            <Checkbox
                                                size="small"
                                                sx={{ p: 0.75 }}
                                                checked={checked}
                                                disabled={!checked && draft.audiences.length >= MAX_AUDIENCES}
                                                onChange={() => toggleAudience(audience)}
                                            />
                                        }
                                        label={
                                            <Typography
                                                component="span"
                                                sx={{ fontSize: "0.9375rem", lineHeight: 1, whiteSpace: "nowrap" }}
                                            >
                                                {t(`audience.${audience}`)}
                                            </Typography>
                                        }
                                    />
                                );
                            })}
                        </Box>
                        {message("audiences") !== undefined && (
                            <Typography variant="body2" role="alert" sx={{ color: "error.main" }}>
                                {message("audiences")}
                            </Typography>
                        )}
                    </Box>,
                    t("editor.form.audiencesMax")
                )}
                {section(
                    "video",
                    t("editor.form.video"),
                    <LessonVideoSection
                        lesson={lesson}
                        limits={library.limits}
                        videoAvailable={library.videoAvailable}
                        state={video}
                        removeBlocked={saved && lesson.published && lesson.steps.length === 0}
                    />
                )}
                {section(
                    "steps",
                    t("editor.form.steps"),
                    <LessonStepsEditor
                        draft={draft}
                        maxSteps={library.limits.maxSteps}
                        errors={fieldErrors}
                        edit={editor.edit}
                        uploadPicture={editor.uploadPicture}
                    />,
                    t("editor.steps.hint", { max: library.limits.maxSteps })
                )}
                {section(
                    "quiz",
                    t("editor.form.quiz"),
                    <QuizBuilder lessonSaved={saved} state={quiz} locked={video.busy} />,
                    quiz.draft !== null ? t("editor.quiz.note") : saved ? t("editor.quiz.optionalHint") : t("editor.form.saveFirst")
                )}
                {section(
                    "poster",
                    t("editor.form.poster"),
                    <>
                        <EditorPicture
                            testId="editor-poster"
                            path={draft.posterPath}
                            uploadPicture={editor.uploadPicture}
                            onPicked={(image) =>
                                editor.edit((d) => ({ ...d, posterImageId: image.id, posterPath: image.path }))
                            }
                            onRemove={() => editor.edit((d) => ({ ...d, posterImageId: null, posterPath: null }))}
                        />
                        {message("posterImageId") !== undefined && (
                            <Typography color="error" variant="body2" role="alert">
                                {message("posterImageId")}
                            </Typography>
                        )}
                    </>
                )}
                {saved && (
                    <Box>
                        <Button
                            color="error"
                            disabled={video.busy}
                            onClick={() => setConfirmDelete(true)}
                            sx={ADMIN_PILL_BUTTON_SX}
                            data-testid="editor-delete"
                        >
                            {t("editor.form.delete")}
                        </Button>
                    </Box>
                )}
                <Box
                    data-testid="editor-save-bar"
                    sx={{
                        position: "sticky",
                        bottom: 0,
                        display: "grid",
                        gap: 1,
                        p: 1.5,
                        mx: -2,
                        px: 2,
                        bgcolor: "background.paper",
                        borderTop: 1,
                        borderColor: "divider",
                        zIndex: 1,
                    }}
                >
                    {editor.publishReasons.length > 0 && (
                        <Alert severity="warning" role="alert" data-testid="editor-publish-problems">
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                {t("editor.form.publishIntro")}
                            </Typography>
                            <Box component="ul" sx={{ m: 0, ps: 2.5 }}>
                                {editor.publishReasons.map((reason) => (
                                    <li key={reason}>{t(`editor.form.publishProblems.${reason}`)}</li>
                                ))}
                            </Box>
                        </Alert>
                    )}
                    {editor.banner !== null && (
                        <Alert severity="error" role="alert" data-testid="editor-save-error">
                            {t(`editor.saveErrors.${editor.banner}`)}
                        </Alert>
                    )}
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                        <FormControlLabel
                            sx={{ flex: 1, m: 0 }}
                            control={
                                <Switch
                                    checked={draft.published}
                                    onChange={(e) => editor.edit((d) => ({ ...d, published: e.target.checked }))}
                                    slotProps={{ input: publishedSwitchInput(t("editor.form.published")) }}
                                />
                            }
                            label={t(`editor.library.${publishStatusWord(draft.published)}`)}
                        />
                        <Button
                                variant="outlined"
                                color="inherit"
                                disabled={!saved || editor.dirty}
                                sx={ADMIN_PILL_BUTTON_SX}
                                data-testid="editor-preview"
                                onClick={() =>
                                    lesson !== null && goTo(editorHref(base, { view: "preview", lessonId: lesson.id }))
                                }
                            >
                                {t("editor.form.preview")}
                        </Button>
                        <Button
                            variant="contained"
                            disabled={editor.saving || !editor.dirty || video.busy}
                            onClick={() => void editor.save()}
                            sx={ADMIN_PRIMARY_BUTTON_SX}
                            data-testid="editor-save"
                        >
                            {t("editor.save")}
                        </Button>
                    </Box>
                </Box>
            </Box>
            <ConfirmSheet
                open={confirmDelete}
                title={t("editor.form.deleteConfirm")}
                confirmLabel={t("editor.form.delete")}
                cancelLabel={t("editor.cancel")}
                testId="editor-delete-confirm"
                onCancel={() => setConfirmDelete(false)}
                onConfirm={() => {
                    setConfirmDelete(false);
                    void editor.remove().then((deleted) => {
                        if (deleted) navigate(editorHref(base, { view: "library" }), true);
                    });
                }}
            />
            <ConfirmSheet
                open={leave !== null}
                title={t("editor.form.leaveTitle")}
                body={video.busy ? t("editor.form.leaveUpload") : undefined}
                confirmLabel={t("editor.form.leave")}
                cancelLabel={t("editor.form.keepEditing")}
                testId="editor-leave"
                onCancel={() => setLeave(null)}
                onConfirm={() => {
                    const go = leave;
                    setLeave(null);
                    go?.();
                }}
            />
            <Snackbar
                open={editor.notice !== null}
                autoHideDuration={3000}
                onClose={editor.clearNotice}
                message={editor.notice === null ? "" : t(`editor.form.notice.${editor.notice}`)}
            />
        </Frame>
    );
}
