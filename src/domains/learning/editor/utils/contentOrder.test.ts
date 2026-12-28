import { describe, it, expect } from "@jest/globals";
import {
    COURSE_A,
    COURSE_B,
    LESSON_1,
    LESSON_2,
    LESSON_3,
    makeEditCourse,
    makeEditLesson,
    makeLibrary,
} from "../editorFixtures.testutil";
import { isOrderDirty, moveCourse, moveLessonInCourse, orderDraftOf, toReorderRequest } from "./contentOrder";

const LOOSE = "44444444-4444-4444-8444-444444444444";
const library = makeLibrary({
    courses: [makeEditCourse(COURSE_B, { position: 1 }), makeEditCourse(COURSE_A, { position: 0 })],
    lessons: [
        makeEditLesson(LESSON_2, { courseId: COURSE_A, position: 1 }),
        makeEditLesson(LESSON_1, { courseId: COURSE_A, position: 0 }),
        makeEditLesson(LESSON_3, { courseId: COURSE_B, position: 0 }),
        makeEditLesson(LOOSE),
    ],
});

describe("contentOrder", () => {
    it("orders courses and their lessons by position and leaves loose lessons out", () => {
        const draft = orderDraftOf(library);

        expect(draft.courseIds).toEqual([COURSE_A, COURSE_B]);
        expect(draft.lessonsByCourse).toEqual({ [COURSE_A]: [LESSON_1, LESSON_2], [COURSE_B]: [LESSON_3] });
    });

    it("moves a course and a lesson, and ignores a move past either end", () => {
        const draft = orderDraftOf(library);

        expect(moveCourse(draft, 0, 1).courseIds).toEqual([COURSE_B, COURSE_A]);
        expect(moveCourse(draft, 0, -1)).toBe(draft);
        expect(moveCourse(draft, 1, 1)).toBe(draft);
        expect(moveLessonInCourse(draft, COURSE_A, 1, -1).lessonsByCourse[COURSE_A]).toEqual([LESSON_2, LESSON_1]);
        expect(moveLessonInCourse(draft, COURSE_B, 0, 1)).toBe(draft);
    });

    it("is dirty only while the order differs from the library", () => {
        const draft = orderDraftOf(library);
        const moved = moveCourse(draft, 0, 1);

        expect(isOrderDirty(draft, library)).toBe(false);
        expect(isOrderDirty(moved, library)).toBe(true);
        expect(isOrderDirty(moveCourse(moved, 0, 1), library)).toBe(false);
        expect(isOrderDirty(moveLessonInCourse(draft, COURSE_A, 0, 1), library)).toBe(true);
    });

    it("lists the lessons course by course in the request, without loose lessons", () => {
        const request = toReorderRequest(moveCourse(orderDraftOf(library), 0, 1));

        expect(request).toEqual({ courseIds: [COURSE_B, COURSE_A], lessonIds: [LESSON_3, LESSON_1, LESSON_2] });
    });
});
