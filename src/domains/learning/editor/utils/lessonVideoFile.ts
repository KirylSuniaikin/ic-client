// Client-side checks of a lesson video before any request; the server re-checks everything.
import type { LearningLimitsTO } from "../../types";

export interface VideoMetadata {
    durationSeconds: number;
    width: number;
    height: number;
}

export function isMp4File(file: Pick<File, "name" | "type">): boolean {
    return file.type === "video/mp4" || file.name.toLowerCase().endsWith(".mp4");
}

export const METADATA_TIMEOUT_MS = 15_000;

/** Why the browser could not read a video: the codes of `MediaError` (1 to 4), a missing duration, or the timer. */
export type VideoMetadataFailure = "aborted" | "network" | "decode" | "not_supported" | "no_duration" | "timeout";

export type VideoMetadataResult =
    | { ok: true; metadata: VideoMetadata }
    | { ok: false; reason: VideoMetadataFailure };

const MEDIA_ERROR_REASON: Record<number, VideoMetadataFailure> = {
    1: "aborted",
    2: "network",
    3: "decode",
    4: "not_supported",
};

/** Metadata the browser reads through a hidden video element, or the reason it could not. The element is always released. */
export function readVideoMetadataResult(file: Blob, timeoutMs: number = METADATA_TIMEOUT_MS): Promise<VideoMetadataResult> {
    return new Promise<VideoMetadataResult>((resolve) => {
        const url = URL.createObjectURL(file);
        const video = document.createElement("video");
        let timer: number | undefined;
        const finish = (result: VideoMetadataResult): void => {
            window.clearTimeout(timer);
            video.onloadedmetadata = null;
            video.onerror = null;
            video.removeAttribute("src");
            video.load();
            URL.revokeObjectURL(url);
            resolve(result);
        };
        video.preload = "metadata";
        video.muted = true;
        video.onloadedmetadata = () => finish(Number.isFinite(video.duration) && video.duration > 0
            ? { ok: true, metadata: { durationSeconds: video.duration, width: video.videoWidth, height: video.videoHeight } }
            : { ok: false, reason: "no_duration" });
        video.onerror = () => finish({ ok: false, reason: MEDIA_ERROR_REASON[video.error?.code ?? 0] ?? "decode" });
        timer = window.setTimeout(() => finish({ ok: false, reason: "timeout" }), timeoutMs);
        video.src = url;
    });
}

export type LessonVideoProblem = "format" | "size" | "duration" | "unreadable";

/** The first reason this file cannot be uploaded, or null. */
export function lessonVideoProblem(
    file: Pick<File, "name" | "type" | "size">,
    metadata: VideoMetadata | null,
    limits: Pick<LearningLimitsTO, "maxVideoBytes" | "maxVideoSeconds">
): LessonVideoProblem | null {
    if (!isMp4File(file)) return "format";
    if (file.size <= 0 || file.size > limits.maxVideoBytes) return "size";
    if (metadata === null) return "unreadable";
    if (metadata.durationSeconds > limits.maxVideoSeconds) return "duration";
    return null;
}
