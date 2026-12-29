import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import "../../../../shared/i18n";
import { LearningApiError } from "../../types";
import { EditorAt, LESSON_1, makeApi, makeConfig, makeEditLesson } from "../editorFixtures.testutil";

async function flushAsync(): Promise<void> {
    await act(async () => {
        await Promise.resolve();
    });
}

const READY = { id: "v", status: "READY" as const, sizeBytes: 1, durationSeconds: 100, width: 1280, height: 720 };
const QUIZ = {
    passPercent: 70,
    questions: [
        {
            id: "q1",
            kind: "SINGLE" as const,
            text: "Pick one",
            textAr: null,
            options: [
                { id: "o1", text: "Alpha", textAr: null, correct: true },
                { id: "o2", text: "Beta", textAr: null, correct: false },
            ],
        },
    ],
};

async function preview(
    lessonOverrides: Parameters<typeof makeEditLesson>[1],
    configOverrides: Parameters<typeof makeConfig>[1] = {}
) {
    const api = makeApi();
    api.fetchLesson.mockResolvedValue(makeEditLesson(LESSON_1, lessonOverrides));
    api.previewVideo.mockResolvedValue({ url: "https://files.example/v.mp4", expiresAt: "2099-01-01T00:00:00Z" });
    api.fetchImage.mockRejectedValue(new Error("no image"));
    const config = makeConfig(api, configOverrides);
    render(<EditorAt config={config} path={`${config.base}/${LESSON_1}/preview`} />);
    await flushAsync();
    return { api, config };
}

beforeEach(() => jest.resetAllMocks());
afterEach(() => cleanup());

describe("LessonPreviewView", () => {
    it("shows the lesson, with the video built from previewVideo", async () => {
        const { api } = await preview({
            title: "Welcome",
            summary: "A summary",
            video: READY,
            steps: [],
            posterPath: "/api/platform/learning/manage/images/p",
        });

        expect(screen.getByText("Welcome")).toBeTruthy();
        expect(screen.getByText("A summary")).toBeTruthy();
        expect(screen.getByTestId("learn-video").getAttribute("src")).toBe("https://files.example/v.mp4");
        expect(api.previewVideo).toHaveBeenCalledWith(LESSON_1);
    });

    it("renders step text as text, so markup shows literally", async () => {
        await preview({ steps: [{ text: "Use <b>bold</b> here", textAr: null, imageId: null, imagePath: null }] });

        expect(screen.getByTestId("learn-step-text").textContent).toBe("Use <b>bold</b> here");
        expect(screen.getByTestId("learn-step-text").getElementsByTagName("b")).toHaveLength(0);
    });

    it("lists the quiz read-only with the correct answer marked", async () => {
        await preview({ quiz: QUIZ });

        const quiz = within(screen.getByTestId("preview-quiz"));
        expect(quiz.getByText("1. Pick one")).toBeTruthy();
        expect(quiz.getAllByText("Correct")).toHaveLength(1);
        expect(quiz.queryByRole("radio")).toBeNull();
        expect(quiz.queryByRole("button")).toBeNull();
    });

    it("makes no progress or attempt call: the api has no such method and only reads are used", async () => {
        const { api } = await preview({ video: READY, quiz: QUIZ });

        const writes = [
            api.createLesson,
            api.updateLesson,
            api.deleteLesson,
            api.saveQuiz,
            api.deleteQuiz,
            api.startVideoUpload,
            api.completeVideoUpload,
            api.deleteVideo,
            api.reorder,
        ];
        writes.forEach((write) => expect(write).not.toHaveBeenCalled());
    });

    it("offers Edit only to editors", async () => {
        await preview({});
        expect(screen.getByTestId("preview-edit")).toBeTruthy();
        cleanup();

        await preview({}, { canEdit: false });

        expect(screen.queryByTestId("preview-edit")).toBeNull();
    });

    it("says an unpublished lesson is not published for a reader", async () => {
        const api = makeApi();
        api.fetchLesson.mockRejectedValue(new LearningApiError(404, "lesson_not_found", null, "x"));
        const config = makeConfig(api, { canEdit: false });
        render(<EditorAt config={config} path={`${config.base}/${LESSON_1}/preview`} />);
        await flushAsync();

        expect(screen.getByText("This lesson is not published.")).toBeTruthy();
    });

    it("shows the owner's minutes on a video lesson instead of the video length", async () => {
        await preview({ title: "Welcome", video: { ...READY, durationSeconds: 27 }, estimatedMinutes: 2, steps: [] });

        expect(screen.getByText("Video · 2 min")).toBeTruthy();
    });
});
