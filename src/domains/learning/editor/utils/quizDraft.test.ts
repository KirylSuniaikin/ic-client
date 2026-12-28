import { describe, it, expect } from "@jest/globals";
import {
    addOption,
    addQuestion,
    isQuizDirty,
    moveQuestion,
    newQuizDraft,
    quizDraftOf,
    removeOption,
    removeQuestion,
    setKind,
    toggleCorrect,
    toUpsertQuizRequest,
    updateOptionText,
    updateQuestionText,
    validateQuizDraft,
} from "./quizDraft";
import type { QuizDraft } from "./quizDraft";

function valid(): QuizDraft {
    let draft = newQuizDraft();
    draft = updateQuestionText(draft, 0, { text: "Q" });
    draft = updateOptionText(draft, 0, 0, { text: "A" });
    draft = updateOptionText(draft, 0, 1, { text: "B" });
    return toggleCorrect(draft, 0, 0);
}

describe("quiz draft operations", () => {
    it("starts with one single question, two empty options and pass mark 70", () => {
        const draft = newQuizDraft();

        expect(draft.passPercent).toBe("70");
        expect(draft.questions).toHaveLength(1);
        expect(draft.questions[0].kind).toBe("SINGLE");
        expect(draft.questions[0].options).toHaveLength(2);
    });

    it("replaces the correct option on SINGLE and toggles on MULTI", () => {
        const single = toggleCorrect(toggleCorrect(newQuizDraft(), 0, 0), 0, 1);
        const multi = toggleCorrect(toggleCorrect(setKind(newQuizDraft(), 0, "MULTI"), 0, 0), 0, 1);

        expect(single.questions[0].options.map((o) => o.correct)).toEqual([false, true]);
        expect(multi.questions[0].options.map((o) => o.correct)).toEqual([true, true]);
        expect(toggleCorrect(multi, 0, 0).questions[0].options.map((o) => o.correct)).toEqual([false, true]);
    });

    it("keeps only the first correct option when MULTI becomes SINGLE", () => {
        const multi = toggleCorrect(
            toggleCorrect(toggleCorrect(addOption(setKind(newQuizDraft(), 0, "MULTI"), 0), 0, 1), 0, 2),
            0,
            0
        );

        const single = setKind(multi, 0, "SINGLE");

        expect(single.questions[0].options.map((o) => o.correct)).toEqual([true, false, false]);
    });

    it("keeps options between 2 and 6 and questions at most 20", () => {
        let draft = newQuizDraft();
        for (let i = 0; i < 8; i += 1) draft = addOption(draft, 0);
        expect(draft.questions[0].options).toHaveLength(6);
        for (let i = 0; i < 8; i += 1) draft = removeOption(draft, 0, 0);
        expect(draft.questions[0].options).toHaveLength(2);
        for (let i = 0; i < 25; i += 1) draft = addQuestion(draft);
        expect(draft.questions).toHaveLength(20);
    });

    it("removes and moves questions inside the bounds", () => {
        const two = updateQuestionText(addQuestion(newQuizDraft()), 1, { text: "second" });

        expect(moveQuestion(two, 1, -1).questions[0].text).toBe("second");
        expect(moveQuestion(two, 0, -1)).toBe(two);
        expect(removeQuestion(two, 0).questions.map((q) => q.text)).toEqual(["second"]);
    });
});

describe("validateQuizDraft", () => {
    it("accepts a complete question", () => {
        expect(validateQuizDraft(valid())).toEqual({});
    });

    it("reports the server's paths", () => {
        const errors = validateQuizDraft({ ...newQuizDraft(), passPercent: "0" });

        expect(errors).toEqual({
            passPercent: "passRange",
            "questions[0].text": "required",
            "questions[0].options[0].text": "required",
            "questions[0].options[1].text": "required",
            "questions[0].options": "oneCorrect",
        });
    });

    it("wants exactly one correct on SINGLE and at least one on MULTI", () => {
        const base = valid();
        const twoCorrect = {
            ...base,
            questions: [
                { ...base.questions[0], options: base.questions[0].options.map((o) => ({ ...o, correct: true })) },
            ],
        };
        const multiNone = toggleCorrect(setKind(base, 0, "MULTI"), 0, 0);

        expect(validateQuizDraft(twoCorrect)["questions[0].options"]).toBe("oneCorrect");
        expect(validateQuizDraft(multiNone)["questions[0].options"]).toBe("someCorrect");
    });

    it("enforces the text lengths", () => {
        const draft = updateOptionText(updateQuestionText(valid(), 0, { text: "x".repeat(301) }), 0, 0, {
            text: "y".repeat(201),
        });

        expect(validateQuizDraft(draft)).toMatchObject({
            "questions[0].text": "questionTooLong",
            "questions[0].options[0].text": "optionTooLong",
        });
    });
});

describe("toUpsertQuizRequest and dirty", () => {
    it("sends numbers, trimmed text, null for blank Arabic and no client keys", () => {
        const request = toUpsertQuizRequest(updateQuestionText(valid(), 0, { text: " Q ", textAr: " " }));

        expect(request).toEqual({
            passPercent: 70,
            questions: [
                {
                    kind: "SINGLE",
                    text: "Q",
                    textAr: null,
                    options: [
                        { text: "A", textAr: null, correct: true },
                        { text: "B", textAr: null, correct: false },
                    ],
                },
            ],
        });
        expect(JSON.stringify(request)).not.toContain("key");
    });

    it("compares with the saved quiz", () => {
        const saved = {
            passPercent: 70,
            questions: [
                {
                    id: "q",
                    kind: "SINGLE" as const,
                    text: "Q",
                    textAr: null,
                    options: [
                        { id: "o1", text: "A", textAr: null, correct: true },
                        { id: "o2", text: "B", textAr: null, correct: false },
                    ],
                },
            ],
        };
        const draft = quizDraftOf(saved);

        expect(isQuizDirty(draft, saved)).toBe(false);
        expect(isQuizDirty(updateQuestionText(draft, 0, { text: "Changed" }), saved)).toBe(true);
        expect(isQuizDirty(newQuizDraft(), null)).toBe(true);
    });
});
