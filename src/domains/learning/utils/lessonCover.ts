import type { LessonEditTO } from "../types";

export type LessonCoverKind = "video" | "steps";

export function lessonCoverKind(hasVideo: boolean): LessonCoverKind {
    return hasVideo ? "video" : "steps";
}

/** The editor-side twin of the server's `coverPath`: poster, else the first step that has a picture. */
export function editLessonCoverPath(lesson: LessonEditTO): string | null {
    if (lesson.posterPath !== null) return lesson.posterPath;
    return lesson.steps.find((step) => step.imagePath !== null)?.imagePath ?? null;
}
