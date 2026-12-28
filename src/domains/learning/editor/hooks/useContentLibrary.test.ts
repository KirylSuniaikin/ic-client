import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { LearningApiError } from "../../types";
import type { LearningSeedResultTO } from "../../types";
import {
    COURSE_A,
    COURSE_B,
    LESSON_1,
    LESSON_2,
    makeApi,
    makeEditCourse,
    makeEditLesson,
    makeLibrary,
} from "../editorFixtures.testutil";
import { libraryErrorKind, useContentLibrary } from "./useContentLibrary";

const library = makeLibrary({
    courses: [makeEditCourse(COURSE_A, { position: 0 }), makeEditCourse(COURSE_B, { position: 4 })],
    lessons: [
        makeEditLesson(LESSON_1, { courseId: COURSE_A, position: 0 }),
        makeEditLesson(LESSON_2, { courseId: COURSE_A, position: 1 }),
    ],
});

async function setup(initial = library) {
    const api = makeApi();
    api.fetchLibrary.mockResolvedValue(initial);
    const utils = renderHook(() => useContentLibrary(api));
    await act(async () => undefined);
    return { api, ...utils };
}

beforeEach(() => {
    jest.resetAllMocks();
});

describe("useContentLibrary", () => {
    it("loads the library", async () => {
        const { result } = await setup();

        expect(result.current.library).toEqual(library);
        expect(result.current.loading).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it("keeps the error when the load fails and classifies it", async () => {
        const api = makeApi();
        api.fetchLibrary.mockRejectedValue(new LearningApiError(403, "feature_not_enabled", "LEARNING", "x"));
        const { result } = renderHook(() => useContentLibrary(api));
        await act(async () => undefined);

        expect(result.current.library).toBeNull();
        expect(libraryErrorKind(result.current.error)).toBe("unavailable");
        expect(libraryErrorKind(new LearningApiError(403, null, null, "x"))).toBe("unavailable");
        expect(libraryErrorKind(new LearningApiError(500, null, null, "x"))).toBe("generic");
    });

    it("saves the reordered lists, replaces the library with the answer and closes the mode", async () => {
        const { api, result } = await setup();
        const fresh = makeLibrary({
            courses: [makeEditCourse(COURSE_B, { position: 0 }), makeEditCourse(COURSE_A, { position: 1 })],
        });
        api.reorder.mockResolvedValue(fresh);

        act(() => result.current.startReorder());
        act(() => result.current.moveCourseBy(0, 1));
        act(() => result.current.moveLessonBy(COURSE_A, 0, 1));
        let outcome = "";
        await act(async () => {
            outcome = await result.current.saveOrder();
        });

        expect(api.reorder).toHaveBeenCalledWith({ courseIds: [COURSE_B, COURSE_A], lessonIds: [LESSON_2, LESSON_1] });
        expect(outcome).toBe("saved");
        expect(result.current.library).toEqual(fresh);
        expect(result.current.order).toBeNull();
    });

    it("reloads and stays in the mode with the reloaded order when the server says the lists are stale", async () => {
        const { api, result } = await setup();
        const changed = makeLibrary({ courses: [makeEditCourse(COURSE_B, { position: 0 })] });
        api.reorder.mockRejectedValue(new LearningApiError(400, "invalid_request", "courseIds", "x"));
        api.fetchLibrary.mockResolvedValue(changed);

        act(() => result.current.startReorder());
        act(() => result.current.moveCourseBy(0, 1));
        let outcome = "";
        await act(async () => {
            outcome = await result.current.saveOrder();
        });

        expect(outcome).toBe("stale");
        expect(result.current.library).toEqual(changed);
        expect(result.current.order?.courseIds).toEqual([COURSE_B]);
    });

    it("reports another reorder failure without leaving the mode", async () => {
        const { api, result } = await setup();
        api.reorder.mockRejectedValue(new LearningApiError(500, null, null, "x"));

        act(() => result.current.startReorder());
        let outcome = "";
        await act(async () => {
            outcome = await result.current.saveOrder();
        });

        expect(outcome).toBe("failed");
        expect(result.current.order).not.toBeNull();
    });

    it("creates a course at the next position and reloads", async () => {
        const { api, result } = await setup();
        api.createCourse.mockResolvedValue(makeEditCourse("new"));

        await act(async () => {
            await result.current.saveCourse(null, { title: "New" });
        });

        expect(api.createCourse).toHaveBeenCalledWith({ title: "New", position: 5 });
        expect(api.fetchLibrary).toHaveBeenCalledTimes(2);
    });

    it("updates a course in place and deletes one, reloading each time", async () => {
        const { api, result } = await setup();
        api.updateCourse.mockResolvedValue(makeEditCourse(COURSE_A));
        api.deleteCourse.mockResolvedValue(undefined);

        await act(async () => {
            await result.current.saveCourse(COURSE_A, { title: "Renamed", position: 0 });
        });
        await act(async () => {
            await result.current.removeCourse(COURSE_B);
        });

        expect(api.updateCourse).toHaveBeenCalledWith(COURSE_A, { title: "Renamed", position: 0 });
        expect(api.deleteCourse).toHaveBeenCalledWith(COURSE_B);
        expect(api.fetchLibrary).toHaveBeenCalledTimes(3);
    });

    it("keeps the seed result and reloads the library", async () => {
        const { api, result } = await setup();
        const seed = jest
            .fn<Promise<LearningSeedResultTO>, []>()
            .mockResolvedValue({ coursesCreated: 4, lessonsCreated: 25, lessonsSkipped: 0, imagesStored: 38 });

        await act(async () => {
            await result.current.runSeed(seed);
        });

        expect(result.current.seedResult).toEqual({
            coursesCreated: 4,
            lessonsCreated: 25,
            lessonsSkipped: 0,
            imagesStored: 38,
        });
        expect(result.current.seedFailure).toBeNull();
        expect(api.fetchLibrary).toHaveBeenCalledTimes(2);
    });

    it.each([
        [new LearningApiError(409, "seed_media_missing", "welcome.png", "x"), "mediaMissing"],
        [new LearningApiError(409, "image_storage_unavailable", null, "x"), "storageOff"],
        [new Error("no"), "generic"],
    ])("says why a seed failed: %s", async (failure, kind) => {
        const { api, result } = await setup();

        await act(async () => {
            await result.current.runSeed(() => Promise.reject(failure));
        });

        expect(result.current.seedFailure).toBe(kind);
        expect(result.current.seedResult).toBeNull();
        expect(api.fetchLibrary).toHaveBeenCalledTimes(1);
    });
});
