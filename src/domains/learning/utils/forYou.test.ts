import { describe, it, expect } from "@jest/globals";
import { buildDone, buildForYou, nextLesson } from "./forYou";
import {
    COURSE_1,
    COURSE_2,
    ID_A,
    ID_B,
    ID_C,
    ID_D,
    makeCourse,
    makeHome,
    makeLesson,
    makeProgress,
} from "../learningFixtures.testutil";

const done = (at: string) => makeProgress({ status: "COMPLETED", completedAt: at });
const running = (at: string) => makeProgress({ status: "IN_PROGRESS", updatedAt: at });
const ids = (lessons: Array<{ id: string }>): string[] => lessons.map((l) => l.id);

describe("buildForYou", () => {
    it("shows every lesson once, in precedence order", () => {
        const startHere = makeCourse(
            COURSE_1,
            [
                makeLesson(ID_A, { position: 1, progress: done("2026-01-02T00:00:00Z") }),
                makeLesson(ID_B, { position: 2, isNew: true, progress: running("2026-01-05T00:00:00Z") }),
                makeLesson(ID_C, { position: 3, isNew: true }),
            ],
            { startHere: true }
        );
        const other = makeCourse(COURSE_2, [makeLesson("55555555-5555-4555-8555-555555555555", { position: 1 })]);
        const loose = makeLesson("66666666-6666-4666-8666-666666666666", { progress: running("2026-01-09T00:00:00Z") });
        const fresh = makeLesson("77777777-7777-4777-8777-777777777777", { isNew: true });
        const more = makeLesson("88888888-8888-4888-8888-888888888888");

        const model = buildForYou(makeHome({ courses: [startHere, other], lessons: [loose, fresh, more] }));

        expect(model.startHere).toHaveLength(1);
        expect(ids(model.startHere[0].lessons)).toEqual([ID_A, ID_B, ID_C]);
        expect(model.startHere[0].doneCount).toBe(1);
        expect(model.startHere[0].nextLesson?.id).toBe(ID_B);
        expect(ids(model.continueLessons)).toEqual([loose.id]);
        expect(ids(model.newLessons)).toEqual([fresh.id]);
        expect(ids(model.courses[0].lessons)).toEqual(["55555555-5555-4555-8555-555555555555"]);
        expect(ids(model.moreLessons)).toEqual([more.id]);
        expect(model.isEmpty).toBe(false);
    });

    it("sorts Continue by progress.updatedAt, newest first", () => {
        const older = makeLesson(ID_A, { progress: running("2026-01-01T00:00:00Z") });
        const newer = makeLesson(ID_B, { progress: running("2026-03-01T00:00:00Z") });

        expect(ids(buildForYou(makeHome({ lessons: [older, newer] })).continueLessons)).toEqual([ID_B, ID_A]);
    });

    it("omits a course with nothing left and a fully done start-here course", () => {
        const finishedStart = makeCourse(COURSE_1, [makeLesson(ID_A, { progress: done("2026-01-01T00:00:00Z") })], {
            startHere: true,
        });
        const finishedOther = makeCourse(COURSE_2, [makeLesson(ID_B, { progress: done("2026-01-01T00:00:00Z") })]);

        const model = buildForYou(makeHome({ courses: [finishedStart, finishedOther] }));

        expect(model.startHere).toEqual([]);
        expect(model.courses).toEqual([]);
        expect(model.isEmpty).toBe(false);
    });

    it("keeps an in-progress lesson of a plain course in Continue only", () => {
        const course = makeCourse(COURSE_2, [
            makeLesson(ID_A, { position: 1, progress: running("2026-01-01T00:00:00Z") }),
            makeLesson(ID_B, { position: 2 }),
        ]);

        const model = buildForYou(makeHome({ courses: [course] }));

        expect(ids(model.continueLessons)).toEqual([ID_A]);
        expect(ids(model.courses[0].lessons)).toEqual([ID_B]);
    });

    it("is empty only when there are no lessons at all", () => {
        expect(buildForYou(makeHome()).isEmpty).toBe(true);
    });
});

describe("buildDone", () => {
    it("lists completed lessons of courses and loose, newest completion first", () => {
        const course = makeCourse(COURSE_1, [
            makeLesson(ID_A, { progress: done("2026-01-01T00:00:00Z") }),
            makeLesson(ID_B),
        ]);
        const loose = [
            makeLesson(ID_C, { progress: done("2026-02-01T00:00:00Z") }),
            makeLesson(ID_D, { progress: done("2026-01-15T00:00:00Z") }),
        ];

        expect(ids(buildDone(makeHome({ courses: [course], lessons: loose })))).toEqual([ID_C, ID_D, ID_A]);
    });
});

describe("nextLesson", () => {
    it("takes the next not-completed lesson of the same course by position", () => {
        const course = makeCourse(COURSE_1, [
            makeLesson(ID_A, { position: 1 }),
            makeLesson(ID_B, { position: 2, progress: done("2026-01-01T00:00:00Z") }),
            makeLesson(ID_C, { position: 3 }),
        ]);
        const home = makeHome({ courses: [course] });

        expect(nextLesson(home, course.lessons[0])?.id).toBe(ID_C);
    });

    it("falls back to the first lesson of the For you order that is not this one", () => {
        const last = makeCourse(COURSE_1, [makeLesson(ID_A, { position: 1 })]);
        const loose = makeLesson(ID_B);
        const home = makeHome({ courses: [last], lessons: [loose] });

        expect(nextLesson(home, last.lessons[0])?.id).toBe(ID_B);
    });

    it("is null when nothing else is open", () => {
        const only = makeLesson(ID_A);

        expect(nextLesson(makeHome({ lessons: [only] }), only)).toBeNull();
    });
});
