import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { submitQuiz } from "../api";
import { LearningApiError } from "../types";
import { ID_A, makeProgress, makeQuiz, makeQuizResult } from "../learningFixtures.testutil";
import { useLessonQuiz } from "./useLessonQuiz";

jest.mock("../api");
const send = jest.mocked(submitQuiz);
const adopt = jest.fn<void, [ReturnType<typeof makeProgress>]>();

function mount() {
    return renderHook(() => useLessonQuiz("astra", ID_A, makeQuiz(), adopt));
}

function answerAll(result: ReturnType<typeof mount>["result"]): void {
    act(() => result.current.toggle("q1", "o1", "SINGLE"));
    act(() => result.current.toggle("q2", "o3", "MULTI"));
}

beforeEach(() => {
    jest.resetAllMocks();
});

describe("useLessonQuiz", () => {
    it("replaces a SINGLE answer and toggles MULTI options", () => {
        const { result } = mount();

        act(() => result.current.toggle("q1", "o1", "SINGLE"));
        act(() => result.current.toggle("q1", "o2", "SINGLE"));
        act(() => result.current.toggle("q2", "o3", "MULTI"));
        act(() => result.current.toggle("q2", "o4", "MULTI"));
        act(() => result.current.toggle("q2", "o3", "MULTI"));

        expect(result.current.answers).toEqual({ q1: ["o2"], q2: ["o4"] });
    });

    it("can submit only when every question has an answer", () => {
        const { result } = mount();
        expect(result.current.canSubmit).toBe(false);

        act(() => result.current.toggle("q1", "o1", "SINGLE"));
        expect(result.current.canSubmit).toBe(false);
        act(() => result.current.toggle("q2", "o3", "MULTI"));
        expect(result.current.canSubmit).toBe(true);
        act(() => result.current.toggle("q2", "o3", "MULTI"));
        expect(result.current.canSubmit).toBe(false);
    });

    it("sends the ids as received, stores the result and adopts its progress", async () => {
        const scored = makeQuizResult({ progress: makeProgress({ status: "COMPLETED" }) });
        send.mockResolvedValue(scored);
        const { result } = mount();
        answerAll(result);

        await act(async () => result.current.submit());

        expect(send).toHaveBeenCalledWith("astra", ID_A, {
            answers: [
                { questionId: "q1", optionIds: ["o1"] },
                { questionId: "q2", optionIds: ["o3"] },
            ],
        });
        expect(result.current.result).toEqual(scored);
        expect(adopt).toHaveBeenCalledWith(scored.progress);
    });

    it("clears answers and result on retry", async () => {
        send.mockResolvedValue(makeQuizResult());
        const { result } = mount();
        answerAll(result);
        await act(async () => result.current.submit());

        act(() => result.current.retry());

        expect(result.current.result).toBeNull();
        expect(result.current.answers).toEqual({});
    });

    it.each([
        [new LearningApiError(429, "too_many_attempts", null, "x"), "too_many_attempts"],
        [new LearningApiError(400, "invalid_request", "answers", "x"), "quiz_changed"],
        [new LearningApiError(500, null, null, "x"), "generic"],
        [new TypeError("offline"), "generic"],
    ])("maps %s to %s", async (failure, code) => {
        send.mockRejectedValue(failure);
        const { result } = mount();
        answerAll(result);

        await act(async () => result.current.submit());

        expect(result.current.errorCode).toBe(code);
        expect(result.current.result).toBeNull();
    });
});
