import { describe, it, expect } from "@jest/globals";
import { completionSheetDue } from "./lessonCompletion";

const due = { openedCompleted: false, completed: true, alreadyShown: false, quizOpen: false, videoPlaying: false };

describe("completionSheetDue", () => {
    it("is due when a lesson became completed and nothing blocks it", () => {
        expect(completionSheetDue(due)).toBe(true);
    });

    it.each([
        ["opened already completed", { openedCompleted: true }],
        ["not completed", { completed: false }],
        ["already shown", { alreadyShown: true }],
        ["quiz open", { quizOpen: true }],
        ["video playing", { videoPlaying: true }],
    ])("is not due when %s", (_name, override) => {
        expect(completionSheetDue({ ...due, ...override })).toBe(false);
    });
});
