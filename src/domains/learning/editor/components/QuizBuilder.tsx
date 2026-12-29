import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, Checkbox, IconButton, Radio, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { useTranslation } from "react-i18next";
import { AdminSegmentedControl } from "../../../management/_shared/components/AdminSegmentedControl";
import {
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT_MUTED,
} from "../../../management/_shared/components/adminStyles";
import type { LessonQuizEditorState } from "../hooks/useLessonQuizEditor";
import {
    addOption,
    addQuestion,
    MAX_OPTIONS,
    MAX_QUESTIONS,
    MIN_OPTIONS,
    moveQuestion,
    removeOption,
    removeQuestion,
    setKind,
    setPassPercent,
    toggleCorrect,
    updateOptionText,
    updateQuestionText,
} from "../utils/quizDraft";
import type { QuestionKind } from "../../types";
import { BilingualTextField } from "./BilingualTextField";
import { ConfirmSheet } from "./ConfirmSheet";

interface QuizBuilderProps {
    /** The lesson is saved, so a quiz can be attached to it. */
    lessonSaved: boolean;
    state: LessonQuizEditorState;
    /** Another part of the form is busy (a video upload), so the quiz is left alone. */
    locked?: boolean;
}

export function QuizBuilder({ lessonSaved, state, locked = false }: QuizBuilderProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const [confirmRemove, setConfirmRemove] = useState(false);
    const { draft, fieldErrors } = state;
    const message = (path: string): string | undefined =>
        fieldErrors[path] === undefined ? undefined : t(`editor.errors.${fieldErrors[path]}`);
    const kindOptions = [
        { value: "SINGLE" as const, label: t("editor.quiz.oneAnswer") },
        { value: "MULTI" as const, label: t("editor.quiz.manyAnswers") },
    ];

    if (draft === null) {
        return (
            <Box sx={{ display: "grid", gap: 1 }} data-testid="editor-quiz">
                <Box>
                    <Button
                        variant="outlined"
                        startIcon={<AddRoundedIcon />}
                        disabled={!lessonSaved || locked}
                        onClick={state.addQuiz}
                        sx={ADMIN_PILL_BUTTON_SX}
                        data-testid="editor-quiz-add"
                    >
                        {t("editor.quiz.add")}
                    </Button>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ display: "grid", gap: 2 }} data-testid="editor-quiz">
            <TextField
                size="small"
                type="number"
                label={t("editor.quiz.passMark")}
                value={draft.passPercent}
                disabled={locked}
                onChange={(e) => state.edit((d) => setPassPercent(d, e.target.value))}
                error={message("passPercent") !== undefined}
                helperText={message("passPercent")}
                inputProps={{ min: 1, max: 100, "data-testid": "editor-quiz-pass" }}
                InputProps={{ endAdornment: <Typography sx={{ color: ADMIN_TEXT_MUTED }}>%</Typography> }}
                sx={{ maxWidth: 200 }}
            />
            {draft.questions.map((question, qi) => {
                const Control = question.kind === "SINGLE" ? Radio : Checkbox;
                const optionsMessage = message(`questions[${qi}].options`);
                return (
                    <Box
                        key={question.key}
                        data-testid={`editor-question-${qi}`}
                        sx={{ border: 1, borderColor: "divider", borderRadius: 3, p: 1.5, display: "grid", gap: 1.5 }}
                    >
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                            <Typography sx={{ flex: 1, fontWeight: 700 }}>
                                {t("editor.quiz.questionN", { n: qi + 1 })}
                            </Typography>
                            <IconButton
                                    aria-label={t("editor.moveUp")}
                                disabled={locked || qi === 0}
                                onClick={() => state.edit((d) => moveQuestion(d, qi, -1))}
                            >
                                <ArrowUpwardRoundedIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                                    aria-label={t("editor.moveDown")}
                                disabled={locked || qi === draft.questions.length - 1}
                                onClick={() => state.edit((d) => moveQuestion(d, qi, 1))}
                            >
                                <ArrowDownwardRoundedIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                                    aria-label={t("editor.quiz.deleteQuestion")}
                                disabled={locked || draft.questions.length <= 1}
                                onClick={() => state.edit((d) => removeQuestion(d, qi))}
                            >
                                <DeleteOutlineRoundedIcon fontSize="small" />
                            </IconButton>
                        </Box>
                        <AdminSegmentedControl<QuestionKind>
                            value={question.kind}
                            options={kindOptions}
                            ariaLabel={t("editor.quiz.kind")}
                            disabled={locked}
                            testId={`editor-question-${qi}-kind`}
                            onChange={(kind) => state.edit((d) => setKind(d, qi, kind))}
                        />
                        <BilingualTextField
                            label={t("editor.quiz.questionText")}
                            value={question.text}
                            valueAr={question.textAr}
                            multiline
                            minRows={2}
                            maxRows={4}
                            disabled={locked}
                            onChange={(text) => state.edit((d) => updateQuestionText(d, qi, { text }))}
                            onChangeAr={(textAr) => state.edit((d) => updateQuestionText(d, qi, { textAr }))}
                            error={message(`questions[${qi}].text`)}
                            errorAr={message(`questions[${qi}].textAr`)}
                            testId={`editor-question-${qi}-text`}
                        />
                        {question.options.map((option, oi) => (
                            <Box
                                key={option.key}
                                data-testid={`editor-option-${qi}-${oi}`}
                                sx={{ display: "flex", alignItems: "flex-start", gap: 0.5 }}
                            >
                                <Control
                                    checked={option.correct}
                                    disabled={locked}
                                    onChange={() => state.edit((d) => toggleCorrect(d, qi, oi))}
                                    inputProps={{ "aria-label": t("editor.quiz.correctAnswer", { n: oi + 1 }) }}
                                    data-testid={`editor-option-${qi}-${oi}-correct`}
                                    sx={{ mt: 0.5 }}
                                />
                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                    <BilingualTextField
                                        label={t("editor.quiz.optionN", { n: oi + 1 })}
                                        value={option.text}
                                        valueAr={option.textAr}
                                        disabled={locked}
                                        onChange={(text) => state.edit((d) => updateOptionText(d, qi, oi, { text }))}
                                        onChangeAr={(textAr) =>
                                            state.edit((d) => updateOptionText(d, qi, oi, { textAr }))
                                        }
                                        error={
                                            message(`questions[${qi}].options[${oi}].text`) ??
                                            message(`questions[${qi}].options[${oi}].correct`)
                                        }
                                        errorAr={message(`questions[${qi}].options[${oi}].textAr`)}
                                        testId={`editor-option-${qi}-${oi}-text`}
                                    />
                                </Box>
                                <IconButton
                                            aria-label={t("editor.quiz.removeOption")}
                                    disabled={locked || question.options.length <= MIN_OPTIONS}
                                    onClick={() => state.edit((d) => removeOption(d, qi, oi))}
                                    sx={{ mt: 0.5 }}
                                >
                                    <DeleteOutlineRoundedIcon fontSize="small" />
                                </IconButton>
                            </Box>
                        ))}
                        {optionsMessage !== undefined && (
                            <Typography color="error" variant="body2" role="alert">
                                {optionsMessage}
                            </Typography>
                        )}
                        <Box>
                            <Button
                                    startIcon={<AddRoundedIcon />}
                                disabled={locked || question.options.length >= MAX_OPTIONS}
                                onClick={() => state.edit((d) => addOption(d, qi))}
                                sx={ADMIN_PILL_BUTTON_SX}
                            >
                                {t("editor.quiz.addOption")}
                            </Button>
                        </Box>
                    </Box>
                );
            })}
            <Box>
                <Button
                    variant="outlined"
                    startIcon={<AddRoundedIcon />}
                    disabled={locked || draft.questions.length >= MAX_QUESTIONS}
                    onClick={() => state.edit(addQuestion)}
                    sx={ADMIN_PILL_BUTTON_SX}
                    data-testid="editor-quiz-add-question"
                >
                    {t("editor.quiz.addQuestion")}
                </Button>
            </Box>
            {!state.valid && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="editor-quiz-invalid">
                    {t("editor.quiz.invalid")}
                </Typography>
            )}
            {state.failed && (
                <Alert severity="error" role="alert">
                    {t("editor.quiz.failed")}
                </Alert>
            )}
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Button
                    variant="contained"
                    disabled={locked || state.saving || !state.valid || !state.dirty}
                    onClick={() => void state.save()}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="editor-quiz-save"
                >
                    {t("editor.quiz.save")}
                </Button>
                <Button
                    color="error"
                    disabled={locked || state.saving}
                    onClick={() => setConfirmRemove(true)}
                    sx={ADMIN_PILL_BUTTON_SX}
                    data-testid="editor-quiz-remove"
                >
                    {t("editor.quiz.remove")}
                </Button>
            </Box>
            <ConfirmSheet
                open={confirmRemove}
                title={t("editor.quiz.removeConfirm")}
                confirmLabel={t("editor.quiz.remove")}
                cancelLabel={t("editor.cancel")}
                testId="editor-quiz-confirm"
                onCancel={() => setConfirmRemove(false)}
                onConfirm={() => {
                    setConfirmRemove(false);
                    void state.remove();
                }}
            />
        </Box>
    );
}
