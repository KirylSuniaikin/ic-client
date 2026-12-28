import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { LearningApiError } from "../../types";
import {
    COURSE_A,
    LESSON_1,
    makeApi,
    makeConfig,
    makeEditCourse,
    makeEditLesson,
    makeLibrary,
} from "../editorFixtures.testutil";
import { imageErrorKey, useLessonEditor } from "./useLessonEditor";

const library = makeLibrary({
    courses: [makeEditCourse(COURSE_A)],
    lessons: [makeEditLesson(LESSON_2_ID(), { courseId: COURSE_A, position: 3 })],
});

function LESSON_2_ID(): string {
    return "22222222-2222-4222-8222-222222222222";
}

beforeEach(() => {
    jest.resetAllMocks();
});

async function setup(
    lessonId: string | null,
    preset: string | null = null,
    existing: ReturnType<typeof makeEditLesson> | null = null
) {
    const api = makeApi();
    api.fetchLibrary.mockResolvedValue(library);
    if (existing !== null) api.fetchLesson.mockResolvedValue(existing);
    const config = makeConfig(api);
    const utils = renderHook(({ id }) => useLessonEditor(config, id, preset), { initialProps: { id: lessonId } });
    await act(async () => undefined);
    return { api, config, ...utils };
}

describe("useLessonEditor", () => {
    it("starts a new lesson with the next position of the preset course", async () => {
        const { result } = await setup(null, COURSE_A);

        expect(result.current.status).toBe("ready");
        expect(result.current.draft.courseId).toBe(COURSE_A);
        expect(result.current.draft.position).toBe(4);
        expect(result.current.dirty).toBe(false);
    });

    it("creates the lesson, then replaces the URL with its id and keeps the form", async () => {
        const { api, config, result } = await setup(null);
        const saved = makeEditLesson(LESSON_1, { title: "Made" });
        api.createLesson.mockResolvedValue(saved);

        act(() => result.current.edit((d) => ({ ...d, title: "Made", audiences: ["WAITER"] })));
        await act(async () => result.current.save());

        expect(api.createLesson).toHaveBeenCalledWith(expect.objectContaining({ title: "Made", published: false }));
        expect(config.navigate).toHaveBeenCalledWith(`/admin/learn/manage/${LESSON_1}`, true);
        expect(result.current.lesson).toEqual(saved);
        expect(result.current.dirty).toBe(false);
        expect(result.current.notice).toBe("saved");
        expect(api.fetchLesson).not.toHaveBeenCalled();
    });

    it("sends a full replace on update and names publishing in the notice", async () => {
        const lesson = makeEditLesson(LESSON_1, { title: "Old" });
        const { api, result } = await setup(LESSON_1, null, lesson);
        api.updateLesson.mockResolvedValue({ ...lesson, published: true });

        act(() => result.current.edit((d) => ({ ...d, published: true })));
        await act(async () => result.current.save());

        expect(api.updateLesson).toHaveBeenCalledWith(
            LESSON_1,
            expect.objectContaining({
                title: "Old",
                audiences: ["WAITER"],
                steps: [{ text: "A step", textAr: null, imageId: null }],
                published: true,
            })
        );
        expect(result.current.notice).toBe("published");
    });

    it("shows a server field error under that field", async () => {
        const { api, result } = await setup(null);
        api.createLesson.mockRejectedValue(new LearningApiError(400, "invalid_request", "summary", "x"));

        act(() => result.current.edit((d) => ({ ...d, title: "T" })));
        await act(async () => result.current.save());

        expect(result.current.fieldErrors).toEqual({ summary: "invalid" });
        expect(result.current.errorField).toBe("summary");
    });

    it("blocks a save the client can already see is invalid, and sends nothing", async () => {
        const { api, result } = await setup(null);

        await act(async () => result.current.save());

        expect(result.current.fieldErrors.title).toBe("required");
        expect(api.createLesson).not.toHaveBeenCalled();
    });

    it("lists the publish reasons without a request when the draft cannot be published", async () => {
        const { api, result } = await setup(null);

        act(() => result.current.edit((d) => ({ ...d, title: "T", published: true })));
        await act(async () => result.current.save());

        expect(result.current.publishReasons).toEqual(["noAudience", "noContent"]);
        expect(api.createLesson).not.toHaveBeenCalled();
    });

    it("turns lesson_not_publishable from the server into the publish reasons", async () => {
        const { api, result } = await setup(null);
        api.createLesson.mockRejectedValue(new LearningApiError(400, "lesson_not_publishable", null, "x"));

        act(() =>
            result.current.edit((d) => ({
                ...d,
                title: "T",
                audiences: ["WAITER"],
                steps: [{ key: "k", text: "s", textAr: "", imageId: null, imagePath: null }],
                published: true,
            }))
        );
        await act(async () => result.current.save());

        expect(result.current.publishReasons).toEqual(["noContent"]);
    });

    it("maps a missing course, the lesson limit and a read-only business", async () => {
        const { api, result } = await setup(null);
        act(() => result.current.edit((d) => ({ ...d, title: "T" })));

        api.createLesson.mockRejectedValueOnce(new LearningApiError(404, "course_not_found", null, "x"));
        await act(async () => result.current.save());
        expect(result.current.fieldErrors).toEqual({ courseId: "courseDeleted" });

        api.createLesson.mockRejectedValueOnce(new LearningApiError(409, "too_many_lessons", null, "x"));
        await act(async () => result.current.save());
        expect(result.current.banner).toBe("tooManyLessons");

        api.createLesson.mockRejectedValueOnce(new LearningApiError(423, null, null, "x"));
        await act(async () => result.current.save());
        expect(result.current.banner).toBe("readOnly");
    });

    it("ends in the gone state when the lesson was deleted", async () => {
        const api = makeApi();
        api.fetchLibrary.mockResolvedValue(library);
        api.fetchLesson.mockRejectedValue(new LearningApiError(404, "lesson_not_found", null, "x"));
        const config = makeConfig(api);

        const { result } = renderHook(() => useLessonEditor(config, LESSON_1, null));
        await act(async () => undefined);

        expect(result.current.status).toBe("gone");
    });

    it("tracks dirty state against the saved lesson", async () => {
        const { result } = await setup(LESSON_1, null, makeEditLesson(LESSON_1));

        expect(result.current.dirty).toBe(false);
        act(() => result.current.edit((d) => ({ ...d, title: "Changed" })));
        expect(result.current.dirty).toBe(true);
    });

    it("moves the lesson to the end of another course", async () => {
        const { result } = await setup(null);

        act(() => result.current.setCourse(COURSE_A));

        expect(result.current.draft.courseId).toBe(COURSE_A);
        expect(result.current.draft.position).toBe(4);
        act(() => result.current.setCourse(null));
        expect(result.current.draft.position).toBe(0);
    });
});

describe("imageErrorKey", () => {
    it.each([
        ["invalid_image", "invalidImage"],
        ["unsupported_image_type", "invalidImage"],
        ["too_many_images", "libraryFull"],
        ["image_storage_unavailable", "storageOff"],
        ["image_storage_failed", "generic"],
    ])("maps %s to %s", (code, key) => {
        expect(imageErrorKey(new LearningApiError(409, code, null, "x"))).toBe(key);
    });
});
