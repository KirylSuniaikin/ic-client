import { useCallback, useEffect, useRef, useState } from "react";
import { fetchLesson, saveLessonProgress } from "../api";
import { logger } from "../../../shared/utils/logger";
import { clampPosition } from "../utils/lessonProgress";
import { failureOf } from "./useLearningHome";
import type { LearningFailure } from "./useLearningHome";
import type { LessonDetailTO, LessonProgressRequest, LessonProgressTO, LessonSource } from "../types";

/** Seconds of playback between two position pings. */
export const POSITION_PING_STEP_SECONDS = 10;

export interface UseLessonPlayerResult {
    detail: LessonDetailTO | null;
    progress: LessonProgressTO | null;
    loading: boolean;
    error: LearningFailure | null;
    reload: () => void;
    videoUnavailable: boolean;
    pingBlocked: boolean;
    /** `flush` sends the position when it changed at all (pause, ended); otherwise only after a 10 s step. */
    reportVideoPosition: (seconds: number, flush: boolean) => void;
    reportStep: (index: number) => void;
    /** Re-fetches the lesson once for a fresh video URL; a second call marks the video unavailable. */
    refreshAfterVideoError: () => Promise<void>;
    adoptProgress: (progress: LessonProgressTO) => void;
}

function isClientError(error: unknown): boolean {
    const { status } = failureOf(error);
    return status !== null && status >= 400 && status < 500;
}

/** The server is idempotent and monotonic, so the client only throttles: one request in flight, the latest ping wins. */
export function useLessonPlayer(source: LessonSource, lessonId: string): UseLessonPlayerResult {
    const [detail, setDetail] = useState<LessonDetailTO | null>(null);
    const [progress, setProgress] = useState<LessonProgressTO | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<LearningFailure | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [videoFailed, setVideoFailed] = useState(false);
    const [pingBlocked, setPingBlocked] = useState(false);

    const detailRef = useRef<LessonDetailTO | null>(null);
    const progressRef = useRef<LessonProgressTO | null>(null);
    const inFlight = useRef(false);
    const queued = useRef<LessonProgressRequest | null>(null);
    const blocked = useRef(false);
    const lastSentPosition = useRef(0);
    const lastKnownPosition = useRef<number | null>(null);
    const lastStepSent = useRef(-1);
    const videoRefreshed = useRef(false);
    const alive = useRef(true);

    const applyProgress = useCallback((next: LessonProgressTO): void => {
        progressRef.current = next;
        setProgress(next);
    }, []);

    useEffect(() => {
        alive.current = true;
        detailRef.current = null;
        progressRef.current = null;
        queued.current = null;
        blocked.current = false;
        videoRefreshed.current = false;
        lastKnownPosition.current = null;
        setPingBlocked(false);
        setVideoFailed(false);
        setLoading(true);
        setError(null);
        let current = true;
        fetchLesson(source, lessonId)
            .then((next) => {
                if (!current) return;
                detailRef.current = next;
                lastSentPosition.current = next.lesson.progress.positionSeconds;
                lastStepSent.current = -1;
                setDetail(next);
                applyProgress(next.lesson.progress);
            })
            .catch((e: unknown) => {
                if (current) setError(failureOf(e));
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => {
            current = false;
        };
    }, [source, lessonId, attempt, applyProgress]);

    const send = useCallback(
        (ping: LessonProgressRequest): void => {
            if (blocked.current) return;
            const merged: LessonProgressRequest = { ...queued.current, ...ping };
            if (inFlight.current) {
                queued.current = merged;
                return;
            }
            queued.current = null;
            inFlight.current = true;
            saveLessonProgress(source, lessonId, merged)
                .then((answer) => {
                    if (alive.current) applyProgress(answer);
                    inFlight.current = false;
                    if (queued.current !== null) {
                        const next = queued.current;
                        queued.current = null;
                        send(next);
                    }
                })
                .catch((e: unknown) => {
                    inFlight.current = false;
                    const failure = failureOf(e);
                    if (isClientError(e)) {
                        blocked.current = true;
                        queued.current = null;
                        if (alive.current) setPingBlocked(true);
                        logger.warn("learning ping failed", { code: failure.code, status: failure.status });
                        return;
                    }
                    // Network or server trouble: keep the newest ping and retry at the next trigger.
                    queued.current = { ...merged, ...queued.current };
                    logger.warn("learning ping failed", { code: failure.code, status: failure.status });
                });
        },
        [source, lessonId, applyProgress]
    );

    const reportVideoPosition = useCallback(
        (seconds: number, flush: boolean): void => {
            const video = detailRef.current?.video;
            if (video === null || video === undefined) return;
            const position = clampPosition(seconds, video.durationSeconds);
            lastKnownPosition.current = position;
            const moved = flush
                ? position !== lastSentPosition.current
                : Math.abs(position - lastSentPosition.current) >= POSITION_PING_STEP_SECONDS;
            if (!moved) return;
            lastSentPosition.current = position;
            send({ positionSeconds: position });
        },
        [send]
    );

    const reportStep = useCallback(
        (index: number): void => {
            const serverStep = progressRef.current?.lastStep ?? -1;
            if (index <= serverStep || index <= lastStepSent.current) return;
            lastStepSent.current = index;
            send({ stepIndex: index });
        },
        [send]
    );

    useEffect(() => {
        const flushKnown = (): void => {
            const known = lastKnownPosition.current;
            if (known !== null) reportVideoPosition(known, true);
        };
        const onVisibility = (): void => {
            if (document.visibilityState === "hidden") flushKnown();
        };
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            document.removeEventListener("visibilitychange", onVisibility);
            flushKnown();
            alive.current = false;
        };
    }, [reportVideoPosition]);

    const refreshAfterVideoError = useCallback(async (): Promise<void> => {
        if (videoRefreshed.current) {
            setVideoFailed(true);
            return;
        }
        videoRefreshed.current = true;
        try {
            const fresh = await fetchLesson(source, lessonId);
            if (!alive.current) return;
            detailRef.current = fresh;
            setDetail(fresh);
            if (fresh.video === null) setVideoFailed(true);
        } catch (e: unknown) {
            const failure = failureOf(e);
            logger.warn("learning video refresh failed", { code: failure.code, status: failure.status });
            if (alive.current) setVideoFailed(true);
        }
    }, [source, lessonId]);

    const reload = useCallback((): void => setAttempt((n) => n + 1), []);
    const videoUnavailable = videoFailed || (detail?.videoUnavailable ?? false);
    return {
        detail,
        progress,
        loading,
        error,
        reload,
        videoUnavailable,
        pingBlocked,
        reportVideoPosition,
        reportStep,
        refreshAfterVideoError,
        adoptProgress: applyProgress,
    };
}
