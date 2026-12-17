import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { refreshKeetaToken } from "../../../../shared/api/keeta";
import { KeetaApiError } from "../types";
import type { KeetaRefreshTO } from "../types";
import { describeError } from "../utils/keetaFormat";

export type KeetaTokenRefreshNotice =
    | { kind: "cooldown" }
    | { kind: "outcome"; outcome: "DISABLED" | "NO_ACTIVE_TOKEN" }
    | { kind: "lockedByOther" }
    | { kind: "failed"; error: string | null }
    | { kind: "requestFailed"; error: string }
    | { kind: "unreachable" };

export interface KeetaTokenRefreshState {
    running: boolean;
    /** 0 when not cooling down. */
    secondsLeft: number;
    notice: KeetaTokenRefreshNotice | null;
    refreshedToastOpen: boolean;
    dismissToast: () => void;
    run: () => Promise<void>;
}

const DEFAULT_COOLDOWN_SECONDS = 60;
const MAX_COOLDOWN_SECONDS = 3600;

/** A missing, zero, negative or non-numeric wait becomes the backend's own one-a-minute rule; a huge one is capped. */
function cooldownSeconds(retryAfterSeconds: number | undefined): number {
    if (retryAfterSeconds === undefined || !Number.isFinite(retryAfterSeconds) || retryAfterSeconds <= 0) {
        return DEFAULT_COOLDOWN_SECONDS;
    }
    return Math.min(Math.ceil(retryAfterSeconds), MAX_COOLDOWN_SECONDS);
}

function blankToNull(text: string | null | undefined): string | null {
    return text !== null && text !== undefined && text.trim().length > 0 ? text : null;
}

/**
 * The Authorization card's "Refresh token" action: one request at a time, a live cooldown after a 429,
 * and one notice per outcome. The cooldown is per mount; the backend answers 429 again after a reload.
 */
export function useKeetaTokenRefresh(reloadStatus: () => Promise<void>): KeetaTokenRefreshState {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [running, setRunning] = useState(false);
    const [secondsLeft, setSecondsLeft] = useState(0);
    const [notice, setNotice] = useState<KeetaTokenRefreshNotice | null>(null);
    const [refreshedToastOpen, setRefreshedToastOpen] = useState(false);
    const runningRef = useRef(false);
    const mounted = useRef(true);
    const timer = useRef<ReturnType<typeof setInterval> | null>(null);

    const stopCooldown = useCallback((): void => {
        if (timer.current !== null) clearInterval(timer.current);
        timer.current = null;
    }, []);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            stopCooldown();
        };
    }, [stopCooldown]);

    const startCooldown = useCallback(
        (seconds: number): void => {
            stopCooldown();
            const deadline = Date.now() + seconds * 1000;
            setSecondsLeft(seconds);
            setNotice({ kind: "cooldown" });
            timer.current = setInterval(() => {
                const left = Math.ceil((deadline - Date.now()) / 1000);
                if (left > 0) {
                    setSecondsLeft(left);
                    return;
                }
                stopCooldown();
                setSecondsLeft(0);
                setNotice(null);
            }, 1000);
        },
        [stopCooldown]
    );

    const apply = useCallback(
        async (answer: KeetaRefreshTO): Promise<void> => {
            switch (answer.outcome) {
                case "REFRESHED":
                    setNotice(null);
                    setRefreshedToastOpen(true);
                    await reloadStatus();
                    return;
                case "RATE_LIMITED":
                    startCooldown(cooldownSeconds(answer.retryAfterSeconds));
                    return;
                case "LOCKED_BY_OTHER":
                    setNotice({ kind: "lockedByOther" });
                    return;
                case "DISABLED":
                case "NO_ACTIVE_TOKEN":
                    setNotice({ kind: "outcome", outcome: answer.outcome });
                    return;
                case "FAILED":
                    setNotice({ kind: "failed", error: blankToNull(answer.lastRefreshError) });
                    return;
            }
        },
        [reloadStatus, startCooldown]
    );

    const run = useCallback(async (): Promise<void> => {
        // A ref, not the `running` state: a stale closure from a double click must not send a second request.
        if (runningRef.current) return;
        runningRef.current = true;
        setRunning(true);
        setNotice(null);
        try {
            const answer = await refreshKeetaToken();
            if (mounted.current) await apply(answer);
        } catch (err) {
            if (!mounted.current) return;
            setNotice(
                err instanceof KeetaApiError
                    ? { kind: "requestFailed", error: describeError(err, requestFailed) }
                    : { kind: "unreachable" }
            );
        } finally {
            runningRef.current = false;
            if (mounted.current) setRunning(false);
        }
    }, [apply, requestFailed]);

    const dismissToast = useCallback((): void => setRefreshedToastOpen(false), []);

    return { running, secondsLeft, notice, refreshedToastOpen, dismissToast, run };
}
