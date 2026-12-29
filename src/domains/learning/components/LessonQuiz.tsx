import * as React from "react";
import { Box, Button, Checkbox, FormControlLabel, Radio, RadioGroup, Typography } from "@mui/material";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import HighlightOffIcon from "@mui/icons-material/HighlightOff";
import { useTranslation } from "react-i18next";
import { SECTION_CARD_SX } from "../../delivery/components/sheetStyles";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { localizedName } from "../utils/localizedName";
import { useLessonQuiz } from "../hooks/useLessonQuiz";
import type { QuizAnswers } from "../hooks/useLessonQuiz";
import type { LearnerQuestionTO, LearnerQuizTO, LessonProgressTO, LessonSource, QuizResultTO } from "../types";

const ERROR_KEY = { too_many_attempts: "tooManyAttempts", quiz_changed: "quizChanged", generic: "generic" } as const;

interface QuestionProps {
    index: number;
    question: LearnerQuestionTO;
    chosen: string[];
    onToggle: (optionId: string) => void;
}

function Question({ index, question, chosen, onToggle }: QuestionProps): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const multi = question.kind === "MULTI";
    const options = question.options.map((option) => (
        <FormControlLabel
            key={option.id}
            value={option.id}
            sx={{ display: "flex", mx: 0, minHeight: 44 }}
            control={
                multi ? (
                    <Checkbox checked={chosen.includes(option.id)} onChange={() => onToggle(option.id)} />
                ) : (
                    <Radio onChange={() => onToggle(option.id)} />
                )
            }
            label={
                <Typography dir="auto" sx={{ overflowWrap: "anywhere" }}>
                    {localizedName(option.text, option.textAr, i18n.language)}
                </Typography>
            }
        />
    ));
    return (
        <Box
            component="fieldset"
            data-testid={`quiz-question-${question.id}`}
            sx={{ ...SECTION_CARD_SX, m: 0, minWidth: 0 }}
        >
            <Typography
                component="legend"
                // Floated so the legend sits inside the card instead of cutting through its top border.
                sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere", px: 0, float: "left", width: "100%", mb: 0.5 }}
                dir="auto"
            >
                {`${index + 1}. ${localizedName(question.text, question.textAr, i18n.language)}`}
            </Typography>
            <Box sx={{ clear: "both" }} />
            {multi && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                    {t("quiz.chooseAll")}
                </Typography>
            )}
            {multi ? (
                options
            ) : (
                <RadioGroup name={question.id} value={chosen[0] ?? ""}>
                    {options}
                </RadioGroup>
            )}
        </Box>
    );
}

function ResultQuestion({
    index,
    question,
    answers,
    result,
}: {
    index: number;
    question: LearnerQuestionTO;
    answers: QuizAnswers;
    result: QuizResultTO;
}): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const outcome = result.questions.find((q) => q.questionId === question.id);
    const correctIds = outcome?.correctOptionIds ?? [];
    const chosen = answers[question.id] ?? [];
    const right = outcome?.correct === true;
    return (
        <Box data-testid={`quiz-result-${question.id}`} sx={SECTION_CARD_SX}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                {right ? (
                    <CheckCircleOutlineIcon color="success" fontSize="small" />
                ) : (
                    <HighlightOffIcon color="error" fontSize="small" />
                )}
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere", flex: 1 }} dir="auto">
                    {`${index + 1}. ${localizedName(question.text, question.textAr, i18n.language)}`}
                </Typography>
            </Box>
            <Typography variant="body2" sx={{ color: right ? "success.main" : "error.main" }}>
                {right ? t("quiz.correct") : t("quiz.wrong")}
            </Typography>
            {question.options.map((option) => {
                const isCorrect = correctIds.includes(option.id);
                const isChosen = chosen.includes(option.id);
                return (
                    <Box
                        key={option.id}
                        data-testid={isCorrect ? `quiz-option-correct-${option.id}` : `quiz-option-${option.id}`}
                        sx={{ display: "flex", alignItems: "center", gap: 1, py: 0.5 }}
                    >
                        {isCorrect ? (
                            <CheckCircleOutlineIcon color="success" fontSize="small" />
                        ) : (
                            <Box sx={{ width: 20 }} />
                        )}
                        <Typography
                            dir="auto"
                            sx={{ overflowWrap: "anywhere", flex: 1, fontWeight: isCorrect || isChosen ? 700 : 400 }}
                        >
                            {localizedName(option.text, option.textAr, i18n.language)}
                        </Typography>
                        {isChosen && (
                            <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>
                                {t("quiz.yourAnswer")}
                            </Typography>
                        )}
                    </Box>
                );
            })}
        </Box>
    );
}

interface LessonQuizProps {
    source: LessonSource;
    lessonId: string;
    quiz: LearnerQuizTO;
    adoptProgress: (progress: LessonProgressTO) => void;
    onClose: () => void;
}

export function LessonQuiz({ source, lessonId, quiz, adoptProgress, onClose }: LessonQuizProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const state = useLessonQuiz(source, lessonId, quiz, adoptProgress);
    const { result, errorCode } = state;
    const error =
        errorCode === null ? null : (
            <Typography color="error" role="alert" data-testid="quiz-error">
                {t(`errors.${ERROR_KEY[errorCode]}`)}
            </Typography>
        );

    if (result !== null) {
        return (
            <Box data-testid="quiz-result" sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <Box sx={{ ...SECTION_CARD_SX, textAlign: "center" }}>
                    <Typography sx={{ fontSize: 48, fontWeight: 800, lineHeight: 1.1, color: ADMIN_TEXT }}>
                        {t("quiz.score", { percent: result.scorePercent })}
                    </Typography>
                    <Typography sx={{ fontWeight: 700, color: result.passed ? "success.main" : "warning.main" }}>
                        {result.passed ? t("quiz.passed") : t("quiz.notPassed", { percent: result.passPercent })}
                    </Typography>
                </Box>
                {quiz.questions.map((question, index) => (
                    <ResultQuestion
                        key={question.id}
                        index={index}
                        question={question}
                        answers={state.answers}
                        result={result}
                    />
                ))}
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                    <Button
                        variant="outlined"
                        color="inherit"
                        sx={{ textTransform: "none", fontWeight: 600 }}
                        onClick={state.retry}
                    >
                        {t("quiz.retry")}
                    </Button>
                    <Button variant="contained" sx={{ textTransform: "none", fontWeight: 700 }} onClick={onClose}>
                        {t("quiz.backToLesson")}
                    </Button>
                </Box>
            </Box>
        );
    }

    return (
        <Box data-testid="quiz-questions" sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {quiz.questions.map((question, index) => (
                <Question
                    key={question.id}
                    index={index}
                    question={question}
                    chosen={state.answers[question.id] ?? []}
                    onToggle={(optionId) => state.toggle(question.id, optionId, question.kind)}
                />
            ))}
            {error}
            {errorCode !== "too_many_attempts" && (
                <Button
                    variant="contained"
                    disabled={!state.canSubmit || state.submitting}
                    onClick={() => void state.submit()}
                    sx={{ textTransform: "none", fontWeight: 700, alignSelf: "flex-start" }}
                >
                    {t("quiz.submit")}
                </Button>
            )}
        </Box>
    );
}
