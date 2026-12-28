import { describe, it, expect } from "@jest/globals";
import { editLessonCoverPath, lessonCoverKind } from "./lessonCover";
import { makeEditLesson } from "../editor/editorFixtures.testutil";
import { ID_A } from "../learningFixtures.testutil";

describe("lessonCoverKind", () => {
    it("names a video lesson and a steps lesson", () => {
        expect(lessonCoverKind(true)).toBe("video");
        expect(lessonCoverKind(false)).toBe("steps");
    });
});

describe("editLessonCoverPath", () => {
    const step = (imagePath: string | null) => ({ text: "s", textAr: null, imageId: null, imagePath });

    it("prefers the poster", () => {
        const lesson = makeEditLesson(ID_A, { posterPath: "/poster", steps: [step("/one")] });

        expect(editLessonCoverPath(lesson)).toBe("/poster");
    });

    it("takes the first step that has a picture", () => {
        const lesson = makeEditLesson(ID_A, { steps: [step(null), step("/two"), step("/three")] });

        expect(editLessonCoverPath(lesson)).toBe("/two");
    });

    it("is null when nothing has a picture", () => {
        expect(editLessonCoverPath(makeEditLesson(ID_A, { steps: [step(null)] }))).toBeNull();
    });
});
