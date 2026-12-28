import { describe, it, expect } from "@jest/globals";
import {
    clampPosition,
    formatDuration,
    lessonDurationMinutes,
    lessonMetaParts,
    lessonProgressFraction,
    resumePosition,
} from "./lessonProgress";
import { makeDetail, makeLesson, makeProgress, makeQuiz, makeVideoDetail, ID_A } from "../learningFixtures.testutil";

describe("lessonProgressFraction", () => {
    it("is 1 for a completed lesson", () => {
        expect(lessonProgressFraction(makeVideoDetail(), makeProgress({ status: "COMPLETED" }))).toBe(1);
    });

    it("measures a video against 90 % of its duration", () => {
        expect(lessonProgressFraction(makeVideoDetail({}, 100), makeProgress({ watchedSeconds: 40.5 }))).toBeCloseTo(
            0.45
        );
        expect(lessonProgressFraction(makeVideoDetail({}, 100), makeProgress({ watchedSeconds: 500 }))).toBe(1);
    });

    it("counts steps from the last one seen", () => {
        const detail = makeDetail({
            steps: Array.from({ length: 5 }, (_v, index) => ({ index, text: "t", textAr: null, imagePath: null })),
        });

        expect(lessonProgressFraction(detail, makeProgress({ lastStep: 1 }))).toBeCloseTo(0.4);
        expect(lessonProgressFraction(detail, makeProgress())).toBe(0);
    });

    it("gives a quiz 20 % of the bar", () => {
        const detail = { ...makeVideoDetail({}, 100), quiz: makeQuiz() };

        expect(lessonProgressFraction(detail, makeProgress({ watchedSeconds: 90 }))).toBeCloseTo(0.8);
        expect(lessonProgressFraction(detail, makeProgress({ watchedSeconds: 90, quizPassed: true }))).toBeCloseTo(1);
        expect(lessonProgressFraction(detail, makeProgress({ watchedSeconds: 45 }))).toBeCloseTo(0.4);
    });
});

describe("resumePosition", () => {
    it("resumes only in the middle of an open lesson", () => {
        expect(resumePosition(makeProgress({ positionSeconds: 5 }), 100)).toBe(0);
        expect(resumePosition(makeProgress({ positionSeconds: 96 }), 100)).toBe(0);
        expect(resumePosition(makeProgress({ status: "COMPLETED", positionSeconds: 50 }), 100)).toBe(0);
        expect(resumePosition(makeProgress({ positionSeconds: 50 }), 100)).toBe(50);
    });
});

describe("clampPosition", () => {
    it("keeps pings inside the server duration", () => {
        expect(clampPosition(-3, 100)).toBe(0);
        expect(clampPosition(12.9, 100)).toBe(12);
        expect(clampPosition(500, 99.2)).toBe(100);
    });
});

describe("formatDuration", () => {
    it.each([
        [59, "0:59"],
        [61, "1:01"],
        [3600, "1:00:00"],
        [3725, "1:02:05"],
        [0, "0:00"],
    ])("%s s is %s", (seconds, text) => {
        expect(formatDuration(seconds)).toBe(text);
    });
});

describe("lessonDurationMinutes", () => {
    it("lets the owner's minutes win over the video", () => {
        expect(lessonDurationMinutes({ estimatedMinutes: 2, videoSeconds: 27 })).toBe(2);
    });

    it("rounds the video length up when there are no owner minutes", () => {
        expect(lessonDurationMinutes({ estimatedMinutes: null, videoSeconds: 27 })).toBe(1);
        expect(lessonDurationMinutes({ estimatedMinutes: null, videoSeconds: 61 })).toBe(2);
    });

    it("is unknown without minutes or a positive video length", () => {
        expect(lessonDurationMinutes({ estimatedMinutes: null, videoSeconds: null })).toBeNull();
        expect(lessonDurationMinutes({ estimatedMinutes: null, videoSeconds: 0 })).toBeNull();
    });
});

describe("lessonMetaParts", () => {
    it("rounds video minutes up, then falls back to estimated minutes and steps", () => {
        expect(lessonMetaParts(makeLesson(ID_A, { hasVideo: true, videoSeconds: 61, hasQuiz: true }))).toEqual([
            { kind: "video", minutes: 2 },
            { kind: "quiz" },
        ]);
        expect(lessonMetaParts(makeLesson(ID_A, { estimatedMinutes: 5 }))).toEqual([{ kind: "minutes", minutes: 5 }]);
        expect(lessonMetaParts(makeLesson(ID_A, { stepCount: 5 }))).toEqual([{ kind: "steps", count: 5 }]);
    });

    it("shows the owner's minutes on a video lesson instead of the video length", () => {
        const card = makeLesson(ID_A, { hasVideo: true, videoSeconds: 27, estimatedMinutes: 2 });

        expect(lessonMetaParts(card)).toEqual([{ kind: "video", minutes: 2 }]);
    });

    it("shows a video without minutes when its length is unknown", () => {
        const card = makeLesson(ID_A, { hasVideo: true, videoSeconds: 0 });

        expect(lessonMetaParts(card)).toEqual([{ kind: "video", minutes: null }]);
    });
});
