// The video section's flow: checking (metadata, twice when unreadable) -> uploading % -> processing -> done.
// A failed or cancelled upload is NEVER cleaned up with deleteVideo: in Learn that deletes every video of the lesson,
// the READY one included. The server drops the leftover UPLOADING row at the next start or as stale.
import { useCallback, useEffect, useRef, useState } from "react";
import { putToPresignedUrl, UploadAbortedError } from "../utils/presignedUpload";
import { readVideoMetadataResult } from "../utils/lessonVideoFile";
import { logger } from "../../../../shared/utils/logger";
import type { LearningContentApi } from "../../api";
import { LearningApiError } from "../../types";
import type { LearningLimitsTO, LessonEditTO } from "../../types";
import { lessonVideoProblem } from "../utils/lessonVideoFile";
import type { LessonVideoProblem } from "../utils/lessonVideoFile";

export type UploadPhase = "idle" | "checking" | "uploading" | "processing";

/** `learning:editor.videoErrors.*` */
const SERVER_CODES = [
    "unsupported_video_format",
    "unsupported_video_codec",
    "video_too_large",
    "video_too_long",
    "video_rejected",
    "video_not_uploaded",
    "video_storage_unavailable",
    "lesson_not_found",
    "lesson_not_publishable",
] as const;

const PROBLEM_KEY: Record<LessonVideoProblem, string> = {
    format: "unsupported_video_format",
    size: "video_too_large",
    duration: "video_too_long",
    unreadable: "unreadable",
};

export function videoErrorKey(error: unknown): string {
    if (error instanceof LearningApiError && SERVER_CODES.some((code) => code === error.code))
        return error.code ?? "generic";
    return "generic";
}

export interface LessonVideoUploadState {
    phase: UploadPhase;
    percent: number;
    errorKey: string | null;
    /** An upload is running, so Save, Delete and Remove video are off and leaving asks first. */
    busy: boolean;
    removing: boolean;
    upload: (file: File) => Promise<void>;
    cancel: () => void;
    removeVideo: () => Promise<void>;
}

export function useLessonVideoUpload(
    api: LearningContentApi,
    lessonId: string | null,
    limits: Pick<LearningLimitsTO, "maxVideoBytes" | "maxVideoSeconds">,
    onLesson: (lesson: LessonEditTO) => void
): LessonVideoUploadState {
    const [phase, setPhase] = useState<UploadPhase>("idle");
    const [percent, setPercent] = useState(0);
    const [errorKey, setErrorKey] = useState<string | null>(null);
    const [removing, setRemoving] = useState(false);
    const abort = useRef<AbortController | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            abort.current?.abort();
        };
    }, []);

    const upload = useCallback(
        async (file: File): Promise<void> => {
            if (lessonId === null) return;
            setErrorKey(null);
            setPhase("checking");
            setPercent(0);
            const first = await readVideoMetadataResult(file);
            // A transient read failure is retried once before the file is called unreadable.
            const read =
                !first.ok && lessonVideoProblem(file, null, limits) === "unreadable"
                    ? await readVideoMetadataResult(file)
                    : first;
            if (!mounted.current) return;
            const metadata = read.ok ? read.metadata : null;
            const problem = lessonVideoProblem(file, metadata, limits);
            if (problem !== null || metadata === null) {
                setPhase("idle");
                setErrorKey(PROBLEM_KEY[problem ?? "unreadable"]);
                return;
            }
            const controller = new AbortController();
            abort.current = controller;
            let transferring = false;
            try {
                const started = await api.startVideoUpload(lessonId, {
                    fileName: file.name,
                    contentType: "video/mp4",
                    sizeBytes: file.size,
                    durationSeconds: metadata.durationSeconds,
                    width: metadata.width > 0 ? metadata.width : null,
                    height: metadata.height > 0 ? metadata.height : null,
                });
                if (!mounted.current) return;
                setPhase("uploading");
                transferring = true;
                await putToPresignedUrl(
                    started.upload.url,
                    started.upload.headers,
                    file,
                    (fraction) => {
                        if (mounted.current) setPercent(Math.round(fraction * 100));
                    },
                    controller.signal
                );
                transferring = false;
                if (!mounted.current) return;
                setPhase("processing");
                onLesson(await api.completeVideoUpload(lessonId, started.video.id));
            } catch (failure) {
                if (transferring) {
                    if (!(failure instanceof UploadAbortedError) && mounted.current) {
                        logger.warn("[LEARNING_EDITOR] video_put_failed");
                        setErrorKey("upload_failed");
                    }
                } else if (mounted.current) {
                    setErrorKey(videoErrorKey(failure));
                }
            } finally {
                abort.current = null;
                if (mounted.current) setPhase("idle");
            }
        },
        [api, limits, lessonId, onLesson]
    );

    const cancel = useCallback((): void => abort.current?.abort(), []);

    const removeVideo = useCallback(async (): Promise<void> => {
        if (lessonId === null) return;
        setErrorKey(null);
        setRemoving(true);
        try {
            onLesson(await api.deleteVideo(lessonId));
        } catch (failure) {
            if (mounted.current) setErrorKey(videoErrorKey(failure));
        } finally {
            if (mounted.current) setRemoving(false);
        }
    }, [api, lessonId, onLesson]);

    return { phase, percent, errorKey, busy: phase !== "idle" || removing, removing, upload, cancel, removeVideo };
}
