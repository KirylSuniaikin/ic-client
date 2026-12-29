// The quiz builder's state; it saves on its own, independent of the lesson's Save.
import { useCallback, useEffect, useRef, useState } from "react";
import type { LearningContentApi } from "../../api";
import { LearningApiError } from "../../types";
import type { LessonEditTO } from "../../types";
import { isQuizDirty, newQuizDraft, quizDraftOf, toUpsertQuizRequest, validateQuizDraft } from "../utils/quizDraft";
import type { QuizDraft } from "../utils/quizDraft";
import type { FieldErrors } from "../utils/lessonDraft";

export interface LessonQuizEditorState {
    draft: QuizDraft | null;
    dirty: boolean;
    valid: boolean;
    saving: boolean;
    /** The server's field error; the client's rules only gate Save (a summary line says why). */
    fieldErrors: FieldErrors;
    failed: boolean;
    edit: (change: (draft: QuizDraft) => QuizDraft) => void;
    addQuiz: () => void;
    save: () => Promise<void>;
    remove: () => Promise<void>;
}

export function useLessonQuizEditor(
    api: LearningContentApi,
    lesson: LessonEditTO | null,
    onLesson: (lesson: LessonEditTO) => void
): LessonQuizEditorState {
    const lessonId = lesson?.id ?? null;
    const savedQuiz = lesson?.quiz ?? null;
    const [draft, setDraft] = useState<QuizDraft | null>(() => (savedQuiz === null ? null : quizDraftOf(savedQuiz)));
    const [saving, setSaving] = useState(false);
    const [serverErrors, setServerErrors] = useState<FieldErrors>({});
    const [failed, setFailed] = useState(false);
    const mounted = useRef(true);
    const shownFor = useRef<string | null>(lessonId);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    // Another lesson loaded into the same editor: start from its quiz.
    useEffect(() => {
        if (shownFor.current === lessonId) return;
        shownFor.current = lessonId;
        setDraft(savedQuiz === null ? null : quizDraftOf(savedQuiz));
        setServerErrors({});
    }, [lessonId, savedQuiz]);

    const edit = useCallback((change: (current: QuizDraft) => QuizDraft): void => {
        setDraft((current) => (current === null ? current : change(current)));
        setServerErrors({});
        setFailed(false);
    }, []);

    const addQuiz = useCallback((): void => setDraft(newQuizDraft()), []);

    const save = useCallback(async (): Promise<void> => {
        if (lessonId === null || draft === null || Object.keys(validateQuizDraft(draft)).length > 0) return;
        setSaving(true);
        setFailed(false);
        setServerErrors({});
        try {
            const saved = await api.saveQuiz(lessonId, toUpsertQuizRequest(draft));
            if (!mounted.current) return;
            onLesson(saved);
            setDraft(saved.quiz === null ? null : quizDraftOf(saved.quiz));
        } catch (failure) {
            if (!mounted.current) return;
            if (failure instanceof LearningApiError && failure.code === "invalid_request" && failure.field !== null)
                setServerErrors({ [failure.field]: "invalid" });
            else setFailed(true);
        } finally {
            if (mounted.current) setSaving(false);
        }
    }, [api, draft, lessonId, onLesson]);

    const remove = useCallback(async (): Promise<void> => {
        if (lessonId === null) return;
        setSaving(true);
        setFailed(false);
        try {
            if (savedQuiz !== null) onLesson(await api.deleteQuiz(lessonId));
            if (mounted.current) setDraft(null);
        } catch {
            if (mounted.current) setFailed(true);
        } finally {
            if (mounted.current) setSaving(false);
        }
    }, [api, lessonId, onLesson, savedQuiz]);

    const clientErrors = draft === null ? {} : validateQuizDraft(draft);
    return {
        draft,
        dirty: draft !== null && isQuizDirty(draft, savedQuiz),
        valid: Object.keys(clientErrors).length === 0,
        saving,
        fieldErrors: serverErrors,
        failed,
        edit,
        addQuiz,
        save,
        remove,
    };
}
