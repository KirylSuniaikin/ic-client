import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../shared/i18n";
import {
    COURSE_A,
    COURSE_B,
    EditorAt,
    LESSON_1,
    LESSON_2,
    LESSON_3,
    makeApi,
    makeConfig,
    makeEditCourse,
    makeEditLesson,
    makeLibrary,
} from "../editorFixtures.testutil";
import { LearningApiError } from "../../types";
import type { ContentLibraryTO, LearningSeedResultTO } from "../../types";

async function flushAsync(): Promise<void> {
    await act(async () => {
        await Promise.resolve();
    });
}

const LOOSE = "44444444-4444-4444-8444-444444444444";
const READY_VIDEO = {
    id: "v",
    status: "READY" as const,
    sizeBytes: 1,
    durationSeconds: 252,
    width: null,
    height: null,
};

function library(overrides: Partial<ContentLibraryTO> = {}): ContentLibraryTO {
    return makeLibrary({
        courses: [
            makeEditCourse(COURSE_B, { title: "Second course", position: 1 }),
            makeEditCourse(COURSE_A, { title: "First course", position: 0, startHere: true }),
        ],
        lessons: [
            makeEditLesson(LESSON_2, {
                title: "Second lesson",
                courseId: COURSE_A,
                position: 1,
                published: true,
                video: READY_VIDEO,
                quiz: { passPercent: 70, questions: [] },
            }),
            makeEditLesson(LESSON_1, {
                title: "First lesson",
                courseId: COURSE_A,
                position: 0,
                audiences: ["WAITER", "INSTALLER"],
            }),
            makeEditLesson(LESSON_3, { title: "Course B lesson", courseId: COURSE_B, position: 0 }),
            makeEditLesson(LOOSE, { title: "Loose lesson", steps: [], updatedAt: "2026-03-01T00:00:00Z" }),
        ],
        ...overrides,
    });
}

async function show(lib: ContentLibraryTO, configOverrides: Parameters<typeof makeConfig>[1] = {}) {
    const api = makeApi();
    api.fetchLibrary.mockResolvedValue(lib);
    const config = makeConfig(api, configOverrides);
    render(<EditorAt config={config} path={config.base} />);
    await flushAsync();
    return { api, config };
}

beforeEach(() => jest.resetAllMocks());
afterEach(() => cleanup());

describe("LessonLibraryView", () => {
    it("lists courses by position with their lessons, then the loose lessons", async () => {
        await show(library());

        const courses = screen.getAllByTestId(/^editor-course-[0-9a-f-]{36}$/);
        expect(courses.map((c) => within(c).getByText(/course$/i).textContent)).toEqual([
            "First course",
            "Second course",
        ]);
        expect(within(courses[0]).getByText("Start here")).toBeTruthy();
        expect(
            within(courses[0])
                .getAllByTestId(/^editor-lesson-/)
                .map((l) => within(l).getByText(/lesson$/).textContent)
        ).toEqual(["First lesson", "Second lesson"]);
        expect(screen.getByText("Lessons without a course")).toBeTruthy();
        expect(screen.getByTestId(`editor-lesson-${LOOSE}`)).toBeTruthy();
    });

    it("shows Draft and Published chips, the meta line and the audience chips", async () => {
        await show(library());

        const published = screen.getByTestId(`editor-lesson-${LESSON_2}`);
        expect(within(published).getByText("Published")).toBeTruthy();
        expect(within(published).getByText("Video 4:12 · 1 step · Quiz")).toBeTruthy();
        expect(within(screen.getByTestId(`editor-lesson-${LESSON_3}`)).getByText("Draft")).toBeTruthy();
        expect(within(screen.getByTestId(`editor-lesson-${LOOSE}`)).getByText("No content yet")).toBeTruthy();
    });

    it("never shows the platform's Installer audience", async () => {
        await show(library());
        const row = within(screen.getByTestId(`editor-lesson-${LESSON_1}`));
        expect(row.getByText("Waiter")).toBeTruthy();
        expect(row.queryByText("Installer")).toBeNull();
    });

    it("shows the empty state with a New lesson button that opens the form", async () => {
        const { config } = await show(makeLibrary());

        expect(screen.getByText("No lessons yet")).toBeTruthy();
        fireEvent.click(screen.getByTestId("editor-new-lesson"));

        expect(config.navigate).toHaveBeenCalledWith("/admin/learn/manage/new");
    });

    it("shows the limit line and the video-off line", async () => {
        await show(library({ videoAvailable: false }));

        expect(screen.getByText("4 of 200 lessons")).toBeTruthy();
        expect(screen.getByTestId("editor-video-off").textContent).toBe(
            "Video upload is not available right now. Text lessons work."
        );
    });

    it("opens the lesson, or the course's Add lesson with the course preselected", async () => {
        const { config } = await show(library());

        fireEvent.click(screen.getByTestId(`editor-lesson-${LESSON_1}`));
        fireEvent.click(within(screen.getByTestId(`editor-course-${COURSE_A}`)).getByText("Add lesson"));

        expect(config.navigate).toHaveBeenNthCalledWith(1, `/admin/learn/manage/${LESSON_1}`);
        expect(config.navigate).toHaveBeenNthCalledWith(2, `/admin/learn/manage/new?courseId=${COURSE_A}`);
    });

    it("hides the editing controls and opens the preview when the config is read-only", async () => {
        const { config } = await show(library(), { canEdit: false });

        expect(screen.queryByTestId("editor-new-lesson")).toBeNull();
        expect(screen.queryByTestId("editor-new-course")).toBeNull();
        expect(screen.queryByTestId("editor-reorder")).toBeNull();
        expect(screen.queryByTestId(`editor-course-edit-${COURSE_A}`)).toBeNull();
        expect(screen.queryByText("Add lesson")).toBeNull();
        fireEvent.click(screen.getByTestId(`editor-lesson-${LESSON_1}`));

        expect(config.navigate).toHaveBeenCalledWith(`/admin/learn/manage/${LESSON_1}/preview`);
    });

    it("explains an unavailable feature without a retry", async () => {
        const api = makeApi();
        const { LearningApiError } = await import("../../types");
        api.fetchLibrary.mockRejectedValue(new LearningApiError(403, "feature_not_enabled", "LEARNING", "x"));
        render(<EditorAt config={makeConfig(api)} path="/admin/learn/manage" />);
        await flushAsync();

        expect(screen.getByText("The lesson editor is not available for this account.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
    });
});

describe("reorder mode", () => {
    it("shows arrows with the ends disabled, and Save order only after a change", async () => {
        const { api } = await show(library());
        fireEvent.click(screen.getByTestId("editor-reorder"));

        const first = screen.getByTestId(`editor-course-${COURSE_A}`);
        const [up, down] = within(first)
            .getAllByRole("button", { name: /move (up|down)/i })
            .slice(0, 2);
        expect((up as HTMLButtonElement).disabled).toBe(true);
        expect((down as HTMLButtonElement).disabled).toBe(false);
        expect((screen.getByTestId("editor-order-save") as HTMLButtonElement).disabled).toBe(true);
        expect(screen.queryByTestId("editor-new-lesson")).toBeNull();

        api.reorder.mockResolvedValue(library());
        fireEvent.click(down);
        fireEvent.click(screen.getByTestId("editor-order-save"));
        await flushAsync();

        expect(api.reorder).toHaveBeenCalledWith({
            courseIds: [COURSE_B, COURSE_A],
            lessonIds: [LESSON_3, LESSON_1, LESSON_2],
        });
        expect(screen.queryByTestId("editor-order-bar")).toBeNull();
        expect(screen.getByText("Order saved")).toBeTruthy();
    });

    it("rows are not buttons in the mode, and Cancel leaves it", async () => {
        await show(library());
        fireEvent.click(screen.getByTestId("editor-reorder"));

        expect(screen.getByTestId(`editor-lesson-${LESSON_1}`).tagName).toBe("DIV");
        expect(screen.getByTestId(`editor-lesson-${LOOSE}`).tagName).toBe("DIV");
        fireEvent.click(screen.getByTestId("editor-order-cancel"));

        expect(screen.getByTestId(`editor-lesson-${LESSON_1}`).tagName).toBe("BUTTON");
        expect(screen.getByTestId(`editor-lesson-${LOOSE}`).tagName).toBe("BUTTON");
    });

    it("tells the person when the list changed meanwhile", async () => {
        const { api } = await show(library());
        const { LearningApiError } = await import("../../types");
        fireEvent.click(screen.getByTestId("editor-reorder"));
        fireEvent.click(
            within(screen.getByTestId(`editor-course-${COURSE_A}`)).getAllByRole("button", { name: /move down/i })[0]
        );
        api.reorder.mockRejectedValue(new LearningApiError(400, "invalid_request", "courseIds", "x"));
        fireEvent.click(screen.getByTestId("editor-order-save"));
        await flushAsync();

        expect(screen.getByTestId("editor-order-stale").textContent).toBe(
            "The list changed meanwhile. Check the order and save again."
        );
        expect(screen.getByTestId("editor-order-bar")).toBeTruthy();
    });
});

describe("reorder save failures", () => {
    it.each([
        [500, "server_error", "Could not save. Try again."],
        [423, "read_only", "This business is read-only right now."],
        [403, "feature_not_enabled", "The lesson editor is not available for this account."],
    ])("shows an error and keeps the draft when the save answers %s", async (status, code, text) => {
        const { api } = await show(library());
        const { LearningApiError } = await import("../../types");
        fireEvent.click(screen.getByTestId("editor-reorder"));
        fireEvent.click(
            within(screen.getByTestId(`editor-course-${COURSE_A}`)).getAllByRole("button", { name: /move down/i })[0]
        );
        api.reorder.mockRejectedValue(new LearningApiError(status, code, null, "x"));
        fireEvent.click(screen.getByTestId("editor-order-save"));
        await flushAsync();

        expect(screen.getByTestId("editor-order-error").textContent).toBe(text);
        expect(screen.getByTestId("editor-order-bar")).toBeTruthy();
    });
});

describe("starter lessons", () => {
    it("confirms, loads the starter lessons and shows the result line", async () => {
        const onSeed = jest
            .fn<Promise<LearningSeedResultTO>, []>()
            .mockResolvedValue({ coursesCreated: 4, lessonsCreated: 25, lessonsSkipped: 0, imagesStored: 38 });
        await show(library(), { onSeed });

        fireEvent.click(screen.getByTestId("editor-seed"));
        expect(screen.getByText("Adds the starter courses. Lessons you already have are kept.")).toBeTruthy();
        fireEvent.click(screen.getByTestId("editor-seed-confirm-confirm"));
        await flushAsync();

        expect(onSeed).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("editor-seed-result").textContent).toBe(
            "Added 4 courses and 25 lessons, kept 0, stored 38 pictures."
        );
    });

    it("offers the starter lessons on an empty library too, and says when their pictures are missing", async () => {
        const onSeed = jest
            .fn<Promise<LearningSeedResultTO>, []>()
            .mockRejectedValue(new LearningApiError(409, "seed_media_missing", "welcome.png", "x"));
        await show(makeLibrary(), { onSeed });

        fireEvent.click(screen.getByTestId("editor-seed"));
        fireEvent.click(screen.getByTestId("editor-seed-confirm-confirm"));
        await flushAsync();

        expect(screen.getByTestId("editor-seed-failed").textContent).toBe(
            "The starter pictures are not in the media store yet. Nothing was added."
        );
    });

    it("offers no starter-lessons button without onSeed", async () => {
        await show(library());

        expect(screen.queryByTestId("editor-seed")).toBeNull();
    });
});

describe("lesson covers", () => {
    const stepWith = (imagePath: string | null) => ({ text: "s", textAr: null, imageId: null, imagePath });

    it("asks for the first step picture when a lesson has no poster", async () => {
        const lessons = [
            makeEditLesson(LESSON_1, { steps: [stepWith(null), stepWith("/img/first"), stepWith("/img/second")] }),
        ];

        const { api } = await show(library({ lessons }));

        expect(api.fetchImage).toHaveBeenCalledWith("/img/first");
        expect(api.fetchImage).not.toHaveBeenCalledWith("/img/second");
    });

    it("shows the kind tile, not a grey box, when nothing has a picture", async () => {
        const lessons = [
            makeEditLesson(LESSON_1, { steps: [stepWith(null)] }),
            makeEditLesson(LESSON_2, { video: READY_VIDEO, steps: [] }),
        ];

        await show(library({ lessons }));

        const tile = (id: string) => within(screen.getByTestId(`editor-lesson-${id}`)).getByTestId("learning-cover-tile");
        expect(tile(LESSON_1).getAttribute("data-kind")).toBe("steps");
        expect(tile(LESSON_2).getAttribute("data-kind")).toBe("video");
        expect(screen.queryByTestId("learning-image-placeholder")).toBeNull();
    });
});
