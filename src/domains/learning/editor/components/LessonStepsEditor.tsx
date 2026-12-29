import * as React from "react";
import { Box, Button, IconButton, Typography } from "@mui/material";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { useTranslation } from "react-i18next";
import { useLearningImageUrl } from "../../hooks/useLearningImageUrl";
import { PhotoUploadField } from "../../../management/_shared/components/PhotoUploadField";
import { ADMIN_PILL_BUTTON_SX, ADMIN_TEXT_MUTED } from "../../../management/_shared/components/adminStyles";
import type { LearningImageTO } from "../../types";
import { imageErrorKey } from "../hooks/useLessonEditor";
import { useLearningEditor } from "../LearningEditorContext";
import { addStep, moveStep, removeStep, updateStep } from "../utils/lessonDraft";
import type { FieldErrors, LessonDraft } from "../utils/lessonDraft";
import { BilingualTextField } from "./BilingualTextField";

interface EditorPictureProps {
    path: string | null;
    testId: string;
    disabled?: boolean;
    uploadPicture: (file: File) => Promise<LearningImageTO>;
    onPicked: (image: LearningImageTO) => void;
    onRemove: () => void;
}

/** A picture of the editor: upload, replace and remove, previewed through the editor's own session. */
export function EditorPicture({
    path,
    testId,
    disabled,
    uploadPicture,
    onPicked,
    onRemove,
}: EditorPictureProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const { api } = useLearningEditor();
    const { url } = useLearningImageUrl(path, api.fetchImage);
    return (
        <PhotoUploadField
            testId={testId}
            previewUrl={path === null ? null : url}
            sourceCaption={path === null ? t("editor.picture.none") : t("editor.picture.added")}
            disabled={disabled}
            labels={{
                upload: t("editor.picture.upload"),
                replace: t("editor.picture.replace"),
                remove: t("editor.picture.remove"),
                alt: t("editor.picture.alt"),
                hint: t("editor.picture.hint"),
                requestFailed: t("editor.imageErrors.generic"),
            }}
            onUpload={async (file) => {
                try {
                    onPicked(await uploadPicture(file));
                } catch (failure) {
                    throw new Error(t(`editor.imageErrors.${imageErrorKey(failure)}`));
                }
                return { warnings: [] };
            }}
            onRemove={onRemove}
        />
    );
}

interface LessonStepsEditorProps {
    draft: LessonDraft;
    maxSteps: number;
    errors: FieldErrors;
    disabled?: boolean;
    edit: (change: (draft: LessonDraft) => LessonDraft) => void;
    uploadPicture: (file: File) => Promise<LearningImageTO>;
}

export function LessonStepsEditor({
    draft,
    maxSteps,
    errors,
    disabled = false,
    edit,
    uploadPicture,
}: LessonStepsEditorProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const message = (path: string): string | undefined =>
        errors[path] === undefined ? undefined : t(`editor.errors.${errors[path]}`);
    const limits = { maxSteps };
    return (
        <Box sx={{ display: "grid", gap: 2 }} data-testid="editor-steps">
            {draft.steps.map((step, index) => (
                <Box
                    key={step.key}
                    data-testid={`editor-step-${index}`}
                    sx={{ border: 1, borderColor: "divider", borderRadius: 3, p: 1.5, display: "grid", gap: 1.5 }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                        <Typography sx={{ flex: 1, fontWeight: 700 }}>
                            {t("editor.steps.stepN", { n: index + 1 })}
                        </Typography>
                        <IconButton
                            size="small"
                            aria-label={t("editor.moveUp")}
                            disabled={disabled || index === 0}
                            onClick={() => edit((d) => moveStep(d, index, -1))}
                        >
                            <ArrowUpwardRoundedIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                            size="small"
                            aria-label={t("editor.moveDown")}
                            disabled={disabled || index === draft.steps.length - 1}
                            onClick={() => edit((d) => moveStep(d, index, 1))}
                        >
                            <ArrowDownwardRoundedIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                            size="small"
                            aria-label={t("editor.steps.delete")}
                            disabled={disabled}
                            onClick={() => edit((d) => removeStep(d, index))}
                            data-testid={`editor-step-${index}-delete`}
                        >
                            <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                    </Box>
                    <BilingualTextField
                        label={t("editor.steps.text")}
                        value={step.text}
                        valueAr={step.textAr}
                        onChange={(text) => edit((d) => updateStep(d, index, { text }))}
                        onChangeAr={(textAr) => edit((d) => updateStep(d, index, { textAr }))}
                        error={message(`steps[${index}].text`)}
                        errorAr={message(`steps[${index}].textAr`)}
                        required
                        multiline
                        minRows={3}
                        maxRows={8}
                        disabled={disabled}
                        testId={`editor-step-${index}-text`}
                    />
                    <EditorPicture
                        testId={`editor-step-${index}-picture`}
                        path={step.imagePath}
                        disabled={disabled}
                        uploadPicture={uploadPicture}
                        onPicked={(image) =>
                            edit((d) => updateStep(d, index, { imageId: image.id, imagePath: image.path }))
                        }
                        onRemove={() => edit((d) => updateStep(d, index, { imageId: null, imagePath: null }))}
                    />
                </Box>
            ))}
            {message("steps") !== undefined && (
                <Typography color="error" variant="body2" role="alert">
                    {message("steps")}
                </Typography>
            )}
            <Box>
                <Button
                    variant="outlined"
                    startIcon={<AddRoundedIcon />}
                    disabled={disabled || draft.steps.length >= maxSteps}
                    onClick={() => edit((d) => addStep(d, limits))}
                    sx={ADMIN_PILL_BUTTON_SX}
                    data-testid="editor-add-step"
                >
                    {t("editor.steps.add")}
                </Button>
            </Box>
        </Box>
    );
}
