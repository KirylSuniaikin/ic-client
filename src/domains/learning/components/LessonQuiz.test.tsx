import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "../../../shared/i18n";
import { submitQuiz } from "../api";
import { LearningApiError } from "../types";
import { ID_A, makeProgress, makeQuiz, makeQuizResult } from "../learningFixtures.testutil";
import { LessonQuiz } from "./LessonQuiz";

jest.mock("../api");
const send = jest.mocked(submitQuiz);
const adopt = jest.fn<void, [unknown]>();
const onClose = jest.fn<void, []>();

function mount(): void {
    render(<LessonQuiz source="astra" lessonId={ID_A} quiz={makeQuiz()} adoptProgress={adopt} onClose={onClose} />);
}

const submitButton = (): HTMLButtonElement => screen.getByText("Check answers") as HTMLButtonElement;

async function answerAndSubmit(): Promise<void> {
    fireEvent.click(screen.getByLabelText("Alpha"));
    fireEvent.click(screen.getByLabelText("Gamma"));
    fireEvent.click(submitButton());
    await flushAsync();
}

async function flushAsync(): Promise<void> {
    await act(async () => {
        await Promise.resolve();
    });
}

beforeEach(() => {
    jest.resetAllMocks();
});

afterEach(cleanup);

describe("LessonQuiz", () => {
    it("keeps submit disabled until every question is answered and marks MULTI questions", () => {
        mount();
        expect(submitButton().disabled).toBe(true);
        expect(screen.getByText("Choose all that apply")).toBeTruthy();

        fireEvent.click(screen.getByLabelText("Alpha"));
        expect(submitButton().disabled).toBe(true);
        fireEvent.click(screen.getByLabelText("Gamma"));

        expect(submitButton().disabled).toBe(false);
    });

    it("has no correct-answer marker before the quiz is submitted", () => {
        mount();

        expect(document.querySelector('[data-testid^="quiz-option-correct"]')).toBeNull();
        expect(screen.queryByTestId("quiz-result")).toBeNull();
    });

    it("shows the score, the verdict with the pass mark and the correct options after submitting", async () => {
        send.mockResolvedValue(makeQuizResult());
        mount();

        await answerAndSubmit();

        expect(screen.getByText("50 %")).toBeTruthy();
        expect(screen.getByText("Not passed — pass mark 67 %")).toBeTruthy();
        expect(screen.getByTestId("quiz-option-correct-o1")).toBeTruthy();
        expect(screen.getByTestId("quiz-option-correct-o3")).toBeTruthy();
        expect(screen.getByTestId("quiz-option-correct-o4")).toBeTruthy();
        expect(screen.queryByTestId("quiz-option-correct-o2")).toBeNull();
        expect(screen.getByText("Correct")).toBeTruthy();
        expect(screen.getByText("Not correct")).toBeTruthy();
        expect(adopt).toHaveBeenCalledWith(makeQuizResult().progress);
    });

    it("says Passed on a passing result", async () => {
        send.mockResolvedValue(
            makeQuizResult({ scorePercent: 100, passed: true, progress: makeProgress({ status: "COMPLETED" }) })
        );
        mount();

        await answerAndSubmit();

        expect(screen.getByText("Passed")).toBeTruthy();
    });

    it("Try again clears the answers and shows the questions again; Back to the lesson closes", async () => {
        send.mockResolvedValue(makeQuizResult());
        mount();
        await answerAndSubmit();

        fireEvent.click(screen.getByText("Try again"));

        expect(screen.getByTestId("quiz-questions")).toBeTruthy();
        expect(submitButton().disabled).toBe(true);
        expect((screen.getByLabelText("Alpha") as HTMLInputElement).checked).toBe(false);
        expect(document.querySelector('[data-testid^="quiz-option-correct"]')).toBeNull();
    });

    it("closes with Back to the lesson", async () => {
        send.mockResolvedValue(makeQuizResult());
        mount();
        await answerAndSubmit();

        fireEvent.click(screen.getByText("Back to the lesson"));

        expect(onClose).toHaveBeenCalled();
    });

    it("explains 429 without a way to submit again", async () => {
        send.mockRejectedValue(new LearningApiError(429, "too_many_attempts", null, "x"));
        mount();

        await answerAndSubmit();

        expect(screen.getByText("You have tried many times today. Try again tomorrow.")).toBeTruthy();
        expect(screen.queryByText("Check answers")).toBeNull();
    });

    it("tells the learner the quiz changed on a 400 for answers, and keeps submit for other errors", async () => {
        send.mockRejectedValueOnce(new LearningApiError(400, "invalid_request", "answers", "x"));
        mount();
        await answerAndSubmit();
        expect(screen.getByText("The quiz changed. Reopen the lesson.")).toBeTruthy();

        send.mockRejectedValueOnce(new LearningApiError(500, null, null, "x"));
        fireEvent.click(submitButton());
        await flushAsync();

        expect(screen.getByText("Something went wrong. Try again.")).toBeTruthy();
        expect(submitButton()).toBeTruthy();
    });
});
