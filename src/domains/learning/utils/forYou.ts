import type { CourseTO, LearningHomeTO, LessonCardTO, LessonSource } from "../types";

export interface CourseView {
    course: CourseTO;
    lessons: LessonCardTO[];
    doneCount: number;
    total: number;
    nextLesson: LessonCardTO | null;
}

export interface ForYouModel {
    startHere: CourseView[];
    continueLessons: LessonCardTO[];
    newLessons: LessonCardTO[];
    courses: CourseView[];
    moreLessons: LessonCardTO[];
    isEmpty: boolean;
}

export function lessonKey(source: LessonSource, id: string): string {
    return `${source}:${id}`;
}

const keyOf = (lesson: LessonCardTO): string => lessonKey(lesson.source, lesson.id);
const isDone = (lesson: LessonCardTO): boolean => lesson.progress.status === "COMPLETED";
const byPosition = (a: LessonCardTO, b: LessonCardTO): number => a.position - b.position;

function courseView(course: CourseTO, lessons: LessonCardTO[]): CourseView {
    const ordered = [...lessons].sort(byPosition);
    return {
        course,
        lessons: ordered,
        doneCount: ordered.filter(isDone).length,
        total: ordered.length,
        nextLesson: ordered.find((lesson) => !isDone(lesson)) ?? null,
    };
}

function allLessons(home: LearningHomeTO): LessonCardTO[] {
    return [...home.courses.flatMap((course) => course.lessons), ...home.lessons];
}

/** Every not-completed lesson exactly once: start-here courses, continue, new, other courses, loose lessons. */
export function buildForYou(home: LearningHomeTO): ForYouModel {
    const shown = new Set<string>();
    const startHere: CourseView[] = [];
    for (const course of home.courses) {
        if (!course.startHere) continue;
        const view = courseView(course, course.lessons);
        if (view.nextLesson === null) continue;
        startHere.push(view);
        view.lessons.forEach((lesson) => shown.add(keyOf(lesson)));
    }

    const open = allLessons(home).filter((lesson) => !shown.has(keyOf(lesson)));
    const continueLessons = open
        .filter((lesson) => lesson.progress.status === "IN_PROGRESS")
        .sort((a, b) => (b.progress.updatedAt ?? "").localeCompare(a.progress.updatedAt ?? ""));
    continueLessons.forEach((lesson) => shown.add(keyOf(lesson)));

    const fresh = (lesson: LessonCardTO): boolean =>
        !shown.has(keyOf(lesson)) && lesson.progress.status === "NOT_STARTED";
    const newLessons = open.filter((lesson) => lesson.isNew && fresh(lesson));
    newLessons.forEach((lesson) => shown.add(keyOf(lesson)));

    const courses: CourseView[] = [];
    for (const course of home.courses) {
        if (course.startHere) continue;
        const remaining = course.lessons.filter(fresh);
        if (remaining.length === 0) continue;
        courses.push(courseView(course, remaining));
        remaining.forEach((lesson) => shown.add(keyOf(lesson)));
    }

    const moreLessons = home.lessons.filter(fresh);
    const isEmpty = allLessons(home).length === 0;
    return { startHere, continueLessons, newLessons, courses, moreLessons, isEmpty };
}

/** Every completed lesson, newest completion first. */
export function buildDone(home: LearningHomeTO): LessonCardTO[] {
    return allLessons(home)
        .filter(isDone)
        .sort((a, b) => (b.progress.completedAt ?? "").localeCompare(a.progress.completedAt ?? ""));
}

function forYouOrder(model: ForYouModel): LessonCardTO[] {
    const fromCourse = (view: CourseView): LessonCardTO[] => view.lessons.filter((lesson) => !isDone(lesson));
    return [
        ...model.startHere.flatMap(fromCourse),
        ...model.continueLessons,
        ...model.newLessons,
        ...model.courses.flatMap((view) => view.lessons),
        ...model.moreLessons,
    ];
}

/** The next not-completed lesson of the same course by position, else the first lesson of the For you order that is not this one. */
export function nextLesson(home: LearningHomeTO, card: LessonCardTO): LessonCardTO | null {
    const own = home.courses.find((course) => course.id === card.courseId && course.source === card.source);
    if (own !== undefined) {
        const next = [...own.lessons]
            .sort(byPosition)
            .find((lesson) => lesson.position > card.position && !isDone(lesson) && keyOf(lesson) !== keyOf(card));
        if (next !== undefined) return next;
    }
    return forYouOrder(buildForYou(home)).find((lesson) => keyOf(lesson) !== keyOf(card) && !isDone(lesson)) ?? null;
}
