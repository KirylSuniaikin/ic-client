// The lesson form's state and its pure edits. Limits and field paths mirror the backend's LearningPolicy.
import type {
    ContentLibraryTO,
    LearningAudience,
    LearningLimitsTO,
    LessonEditTO,
    StepEditTO,
    UpsertLessonRequest,
} from "../../types";

export const MAX_TITLE = 120;
export const MAX_SUMMARY = 500;
export const MAX_STEP_TEXT = 2000;
export const MAX_AUDIENCES = 5;
export const MAX_MINUTES = 120;

export interface StepDraft {
    /** Client key for React lists, never sent. */
    key: string;
    text: string;
    textAr: string;
    imageId: string | null;
    imagePath: string | null;
}

export interface LessonDraft {
    title: string;
    titleAr: string;
    summary: string;
    summaryAr: string;
    courseId: string | null;
    position: number;
    estimatedMinutes: string;
    audiences: LearningAudience[];
    posterImageId: string | null;
    posterPath: string | null;
    steps: StepDraft[];
    published: boolean;
}

/** Field path (the server's, e.g. `steps[0].text`) to the `learning:editor.errors.*` key. */
export type FieldErrors = Record<string, string>;

export type PublishProblem = "noTitle" | "noAudience" | "noContent";

let stepKeySeq = 0;

function nextStepKey(): string {
    stepKeySeq += 1;
    return `step-${stepKeySeq}`;
}

export function emptyStep(): StepDraft {
    return { key: nextStepKey(), text: "", textAr: "", imageId: null, imagePath: null };
}

export function emptyDraft(presetCourseId: string | null, position: number): LessonDraft {
    return {
        title: "",
        titleAr: "",
        summary: "",
        summaryAr: "",
        courseId: presetCourseId,
        position,
        estimatedMinutes: "",
        audiences: [],
        posterImageId: null,
        posterPath: null,
        steps: [],
        published: false,
    };
}

function stepOf(step: StepEditTO): StepDraft {
    return {
        key: nextStepKey(),
        text: step.text,
        textAr: step.textAr ?? "",
        imageId: step.imageId,
        imagePath: step.imagePath,
    };
}

export function draftFromLesson(lesson: LessonEditTO): LessonDraft {
    return {
        title: lesson.title,
        titleAr: lesson.titleAr ?? "",
        summary: lesson.summary ?? "",
        summaryAr: lesson.summaryAr ?? "",
        courseId: lesson.courseId,
        position: lesson.position,
        estimatedMinutes: lesson.estimatedMinutes === null ? "" : String(lesson.estimatedMinutes),
        audiences: [...lesson.audiences],
        posterImageId: lesson.posterImageId,
        posterPath: lesson.posterPath,
        steps: lesson.steps.map(stepOf),
        published: lesson.published,
    };
}

function trimmedOrNull(value: string): string | null {
    const text = value.trim();
    return text === "" ? null : text;
}

function minutesOf(value: string): number | null {
    const text = value.trim();
    return text === "" ? null : Number(text);
}

export function toUpsertRequest(draft: LessonDraft): UpsertLessonRequest {
    return {
        courseId: draft.courseId,
        position: draft.position,
        title: draft.title.trim(),
        titleAr: trimmedOrNull(draft.titleAr),
        summary: trimmedOrNull(draft.summary),
        summaryAr: trimmedOrNull(draft.summaryAr),
        audiences: [...draft.audiences],
        estimatedMinutes: minutesOf(draft.estimatedMinutes),
        posterImageId: draft.posterImageId,
        steps: draft.steps.map((step) => ({
            text: step.text.trim(),
            textAr: trimmedOrNull(step.textAr),
            imageId: step.imageId,
        })),
        published: draft.published,
    };
}

/** A new lesson is dirty once anything differs from the blank form it started as. */
export function isDraftDirty(draft: LessonDraft, lesson: LessonEditTO | null): boolean {
    const baseline = lesson === null ? emptyDraft(draft.courseId, draft.position) : draftFromLesson(lesson);
    return JSON.stringify(toUpsertRequest(draft)) !== JSON.stringify(toUpsertRequest(baseline));
}

function tooLong(value: string, max: number): boolean {
    return value.trim().length > max;
}

export function validateLessonDraft(draft: LessonDraft, limits: Pick<LearningLimitsTO, "maxSteps">): FieldErrors {
    const errors: FieldErrors = {};
    if (draft.title.trim() === "") errors.title = "required";
    else if (tooLong(draft.title, MAX_TITLE)) errors.title = "titleTooLong";
    if (tooLong(draft.titleAr, MAX_TITLE)) errors.titleAr = "titleTooLong";
    if (tooLong(draft.summary, MAX_SUMMARY)) errors.summary = "summaryTooLong";
    if (tooLong(draft.summaryAr, MAX_SUMMARY)) errors.summaryAr = "summaryTooLong";
    const minutes = minutesOf(draft.estimatedMinutes);
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES))
        errors.estimatedMinutes = "minutesRange";
    if (draft.audiences.length > MAX_AUDIENCES) errors.audiences = "audiencesMax";
    if (draft.steps.length > limits.maxSteps) errors.steps = "stepsMax";
    draft.steps.forEach((step, index) => {
        if (step.text.trim() === "") errors[`steps[${index}].text`] = "required";
        else if (tooLong(step.text, MAX_STEP_TEXT)) errors[`steps[${index}].text`] = "stepTooLong";
        if (tooLong(step.textAr, MAX_STEP_TEXT)) errors[`steps[${index}].textAr`] = "stepTooLong";
    });
    return errors;
}

/** Why the lesson cannot be published yet; only a READY video counts as content. */
export function publishProblems(draft: LessonDraft, lesson: LessonEditTO | null): PublishProblem[] {
    const problems: PublishProblem[] = [];
    if (draft.title.trim() === "") problems.push("noTitle");
    if (draft.audiences.length === 0) problems.push("noAudience");
    if (lesson?.video?.status !== "READY" && draft.steps.length === 0) problems.push("noContent");
    return problems;
}

export function addStep(draft: LessonDraft, limits: Pick<LearningLimitsTO, "maxSteps">): LessonDraft {
    if (draft.steps.length >= limits.maxSteps) return draft;
    return { ...draft, steps: [...draft.steps, emptyStep()] };
}

export function removeStep(draft: LessonDraft, index: number): LessonDraft {
    return { ...draft, steps: draft.steps.filter((_step, i) => i !== index) };
}

export function moveStep(draft: LessonDraft, index: number, delta: -1 | 1): LessonDraft {
    const target = index + delta;
    if (index < 0 || index >= draft.steps.length || target < 0 || target >= draft.steps.length) return draft;
    const steps = [...draft.steps];
    [steps[index], steps[target]] = [steps[target], steps[index]];
    return { ...draft, steps };
}

export function updateStep(draft: LessonDraft, index: number, patch: Partial<Omit<StepDraft, "key">>): LessonDraft {
    return { ...draft, steps: draft.steps.map((step, i) => (i === index ? { ...step, ...patch } : step)) };
}

/** Max position inside the course plus one; «No course» keeps 0 (loose lessons are not ordered). */
export function nextPosition(library: Pick<ContentLibraryTO, "lessons">, courseId: string | null): number {
    if (courseId === null) return 0;
    const positions = library.lessons.filter((lesson) => lesson.courseId === courseId).map((lesson) => lesson.position);
    return positions.length === 0 ? 0 : Math.max(...positions) + 1;
}
