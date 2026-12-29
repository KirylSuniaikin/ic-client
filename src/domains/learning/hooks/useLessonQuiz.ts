import { useCallback, useState } from "react";
import { submitQuiz } from "../api";
import { LearningApiError } from "../types";
import type { LearnerQuizTO, LessonProgressTO, LessonSource, QuestionKind, QuizResultTO } from "../types";

export type QuizAnswers = Record<string, string[]>;
export type QuizErrorCode = "too_many_attempts" | "quiz_changed" | "generic";

export interface UseLessonQuizResult {
    answers: QuizAnswers;
    toggle: (questionId: string, optionId: string, kind: QuestionKind) => void;
    canSubmit: boolean;
    submitting: boolean;
    submit: () => Promise<void>;
    result: QuizResultTO | null;
    errorCode: QuizErrorCode | null;
    /** Clears the answers and the result so the questions show again. */
    retry: () => void;
}

function errorCodeOf(error: unknown): QuizErrorCode {
    if (error instanceof LearningApiError) {
        if (error.status === 429 && error.code === "too_many_attempts") return "too_many_attempts";
        if (error.status === 400 && error.code === "invalid_request" && error.field === "answers")
            return "quiz_changed";
    }
    return "generic";
}

/** Scoring happens on the server; this only collects choices and sends them. */
export function useLessonQuiz(
    source: LessonSource,
    lessonId: string,
    quiz: LearnerQuizTO,
    adoptProgress: (progress: LessonProgressTO) => void
): UseLessonQuizResult {
    const [answers, setAnswers] = useState<QuizAnswers>({});
    const [submitting, setSubmitting] = useState(false);
    const [result, setResult] = useState<QuizResultTO | null>(null);
    const [errorCode, setErrorCode] = useState<QuizErrorCode | null>(null);

    const toggle = useCallback((questionId: string, optionId: string, kind: QuestionKind): void => {
        setAnswers((prev) => {
            if (kind === "SINGLE") return { ...prev, [questionId]: [optionId] };
            const chosen = prev[questionId] ?? [];
            const next = chosen.includes(optionId) ? chosen.filter((id) => id !== optionId) : [...chosen, optionId];
            return { ...prev, [questionId]: next };
        });
    }, []);

    const canSubmit = quiz.questions.length > 0 && quiz.questions.every((q) => (answers[q.id]?.length ?? 0) > 0);

    const submit = useCallback(async (): Promise<void> => {
        if (!canSubmit || submitting) return;
        setSubmitting(true);
        setErrorCode(null);
        try {
            const body = { answers: quiz.questions.map((q) => ({ questionId: q.id, optionIds: answers[q.id] ?? [] })) };
            const scored = await submitQuiz(source, lessonId, body);
            setResult(scored);
            adoptProgress(scored.progress);
        } catch (e: unknown) {
            setErrorCode(errorCodeOf(e));
        } finally {
            setSubmitting(false);
        }
    }, [canSubmit, submitting, quiz, answers, source, lessonId, adoptProgress]);

    const retry = useCallback((): void => {
        setAnswers({});
        setResult(null);
        setErrorCode(null);
    }, []);

    return { answers, toggle, canSubmit, submitting, submit, result, errorCode, retry };
}
