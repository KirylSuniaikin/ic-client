import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import i18n from "../../../shared/i18n";
import { UnderTheme } from "../learnTestUtils.testutil";
import { fetchLesson, saveLessonProgress, submitQuiz } from "../api";
import { LearningApiError } from "../types";
import type { LearningHomeTO, LessonDetailTO } from "../types";
import {
    ID_A,
    ID_B,
    makeDetail,
    makeHome,
    makeLesson,
    makeProgress,
    makeQuiz,
    makeQuizResult,
    makeSteps,
    makeVideoDetail,
} from "../learningFixtures.testutil";
import { LessonPlayer } from "./LessonPlayer";

jest.mock("../api");
const load = jest.mocked(fetchLesson);
const save = jest.mocked(saveLessonProgress);
const sendQuiz = jest.mocked(submitQuiz);

const onBack = jest.fn<void, []>();
const onBackToLearn = jest.fn<void, []>();
const onOpenLesson = jest.fn<void, [unknown]>();

if (typeof window.PointerEvent === "undefined") {
    // jsdom has no PointerEvent; without it the pointer coordinates of a swipe are lost.
    Object.defineProperty(window, "PointerEvent", { configurable: true, value: class extends MouseEvent {} });
}

async function mount(
    detail: LessonDetailTO | LearningApiError,
    home: LearningHomeTO | null = null,
    dir: "ltr" | "rtl" = "ltr"
): Promise<void> {
    if (detail instanceof LearningApiError) load.mockRejectedValue(detail);
    else load.mockResolvedValue(detail);
    render(
        <MemoryRouter>
            <UnderTheme dir={dir}>
                <LessonPlayer
                    source="astra"
                    lessonId={ID_A}
                    home={home}
                    onBack={onBack}
                    onBackToLearn={onBackToLearn}
                    onOpenLesson={onOpenLesson}
                />
            </UnderTheme>
        </MemoryRouter>
    );
    await flushAsync();
}

const counter = (): string => screen.getByTestId("learn-step-counter").textContent ?? "";
const steps = (): HTMLElement => screen.getByTestId("learn-steps");

function swipe(dx: number, dy = 0): void {
    fireEvent.pointerDown(steps(), { clientX: 200, clientY: 100 });
    fireEvent.pointerUp(steps(), { clientX: 200 + dx, clientY: 100 + dy });
}

async function flushAsync(): Promise<void> {
    await act(async () => {
        await Promise.resolve();
    });
}

beforeEach(() => {
    jest.resetAllMocks();
    save.mockResolvedValue(makeProgress({ status: "IN_PROGRESS" }));
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(async () => {
    cleanup();
    await act(async () => {
        await i18n.changeLanguage("en");
    });
});

describe("LessonPlayer video", () => {
    it("resumes mid-video, says so, and Start over rewinds", async () => {
        await mount(makeVideoDetail({ progress: makeProgress({ status: "IN_PROGRESS", positionSeconds: 83 }) }, 200));
        const video = screen.getByTestId("learn-video") as HTMLVideoElement;

        fireEvent.loadedMetadata(video);

        expect(video.currentTime).toBe(83);
        expect(screen.getByTestId("learn-resumed").textContent).toContain("Resumed at 1:23");
        fireEvent.click(screen.getByText("Start over"));
        expect(video.currentTime).toBe(0);
        expect(screen.queryByTestId("learn-resumed")).toBeNull();
    });

    it("does not resume a completed lesson", async () => {
        await mount(
            makeVideoDetail(
                {
                    progress: makeProgress({
                        status: "COMPLETED",
                        positionSeconds: 83,
                        completedAt: "2026-01-02T10:00:00Z",
                    }),
                },
                200
            )
        );
        const video = screen.getByTestId("learn-video") as HTMLVideoElement;

        fireEvent.loadedMetadata(video);

        expect(video.currentTime).toBe(0);
        expect(screen.queryByTestId("learn-resumed")).toBeNull();
    });

    it("plays natively with the controls", async () => {
        await mount(makeVideoDetail());
        const video = screen.getByTestId("learn-video") as HTMLVideoElement;

        expect(video.controls).toBe(true);
        expect(video.getAttribute("src")).toBe("https://files.example/v.mp4");
        expect(video.getAttribute("preload")).toBe("metadata");
    });

    it("pings the position on pause", async () => {
        await mount(makeVideoDetail());
        const video = screen.getByTestId("learn-video") as HTMLVideoElement;
        video.currentTime = 12;

        fireEvent.pause(video);
        await flushAsync();

        expect(save).toHaveBeenCalledWith("astra", ID_A, { positionSeconds: 12 });
    });

    it("shows a note when the video is unavailable and still offers the steps", async () => {
        await mount({ ...makeDetail({}, { hasVideo: true }), videoUnavailable: true });

        expect(screen.getByTestId("learn-video-unavailable").textContent).toBe("The video is not available right now.");
        expect(screen.queryByTestId("learn-video")).toBeNull();
        expect(screen.getByTestId("learn-steps")).toBeTruthy();
    });
});

describe("LessonPlayer steps", () => {
    it("moves with Next and Back and ends on Finish", async () => {
        await mount(makeDetail());
        expect(counter()).toBe("Step 1 of 3");

        fireEvent.click(screen.getByText("Next"));
        expect(counter()).toBe("Step 2 of 3");
        fireEvent.click(screen.getByText("Next"));
        expect(screen.getByText("Finish")).toBeTruthy();
        fireEvent.click(screen.getByText("Back", { selector: "button" }));

        expect(counter()).toBe("Step 2 of 3");
    });

    it("starts at the last step seen, clamped to the step count", async () => {
        await mount(
            makeDetail({ steps: makeSteps(3) }, { progress: makeProgress({ status: "IN_PROGRESS", lastStep: 9 }) })
        );

        expect(counter()).toBe("Step 3 of 3");
    });

    it("sends the step ping when a step shows", async () => {
        await mount(makeDetail());

        fireEvent.click(screen.getByText("Next"));
        await flushAsync();

        expect(save).toHaveBeenCalledWith("astra", ID_A, { stepIndex: 0 });
        expect(save).toHaveBeenCalledWith("astra", ID_A, { stepIndex: 1 });
    });

    it("reacts to the arrow keys and to swipes (left swipe = next in LTR)", async () => {
        await mount(makeDetail());

        fireEvent.keyDown(steps(), { key: "ArrowRight" });
        expect(counter()).toBe("Step 2 of 3");
        fireEvent.keyDown(steps(), { key: "ArrowLeft" });
        expect(counter()).toBe("Step 1 of 3");
        swipe(-80);
        expect(counter()).toBe("Step 2 of 3");
        swipe(80);
        expect(counter()).toBe("Step 1 of 3");
    });

    it("ignores short and mostly vertical swipes", async () => {
        await mount(makeDetail());

        swipe(-30);
        swipe(-60, 80);

        expect(counter()).toBe("Step 1 of 3");
    });

    it("flips keys and swipes in RTL", async () => {
        await act(async () => {
            await i18n.changeLanguage("ar");
        });
        await mount(makeDetail(), null, "rtl");

        fireEvent.keyDown(steps(), { key: "ArrowLeft" });
        expect(counter()).toContain("2");
        swipe(80);
        expect(counter()).toContain("3");
        swipe(-80);
        expect(counter()).toContain("2");
        fireEvent.keyDown(steps(), { key: "ArrowRight" });
        expect(counter()).toContain("1");
    });

    it("renders step text as text, never as HTML", async () => {
        await mount(makeDetail({ steps: [{ index: 0, text: "Press <b>hard</b>", textAr: null, imagePath: null }] }));

        const text = screen.getByTestId("learn-step-text");
        expect(text.textContent).toBe("Press <b>hard</b>");
        expect(text.querySelector("b")).toBeNull();
        expect(text.getAttribute("dir")).toBe("auto");
    });
});

describe("LessonPlayer completion and errors", () => {
    it("shows the done card with a Next lesson that opens the next lesson", async () => {
        const upcoming = makeLesson(ID_B, { title: "Up next" });
        const done = makeProgress({ status: "COMPLETED", completedAt: "2026-01-02T10:00:00Z", contentDone: true });
        save.mockResolvedValue(done);
        await mount(makeDetail({}, { progress: done }), makeHome({ lessons: [upcoming] }));

        expect(screen.getByTestId("learn-done-card").textContent).toContain("Lesson done");
        fireEvent.click(screen.getByTestId("learn-next-lesson"));

        expect(onOpenLesson).toHaveBeenCalledWith(upcoming);
        fireEvent.click(screen.getByText("Back to Learn"));
        expect(onBackToLearn).toHaveBeenCalled();
    });

    it("hides Next lesson when nothing else is open", async () => {
        save.mockResolvedValue(makeProgress({ status: "COMPLETED", completedAt: "2026-01-02T10:00:00Z" }));
        await mount(
            makeDetail({}, { progress: makeProgress({ status: "COMPLETED", completedAt: "2026-01-02T10:00:00Z" }) }),
            makeHome()
        );
        expect(screen.getByTestId("learn-done-card")).toBeTruthy();

        expect(screen.queryByTestId("learn-next-lesson")).toBeNull();
    });

    it("turns the card into the done state when the server completes the lesson during the visit", async () => {
        save.mockImplementation((_s, _id, ping) =>
            Promise.resolve(
                ping.stepIndex === 1
                    ? makeProgress({ status: "COMPLETED", completedAt: "2026-01-02T10:00:00Z" })
                    : makeProgress({ status: "IN_PROGRESS" })
            )
        );
        await mount(makeDetail());
        expect(screen.queryByTestId("learn-done-card")).toBeNull();

        fireEvent.click(screen.getByText("Next"));
        await flushAsync();

        expect(screen.getByTestId("learn-done-card")).toBeTruthy();
    });

    it("says the lesson is gone on a 404", async () => {
        await mount(new LearningApiError(404, "lesson_not_found", null, "x"));

        expect(screen.getByText("This lesson is no longer available.")).toBeTruthy();
        fireEvent.click(screen.getByText("Back to Learn"));
        expect(onBackToLearn).toHaveBeenCalled();
    });

    it("offers a retry when the lessons are unavailable for now (503)", async () => {
        await mount(new LearningApiError(503, "control_plane_unavailable", null, "x"));

        expect(screen.getByText("Lessons could not be loaded right now.")).toBeTruthy();
        expect(screen.getByText("Try again")).toBeTruthy();
    });

    it("says progress is not saved after a rejected ping", async () => {
        save.mockRejectedValue(new LearningApiError(423, null, null, "read only"));
        await mount(makeDetail());

        await act(async () => undefined);

        expect(screen.getByTestId("learn-not-saved").textContent).toBe("Your progress is not being saved right now.");
    });

    it("shows a determinate progress bar", async () => {
        await mount(makeDetail({}, { progress: makeProgress({ status: "IN_PROGRESS", lastStep: 0 }) }));

        expect(screen.getByTestId("learn-progress").getAttribute("aria-valuenow")).toBe("33");
    });

    it("opens the quiz from the quiz card and keeps the counts-as-done note behind the info icon", async () => {
        await mount({ ...makeDetail(), quiz: makeQuiz() });

        expect(screen.getByText("Quiz · Pass mark 67 %")).toBeTruthy();
        expect(screen.queryByText("The lesson counts as done after you finish it and pass the quiz.")).toBeNull();
        expect(screen.getByTitle("About Quiz")).toBeTruthy();
        fireEvent.click(screen.getByTestId("learn-start-quiz"));

        expect(screen.getByTestId("quiz-questions")).toBeTruthy();
    });
});

describe("LessonPlayer lesson-done sheet", () => {
    const finishedAt = "2026-01-02T10:00:00Z";

    function completeOnStepTwo(): void {
        save.mockImplementation((_s, _id, ping) =>
            Promise.resolve(
                ping.stepIndex === 1
                    ? makeProgress({ status: "COMPLETED", completedAt: finishedAt })
                    : makeProgress({ status: "IN_PROGRESS" })
            )
        );
    }

    async function nextStep(): Promise<void> {
        fireEvent.click(screen.getByText("Next"));
        await flushAsync();
    }

    it("opens once when a ping completes the lesson and names the lesson", async () => {
        completeOnStepTwo();
        await mount(makeDetail({}, { title: "Hot oven" }));
        expect(screen.queryByTestId("learn-complete-sheet")).toBeNull();

        await nextStep();

        const sheet = screen.getByTestId("learn-complete-sheet");
        expect(sheet.textContent).toContain("Lesson done!");
        expect(sheet.textContent).toContain("You finished \u201cHot oven\u201d");
        await nextStep();
        expect(screen.getAllByTestId("learn-complete-sheet")).toHaveLength(1);
    });

    it("opens the next lesson from the primary button", async () => {
        const upcoming = makeLesson(ID_B, { title: "Up next" });
        completeOnStepTwo();
        await mount(makeDetail(), makeHome({ lessons: [upcoming] }));

        await nextStep();

        expect(screen.getByTestId("learn-complete-primary").textContent).toBe("Next lesson");
        fireEvent.click(screen.getByTestId("learn-complete-primary"));
        expect(onOpenLesson).toHaveBeenCalledWith(upcoming);
    });

    it("offers Back to Learn alone and closes the sheet when no lesson is next", async () => {
        completeOnStepTwo();
        await mount(makeDetail(), makeHome());

        await nextStep();

        expect(screen.getByTestId("learn-complete-primary").textContent).toBe("Back to Learn");
        expect(screen.queryByTestId("learn-complete-back")).toBeNull();
        fireEvent.click(screen.getByTestId("learn-complete-primary"));
        expect(onOpenLesson).not.toHaveBeenCalled();
        expect(onBackToLearn).toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByTestId("learn-complete-sheet")).toBeNull());
    });

    it("goes back to Learn from the secondary button", async () => {
        completeOnStepTwo();
        await mount(makeDetail(), makeHome({ lessons: [makeLesson(ID_B)] }));

        await nextStep();
        fireEvent.click(screen.getByTestId("learn-complete-back"));

        expect(onBackToLearn).toHaveBeenCalled();
    });

    it("stays closed when the lesson was already completed on opening", async () => {
        const done = makeProgress({ status: "COMPLETED", completedAt: finishedAt });
        save.mockResolvedValue(done);

        await mount(makeDetail({}, { progress: done }));

        expect(screen.queryByTestId("learn-complete-sheet")).toBeNull();
        expect(screen.getByTestId("learn-done-card")).toBeTruthy();
    });

    it("waits for the learner to leave the quiz before opening", async () => {
        sendQuiz.mockResolvedValue(
            makeQuizResult({
                scorePercent: 100,
                passed: true,
                progress: makeProgress({ status: "COMPLETED", completedAt: finishedAt }),
            })
        );
        await mount({ ...makeDetail(), quiz: makeQuiz() });
        fireEvent.click(screen.getByTestId("learn-start-quiz"));
        fireEvent.click(screen.getByLabelText("Alpha"));
        fireEvent.click(screen.getByLabelText("Gamma"));

        fireEvent.click(screen.getByText("Check answers"));
        await flushAsync();

        expect(screen.queryByTestId("learn-complete-sheet")).toBeNull();
        fireEvent.click(screen.getByText("Back to the lesson"));
        await flushAsync();
        expect(screen.getByTestId("learn-complete-sheet")).toBeTruthy();
    });

    it("waits for the video to pause before opening", async () => {
        save.mockResolvedValue(makeProgress({ status: "COMPLETED", completedAt: finishedAt }));
        await mount(makeVideoDetail({}, 100));
        const video = screen.getByTestId("learn-video") as HTMLVideoElement;
        fireEvent.play(video);
        video.currentTime = 50;
        fireEvent.timeUpdate(video);
        await flushAsync();
        expect(screen.queryByTestId("learn-complete-sheet")).toBeNull();

        fireEvent.pause(video);
        await flushAsync();

        expect(screen.getByTestId("learn-complete-sheet")).toBeTruthy();
    });
});

describe("LessonPlayer header", () => {
    it("shows the compact Learn title once in the header and the lesson title once in the content", async () => {
        await mount(makeDetail({}, { title: "Hot oven" }));

        expect(screen.getAllByText("Hot oven")).toHaveLength(1);
        expect(screen.getByRole("heading", { level: 2, name: "Hot oven" })).toBeTruthy();
        expect(screen.getAllByText("Learn").length).toBeGreaterThan(0);
    });
});
