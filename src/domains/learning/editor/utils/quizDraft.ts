// The quiz builder's state and its pure edits. Rules and field paths mirror LearningPolicy.validateQuiz.
import type { FieldErrors } from "./lessonDraft";
import type { QuestionKind, QuizEditTO, UpsertQuizRequest } from "../../types";

export const MAX_QUESTIONS = 20;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
export const MAX_QUESTION_TEXT = 300;
export const MAX_OPTION_TEXT = 200;
export const DEFAULT_PASS_PERCENT = 70;

export interface OptionDraft {
    /** Client key for React lists, never sent. */
    key: string;
    text: string;
    textAr: string;
    correct: boolean;
}

export interface QuestionDraft {
    key: string;
    kind: QuestionKind;
    text: string;
    textAr: string;
    options: OptionDraft[];
}

export interface QuizDraft {
    passPercent: string;
    questions: QuestionDraft[];
}

let keySeq = 0;

function nextKey(prefix: string): string {
    keySeq += 1;
    return `${prefix}-${keySeq}`;
}

export function emptyOption(): OptionDraft {
    return { key: nextKey("option"), text: "", textAr: "", correct: false };
}

export function emptyQuestion(): QuestionDraft {
    return { key: nextKey("question"), kind: "SINGLE", text: "", textAr: "", options: [emptyOption(), emptyOption()] };
}

export function newQuizDraft(): QuizDraft {
    return { passPercent: String(DEFAULT_PASS_PERCENT), questions: [emptyQuestion()] };
}

export function quizDraftOf(quiz: QuizEditTO): QuizDraft {
    return {
        passPercent: String(quiz.passPercent),
        questions: quiz.questions.map((question) => ({
            key: nextKey("question"),
            kind: question.kind,
            text: question.text,
            textAr: question.textAr ?? "",
            options: question.options.map((option) => ({
                key: nextKey("option"),
                text: option.text,
                textAr: option.textAr ?? "",
                correct: option.correct,
            })),
        })),
    };
}

function withQuestion(draft: QuizDraft, index: number, change: (question: QuestionDraft) => QuestionDraft): QuizDraft {
    return { ...draft, questions: draft.questions.map((question, i) => (i === index ? change(question) : question)) };
}

export function addQuestion(draft: QuizDraft): QuizDraft {
    if (draft.questions.length >= MAX_QUESTIONS) return draft;
    return { ...draft, questions: [...draft.questions, emptyQuestion()] };
}

export function removeQuestion(draft: QuizDraft, index: number): QuizDraft {
    return { ...draft, questions: draft.questions.filter((_question, i) => i !== index) };
}

export function moveQuestion(draft: QuizDraft, index: number, delta: -1 | 1): QuizDraft {
    const target = index + delta;
    if (index < 0 || index >= draft.questions.length || target < 0 || target >= draft.questions.length) return draft;
    const questions = [...draft.questions];
    [questions[index], questions[target]] = [questions[target], questions[index]];
    return { ...draft, questions };
}

/** MULTI to SINGLE keeps only the first correct option. */
export function setKind(draft: QuizDraft, index: number, kind: QuestionKind): QuizDraft {
    return withQuestion(draft, index, (question) => {
        if (question.kind === kind) return question;
        const firstCorrect = question.options.findIndex((option) => option.correct);
        const options =
            kind === "SINGLE"
                ? question.options.map((option, i) => ({ ...option, correct: i === firstCorrect }))
                : question.options;
        return { ...question, kind, options };
    });
}

export function addOption(draft: QuizDraft, questionIndex: number): QuizDraft {
    return withQuestion(draft, questionIndex, (question) =>
        question.options.length >= MAX_OPTIONS
            ? question
            : { ...question, options: [...question.options, emptyOption()] }
    );
}

export function removeOption(draft: QuizDraft, questionIndex: number, optionIndex: number): QuizDraft {
    return withQuestion(draft, questionIndex, (question) =>
        question.options.length <= MIN_OPTIONS
            ? question
            : { ...question, options: question.options.filter((_o, i) => i !== optionIndex) }
    );
}

/** SINGLE replaces the correct option, MULTI toggles it. */
export function toggleCorrect(draft: QuizDraft, questionIndex: number, optionIndex: number): QuizDraft {
    return withQuestion(draft, questionIndex, (question) => ({
        ...question,
        options: question.options.map((option, i) => {
            if (question.kind === "SINGLE") return { ...option, correct: i === optionIndex };
            return i === optionIndex ? { ...option, correct: !option.correct } : option;
        }),
    }));
}

export function updateQuestionText(
    draft: QuizDraft,
    questionIndex: number,
    patch: Partial<Pick<QuestionDraft, "text" | "textAr">>
): QuizDraft {
    return withQuestion(draft, questionIndex, (question) => ({ ...question, ...patch }));
}

export function updateOptionText(
    draft: QuizDraft,
    questionIndex: number,
    optionIndex: number,
    patch: Partial<Pick<OptionDraft, "text" | "textAr">>
): QuizDraft {
    return withQuestion(draft, questionIndex, (question) => ({
        ...question,
        options: question.options.map((option, i) => (i === optionIndex ? { ...option, ...patch } : option)),
    }));
}

export function setPassPercent(draft: QuizDraft, passPercent: string): QuizDraft {
    return { ...draft, passPercent };
}

function trimmedOrNull(value: string): string | null {
    const text = value.trim();
    return text === "" ? null : text;
}

export function toUpsertQuizRequest(draft: QuizDraft): UpsertQuizRequest {
    return {
        passPercent: Number(draft.passPercent),
        questions: draft.questions.map((question) => ({
            kind: question.kind,
            text: question.text.trim(),
            textAr: trimmedOrNull(question.textAr),
            options: question.options.map((option) => ({
                text: option.text.trim(),
                textAr: trimmedOrNull(option.textAr),
                correct: option.correct,
            })),
        })),
    };
}

export function isQuizDirty(draft: QuizDraft, quiz: QuizEditTO | null): boolean {
    const baseline = quiz === null ? null : toUpsertQuizRequest(quizDraftOf(quiz));
    return JSON.stringify(toUpsertQuizRequest(draft)) !== JSON.stringify(baseline);
}

/** Field path (the server's) to the `learning:editor.errors.*` key. */
export function validateQuizDraft(draft: QuizDraft): FieldErrors {
    const errors: FieldErrors = {};
    const pass = Number(draft.passPercent);
    if (draft.passPercent.trim() === "" || !Number.isInteger(pass) || pass < 1 || pass > 100)
        errors.passPercent = "passRange";
    if (draft.questions.length === 0 || draft.questions.length > MAX_QUESTIONS) errors.questions = "questionsRange";
    draft.questions.forEach((question, i) => {
        const base = `questions[${i}]`;
        if (question.text.trim() === "") errors[`${base}.text`] = "required";
        else if (question.text.trim().length > MAX_QUESTION_TEXT) errors[`${base}.text`] = "questionTooLong";
        if (question.textAr.trim().length > MAX_QUESTION_TEXT) errors[`${base}.textAr`] = "questionTooLong";
        if (question.options.length < MIN_OPTIONS || question.options.length > MAX_OPTIONS)
            errors[`${base}.options`] = "optionsRange";
        question.options.forEach((option, j) => {
            const path = `${base}.options[${j}]`;
            if (option.text.trim() === "") errors[`${path}.text`] = "required";
            else if (option.text.trim().length > MAX_OPTION_TEXT) errors[`${path}.text`] = "optionTooLong";
            if (option.textAr.trim().length > MAX_OPTION_TEXT) errors[`${path}.textAr`] = "optionTooLong";
        });
        const correct = question.options.filter((option) => option.correct).length;
        const wrong = question.kind === "SINGLE" ? correct !== 1 : correct < 1;
        if (wrong) errors[`${base}.options`] = question.kind === "SINGLE" ? "oneCorrect" : "someCorrect";
    });
    return errors;
}
