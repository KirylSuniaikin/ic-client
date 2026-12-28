import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../shared/i18n";
import { LearningApiError } from "../../types";
import type { LessonEditTO } from "../../types";
import { useLessonQuizEditor } from "../hooks/useLessonQuizEditor";
import { LearningEditorProvider } from "../LearningEditorContext";
import { LESSON_1, makeApi, makeConfig, makeEditLesson } from "../editorFixtures.testutil";
import { QuizBuilder } from "./QuizBuilder";

async function flushAsync(): Promise<void> {
    await act(async () => {
        await Promise.resolve();
    });
}

const QUIZ = {
    passPercent: 70,
    questions: [
        {
            id: "q1",
            kind: "SINGLE" as const,
            text: "Pick",
            textAr: null,
            options: [
                { id: "o1", text: "Alpha", textAr: null, correct: true },
                { id: "o2", text: "Beta", textAr: null, correct: false },
            ],
        },
    ],
};

function Harness({
    api,
    lesson,
    onLesson,
}: {
    api: ReturnType<typeof makeApi>;
    lesson: LessonEditTO | null;
    onLesson: (l: LessonEditTO) => void;
}): React.JSX.Element {
    const state = useLessonQuizEditor(api, lesson, onLesson);
    return (
        <LearningEditorProvider config={makeConfig(api)}>
            <QuizBuilder lessonSaved={lesson !== null} state={state} />
        </LearningEditorProvider>
    );
}

function show(lesson: LessonEditTO | null) {
    const api = makeApi();
    const onLesson = jest.fn();
    render(<Harness api={api} lesson={lesson} onLesson={onLesson} />);
    return { api, onLesson };
}

beforeEach(() => jest.resetAllMocks());
afterEach(() => cleanup());

describe("QuizBuilder", () => {
    it("starts a quiz with one single question and two options when Add a quiz is pressed", () => {
        show(makeEditLesson(LESSON_1));

        fireEvent.click(screen.getByTestId("editor-quiz-add"));

        expect(screen.getAllByRole("radio")).toHaveLength(2);
        expect((screen.getByTestId("editor-quiz-pass") as HTMLInputElement).value).toBe("70");
        expect((screen.getByTestId("editor-quiz-save") as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId("editor-quiz-invalid")).toBeTruthy();
    });

    it("uses radios for one answer and checkboxes for several", () => {
        show(makeEditLesson(LESSON_1, { quiz: QUIZ }));
        expect(screen.getAllByRole("radio")).toHaveLength(2);

        fireEvent.click(screen.getByRole("button", { name: "Several answers" }));

        expect(screen.queryAllByRole("radio")).toHaveLength(0);
        expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    });

    it("adds and removes options, never below two", () => {
        show(makeEditLesson(LESSON_1, { quiz: QUIZ }));

        fireEvent.click(screen.getByText("Add option"));
        expect(screen.getAllByRole("radio")).toHaveLength(3);
        const remove = screen.getAllByRole("button", { name: "Remove option" });
        fireEvent.click(remove[0]);
        expect(screen.getAllByRole("radio")).toHaveLength(2);
        screen
            .getAllByRole("button", { name: "Remove option" })
            .forEach((button) => expect((button as HTMLButtonElement).disabled).toBe(true));
    });

    it("enables Save quiz for a valid changed quiz and adopts the answer", async () => {
        const { api, onLesson } = show(makeEditLesson(LESSON_1, { quiz: QUIZ }));
        const saved = makeEditLesson(LESSON_1, { quiz: { ...QUIZ, passPercent: 80 } });
        api.saveQuiz.mockResolvedValue(saved);
        expect((screen.getByTestId("editor-quiz-save") as HTMLButtonElement).disabled).toBe(true);

        fireEvent.change(screen.getByTestId("editor-quiz-pass"), { target: { value: "80" } });
        fireEvent.click(screen.getByTestId("editor-quiz-save"));
        await flushAsync();

        expect(api.saveQuiz).toHaveBeenCalledWith(LESSON_1, {
            passPercent: 80,
            questions: [expect.objectContaining({ kind: "SINGLE", text: "Pick" })],
        });
        expect(onLesson).toHaveBeenCalledWith(saved);
    });

    it("shows a server field error under the right option", async () => {
        const { api } = show(makeEditLesson(LESSON_1, { quiz: QUIZ }));
        api.saveQuiz.mockRejectedValue(
            new LearningApiError(400, "invalid_request", "questions[0].options[1].text", "x")
        );
        fireEvent.change(screen.getByTestId("editor-quiz-pass"), { target: { value: "80" } });

        fireEvent.click(screen.getByTestId("editor-quiz-save"));
        await flushAsync();

        const second = within(screen.getByTestId("editor-option-0-1"));
        expect(second.getByText("This value is not accepted")).toBeTruthy();
        expect(within(screen.getByTestId("editor-option-0-0")).queryByText("This value is not accepted")).toBeNull();
    });

    it("confirms before removing the quiz and calls deleteQuiz", async () => {
        const { api, onLesson } = show(makeEditLesson(LESSON_1, { quiz: QUIZ }));
        const without = makeEditLesson(LESSON_1);
        api.deleteQuiz.mockResolvedValue(without);

        fireEvent.click(screen.getByTestId("editor-quiz-remove"));
        expect(screen.getByText("Remove the quiz? Past results stay in team progress.")).toBeTruthy();
        fireEvent.click(screen.getByTestId("editor-quiz-confirm-confirm"));
        await flushAsync();

        expect(api.deleteQuiz).toHaveBeenCalledWith(LESSON_1);
        expect(onLesson).toHaveBeenCalledWith(without);
    });
});
