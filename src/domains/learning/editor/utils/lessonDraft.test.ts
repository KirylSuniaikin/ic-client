import { describe, it, expect } from "@jest/globals";
import { COURSE_A, LESSON_1, makeEditLesson, makeLibrary } from "../editorFixtures.testutil";
import {
    addStep,
    draftFromLesson,
    emptyDraft,
    isDraftDirty,
    moveStep,
    nextPosition,
    publishProblems,
    removeStep,
    toUpsertRequest,
    updateStep,
    validateLessonDraft,
} from "./lessonDraft";
import type { LessonDraft } from "./lessonDraft";

const LIMITS = { maxSteps: 30 };

function filled(overrides: Partial<LessonDraft> = {}): LessonDraft {
    return { ...emptyDraft(null, 0), title: "Title", audiences: ["WAITER"], ...overrides };
}

function withSteps(count: number): LessonDraft {
    let draft = filled();
    for (let i = 0; i < count; i += 1) draft = updateStep(addStep(draft, { maxSteps: 99 }), i, { text: `s${i}` });
    return draft;
}

describe("toUpsertRequest", () => {
    it("trims, turns blank Arabic into null and an empty minutes field into null", () => {
        const request = toUpsertRequest(
            filled({ title: "  Hello  ", titleAr: "   ", summary: " Sum ", summaryAr: "", estimatedMinutes: "" })
        );

        expect(request).toMatchObject({
            title: "Hello",
            titleAr: null,
            summary: "Sum",
            summaryAr: null,
            estimatedMinutes: null,
            published: false,
        });
    });

    it("sends minutes as a number and never sends client step keys", () => {
        const draft = updateStep(addStep(filled({ estimatedMinutes: "12" }), LIMITS), 0, {
            text: " Step ",
            textAr: "",
            imageId: "img",
        });

        const request = toUpsertRequest(draft);

        expect(request.estimatedMinutes).toBe(12);
        expect(request.steps).toEqual([{ text: "Step", textAr: null, imageId: "img" }]);
    });
});

describe("validateLessonDraft", () => {
    it("accepts a filled draft", () => {
        expect(validateLessonDraft(filled(), LIMITS)).toEqual({});
    });

    it("uses the server's field paths and limits", () => {
        const errors = validateLessonDraft(
            filled({
                title: "",
                titleAr: "x".repeat(121),
                summary: "x".repeat(501),
                summaryAr: "x".repeat(501),
                estimatedMinutes: "121",
                audiences: ["WAITER", "CASHIER", "KITCHEN", "MANAGER", "OWNER", "INSTALLER"],
            }),
            LIMITS
        );

        expect(errors).toEqual({
            title: "required",
            titleAr: "titleTooLong",
            summary: "summaryTooLong",
            summaryAr: "summaryTooLong",
            estimatedMinutes: "minutesRange",
            audiences: "audiencesMax",
        });
    });

    it("checks the title length, minutes bounds and step text", () => {
        expect(validateLessonDraft(filled({ title: "x".repeat(121) }), LIMITS).title).toBe("titleTooLong");
        expect(validateLessonDraft(filled({ estimatedMinutes: "0" }), LIMITS).estimatedMinutes).toBe("minutesRange");
        expect(validateLessonDraft(filled({ estimatedMinutes: "1.5" }), LIMITS).estimatedMinutes).toBe("minutesRange");
        expect(validateLessonDraft(filled({ estimatedMinutes: "120" }), LIMITS)).toEqual({});
        const long = updateStep(addStep(filled(), LIMITS), 0, { text: "x".repeat(2001), textAr: "y".repeat(2001) });
        expect(validateLessonDraft(long, LIMITS)).toEqual({
            "steps[0].text": "stepTooLong",
            "steps[0].textAr": "stepTooLong",
        });
        expect(validateLessonDraft(addStep(filled(), LIMITS), LIMITS)).toEqual({ "steps[0].text": "required" });
    });

    it("refuses more steps than the limit", () => {
        expect(validateLessonDraft(withSteps(3), { maxSteps: 2 }).steps).toBe("stepsMax");
    });
});

describe("publishProblems", () => {
    const ready = makeEditLesson(LESSON_1, {
        video: { id: "v", status: "READY", sizeBytes: 1, durationSeconds: 5, width: null, height: null },
        steps: [],
    });
    const uploading = makeEditLesson(LESSON_1, {
        video: { id: "v", status: "UPLOADING", sizeBytes: 1, durationSeconds: 5, width: null, height: null },
        steps: [],
    });

    it("lists a missing title, audience and content", () => {
        expect(publishProblems(emptyDraft(null, 0), null)).toEqual(["noTitle", "noAudience", "noContent"]);
    });

    it("counts a READY video or a step as content, but not an UPLOADING video", () => {
        expect(publishProblems(filled(), ready)).toEqual([]);
        expect(publishProblems(filled(), uploading)).toEqual(["noContent"]);
        expect(publishProblems(withSteps(1), null)).toEqual([]);
    });
});

describe("isDraftDirty", () => {
    const lesson = makeEditLesson(LESSON_1, { title: "Saved", audiences: ["WAITER"] });

    it("is clean right after loading and dirty after an edit", () => {
        const draft = draftFromLesson(lesson);

        expect(isDraftDirty(draft, lesson)).toBe(false);
        expect(isDraftDirty({ ...draft, title: "Changed" }, lesson)).toBe(true);
        expect(isDraftDirty({ ...draft, published: true }, lesson)).toBe(true);
    });

    it("ignores surrounding blanks and treats a blank Arabic field as unchanged", () => {
        const draft = draftFromLesson(lesson);

        expect(isDraftDirty({ ...draft, title: " Saved ", titleAr: "  " }, lesson)).toBe(false);
    });

    it("treats a new lesson as dirty once anything is entered", () => {
        expect(isDraftDirty(emptyDraft(COURSE_A, 3), null)).toBe(false);
        expect(isDraftDirty({ ...emptyDraft(COURSE_A, 3), title: "x" }, null)).toBe(true);
    });
});

describe("step operations", () => {
    it("adds up to the limit, removes, moves and updates", () => {
        const two = withSteps(2);

        expect(addStep(two, { maxSteps: 2 })).toBe(two);
        expect(removeStep(two, 0).steps.map((s) => s.text)).toEqual(["s1"]);
        expect(moveStep(two, 0, 1).steps.map((s) => s.text)).toEqual(["s1", "s0"]);
        expect(moveStep(two, 0, -1)).toBe(two);
        expect(updateStep(two, 1, { text: "z" }).steps[1].text).toBe("z");
        expect(new Set(two.steps.map((s) => s.key)).size).toBe(2);
    });
});

describe("nextPosition", () => {
    const library = makeLibrary({ lessons: [makeEditLesson(LESSON_1, { courseId: COURSE_A, position: 4 })] });

    it("is the highest position in the course plus one, 0 for an empty course or no course", () => {
        expect(nextPosition(library, COURSE_A)).toBe(5);
        expect(nextPosition(library, "other")).toBe(0);
        expect(nextPosition(library, null)).toBe(0);
    });
});
