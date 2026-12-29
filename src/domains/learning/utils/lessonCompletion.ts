export interface CompletionSheetState {
    openedCompleted: boolean;
    completed: boolean;
    alreadyShown: boolean;
    quizOpen: boolean;
    videoPlaying: boolean;
}

/** The lesson-done sheet opens once per completion, never over quiz results or a playing video. */
export function completionSheetDue({
    openedCompleted,
    completed,
    alreadyShown,
    quizOpen,
    videoPlaying,
}: CompletionSheetState): boolean {
    return !openedCompleted && completed && !alreadyShown && !quizOpen && !videoPlaying;
}
