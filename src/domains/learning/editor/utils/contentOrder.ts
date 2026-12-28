// Pure edits of the order being composed in the library's reorder mode. Every function returns a new draft.
import type { ContentLibraryTO, ReorderContentRequest } from "../../types";

export interface OrderDraft {
    courseIds: string[];
    lessonsByCourse: Record<string, string[]>;
}

function byPosition<T extends { position: number }>(items: T[]): T[] {
    return [...items].sort((a, b) => a.position - b.position);
}

/** Courses by position, each with its lessons by position; loose lessons are not part of the order. */
export function orderDraftOf(library: ContentLibraryTO): OrderDraft {
    const courseIds = byPosition(library.courses).map((course) => course.id);
    const lessonsByCourse: Record<string, string[]> = {};
    courseIds.forEach((id) => {
        lessonsByCourse[id] = byPosition(library.lessons.filter((lesson) => lesson.courseId === id)).map(
            (lesson) => lesson.id
        );
    });
    return { courseIds, lessonsByCourse };
}

function swapped<T>(items: T[], index: number, delta: -1 | 1): T[] | null {
    const target = index + delta;
    if (index < 0 || index >= items.length || target < 0 || target >= items.length) return null;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
}

export function moveCourse(draft: OrderDraft, index: number, delta: -1 | 1): OrderDraft {
    const courseIds = swapped(draft.courseIds, index, delta);
    return courseIds === null ? draft : { ...draft, courseIds };
}

export function moveLessonInCourse(draft: OrderDraft, courseId: string, index: number, delta: -1 | 1): OrderDraft {
    const lessons = swapped(draft.lessonsByCourse[courseId] ?? [], index, delta);
    return lessons === null ? draft : { ...draft, lessonsByCourse: { ...draft.lessonsByCourse, [courseId]: lessons } };
}

export function isOrderDirty(draft: OrderDraft, library: ContentLibraryTO): boolean {
    const saved = orderDraftOf(library);
    if (draft.courseIds.some((id, i) => id !== saved.courseIds[i])) return true;
    return saved.courseIds.some((courseId) => {
        const a = draft.lessonsByCourse[courseId] ?? [];
        const b = saved.lessonsByCourse[courseId] ?? [];
        return a.length !== b.length || a.some((id, i) => id !== b[i]);
    });
}

/** `lessonIds` lists the lessons course by course, in the courses' order; the server keeps the index as the position. */
export function toReorderRequest(draft: OrderDraft): ReorderContentRequest {
    return {
        courseIds: [...draft.courseIds],
        lessonIds: draft.courseIds.flatMap((courseId) => draft.lessonsByCourse[courseId] ?? []),
    };
}
