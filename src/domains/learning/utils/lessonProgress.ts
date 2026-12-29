import type { LessonCardTO, LessonDetailTO, LessonProgressTO } from "../types";

const RESUME_MARGIN_SECONDS = 5;
const VIDEO_DONE_FRACTION = 0.9;
const QUIZ_SHARE = 0.2;

/** Only a display fraction for the bar; the server alone decides what counts as done. */
export function lessonProgressFraction(detail: LessonDetailTO, progress: LessonProgressTO): number {
    if (progress.status === "COMPLETED") return 1;
    let content = 0;
    if (detail.video !== null && detail.video.durationSeconds > 0) {
        content = Math.min(1, progress.watchedSeconds / (VIDEO_DONE_FRACTION * detail.video.durationSeconds));
    } else if (detail.steps.length > 0) {
        content = Math.min(1, ((progress.lastStep ?? -1) + 1) / detail.steps.length);
    }
    if (detail.quiz === null) return content;
    return (1 - QUIZ_SHARE) * content + (progress.quizPassed ? QUIZ_SHARE : 0);
}

/** Where to resume a video: 0 unless the lesson is open and the saved position is clear of both ends. */
export function resumePosition(progress: LessonProgressTO, durationSeconds: number): number {
    if (progress.status === "COMPLETED") return 0;
    const position = progress.positionSeconds;
    return position > RESUME_MARGIN_SECONDS && position < durationSeconds - RESUME_MARGIN_SECONDS ? position : 0;
}

/** Bounds a ping to the server's duration so a longer element duration cannot push it past the end. */
export function clampPosition(seconds: number, durationSeconds: number): number {
    return Math.max(0, Math.min(Math.floor(seconds), Math.ceil(durationSeconds)));
}

/** `m:ss`, or `h:mm:ss` from one hour. */
export function formatDuration(totalSeconds: number): string {
    const whole = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(whole / 3600);
    const minutes = Math.floor((whole % 3600) / 60);
    const seconds = String(whole % 60).padStart(2, "0");
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

export type LessonMetaPart =
    | { kind: "video"; minutes: number | null }
    | { kind: "minutes"; minutes: number }
    | { kind: "steps"; count: number }
    | { kind: "quiz" };

export type LessonMetaInput = Pick<
    LessonCardTO,
    "hasVideo" | "videoSeconds" | "estimatedMinutes" | "stepCount" | "hasQuiz"
>;

/** The one length rule: the owner's Minutes, else the video's length rounded up, else unknown. */
export function lessonDurationMinutes({
    estimatedMinutes,
    videoSeconds,
}: {
    estimatedMinutes: number | null;
    videoSeconds: number | null;
}): number | null {
    if (estimatedMinutes !== null) return estimatedMinutes;
    if (videoSeconds !== null && videoSeconds > 0) return Math.max(1, Math.ceil(videoSeconds / 60));
    return null;
}

/** The pieces of «Video · 4 min · Quiz»; the component turns them into text. */
export function lessonMetaParts(card: LessonMetaInput): LessonMetaPart[] {
    const parts: LessonMetaPart[] = [];
    if (card.hasVideo) parts.push({ kind: "video", minutes: lessonDurationMinutes(card) });
    else if (card.estimatedMinutes !== null) parts.push({ kind: "minutes", minutes: card.estimatedMinutes });
    else if (card.stepCount > 0) parts.push({ kind: "steps", count: card.stepCount });
    if (card.hasQuiz) parts.push({ kind: "quiz" });
    return parts;
}
