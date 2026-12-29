import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, FormControlLabel, Switch } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX } from "../../../management/_shared/components/adminStyles";
import ResponsiveSheet from "../../../management/_shared/components/ResponsiveSheet";
import InfoHint from "../../../management/statistics/components/business/InfoHint";
import { LearningApiError } from "../../types";
import type { CourseEditTO } from "../../types";
import type { ContentLibraryState } from "../hooks/useContentLibrary";
import { BilingualTextField } from "./BilingualTextField";
import { ConfirmSheet } from "./ConfirmSheet";

const MAX_TITLE = 120;
const MAX_DESCRIPTION = 500;

interface CourseSheetProps {
    /** null: a new course. */
    course: CourseEditTO | null;
    state: Pick<ContentLibraryState, "saveCourse" | "removeCourse">;
    onClose: () => void;
}

type CourseErrors = Record<string, string>;

export function CourseSheet({ course, state, onClose }: CourseSheetProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const [title, setTitle] = useState(course?.title ?? "");
    const [titleAr, setTitleAr] = useState(course?.titleAr ?? "");
    const [description, setDescription] = useState(course?.description ?? "");
    const [descriptionAr, setDescriptionAr] = useState(course?.descriptionAr ?? "");
    const [startHere, setStartHere] = useState(course?.startHere ?? false);
    const [errors, setErrors] = useState<CourseErrors>({});
    const [banner, setBanner] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const message = (field: string): string | undefined =>
        errors[field] === undefined ? undefined : t(`editor.errors.${errors[field]}`);

    const validate = (): CourseErrors => {
        const found: CourseErrors = {};
        if (title.trim() === "") found.title = "required";
        else if (title.trim().length > MAX_TITLE) found.title = "titleTooLong";
        if (titleAr.trim().length > MAX_TITLE) found.titleAr = "titleTooLong";
        if (description.trim().length > MAX_DESCRIPTION) found.description = "summaryTooLong";
        if (descriptionAr.trim().length > MAX_DESCRIPTION) found.descriptionAr = "summaryTooLong";
        return found;
    };

    const fail = (failure: unknown): void => {
        if (failure instanceof LearningApiError && failure.code === "invalid_request" && failure.field !== null)
            setErrors({ [failure.field]: "invalid" });
        else if (failure instanceof LearningApiError && failure.code === "too_many_courses")
            setBanner(t("editor.course.tooMany"));
        else setBanner(t("editor.saveErrors.generic"));
    };

    const save = async (): Promise<void> => {
        const found = validate();
        setErrors(found);
        setBanner(null);
        if (Object.keys(found).length > 0) return;
        setSaving(true);
        try {
            await state.saveCourse(course?.id ?? null, {
                title: title.trim(),
                titleAr: titleAr.trim() === "" ? null : titleAr.trim(),
                description: description.trim() === "" ? null : description.trim(),
                descriptionAr: descriptionAr.trim() === "" ? null : descriptionAr.trim(),
                startHere,
                position: course?.position ?? null,
            });
            onClose();
        } catch (failure) {
            fail(failure);
        } finally {
            setSaving(false);
        }
    };

    const remove = async (): Promise<void> => {
        if (course === null) return;
        setConfirmDelete(false);
        setSaving(true);
        try {
            await state.removeCourse(course.id);
            onClose();
        } catch (failure) {
            fail(failure);
        } finally {
            setSaving(false);
        }
    };

    const heading = course === null ? t("editor.course.titleNew") : t("editor.course.titleEdit");
    return (
        <ResponsiveSheet open onClose={onClose} title={heading} maxWidth={520} testId="editor-course-sheet">
            <Box sx={{ display: "grid", gap: 2 }}>
                <BilingualTextField
                    label={t("editor.course.title")}
                    value={title}
                    valueAr={titleAr}
                    onChange={setTitle}
                    onChangeAr={setTitleAr}
                    error={message("title")}
                    errorAr={message("titleAr")}
                    required
                    testId="editor-course-title"
                />
                <BilingualTextField
                    label={t("editor.course.description")}
                    value={description}
                    valueAr={descriptionAr}
                    onChange={setDescription}
                    onChangeAr={setDescriptionAr}
                    error={message("description")}
                    errorAr={message("descriptionAr")}
                    multiline
                    minRows={2}
                    maxRows={4}
                    testId="editor-course-description"
                />
                <Box sx={{ display: "flex", alignItems: "center" }}>
                    <FormControlLabel
                        sx={{ ml: 0, mr: 0.5 }}
                        control={<Switch checked={startHere} onChange={(e) => setStartHere(e.target.checked)} />}
                        label={t("editor.course.startHere")}
                    />
                    <InfoHint text={t("editor.course.startHereInfo")} label={t("editor.course.startHere")} />
                </Box>
                {banner !== null && (
                    <Alert severity="error" role="alert">
                        {banner}
                    </Alert>
                )}
                <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end", flexWrap: "wrap" }}>
                    {course !== null && (
                        <Button
                            color="error"
                            disabled={saving}
                            onClick={() => setConfirmDelete(true)}
                            sx={{ ...ADMIN_PILL_BUTTON_SX, marginInlineEnd: "auto" }}
                            data-testid="editor-course-delete"
                        >
                            {t("editor.course.delete")}
                        </Button>
                    )}
                    <Button color="inherit" onClick={onClose} sx={ADMIN_PILL_BUTTON_SX}>
                        {t("editor.cancel")}
                    </Button>
                    <Button
                        variant="contained"
                        disabled={saving}
                        onClick={() => void save()}
                        sx={ADMIN_PRIMARY_BUTTON_SX}
                        data-testid="editor-course-save"
                    >
                        {t("editor.save")}
                    </Button>
                </Box>
            </Box>
            <ConfirmSheet
                open={confirmDelete}
                title={t("editor.course.deleteConfirm")}
                confirmLabel={t("editor.course.delete")}
                cancelLabel={t("editor.cancel")}
                testId="editor-course-delete-confirm"
                onCancel={() => setConfirmDelete(false)}
                onConfirm={() => void remove()}
            />
        </ResponsiveSheet>
    );
}
