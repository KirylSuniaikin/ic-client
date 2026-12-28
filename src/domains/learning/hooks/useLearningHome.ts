import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../shared/utils/logger";
import { fetchLearningHome } from "../api";
import { LearningApiError } from "../types";
import type { LearningHomeTO, LearningScope } from "../types";

export interface LearningFailure {
    status: number | null;
    code: string | null;
}

export function failureOf(error: unknown): LearningFailure {
    return error instanceof LearningApiError
        ? { status: error.status, code: error.code }
        : { status: null, code: null };
}

export interface UseLearningHomeResult {
    home: LearningHomeTO | null;
    loading: boolean;
    error: LearningFailure | null;
    /** Re-fetches; a screen that already has data keeps showing it meanwhile. */
    reload: () => void;
}

export function useLearningHome(scope: LearningScope): UseLearningHomeResult {
    const [home, setHome] = useState<LearningHomeTO | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<LearningFailure | null>(null);
    const [attempt, setAttempt] = useState(0);
    const hasHome = useRef(false);

    useEffect(() => {
        let alive = true;
        if (!hasHome.current) setLoading(true);
        setError(null);
        fetchLearningHome(scope)
            .then((next) => {
                if (!alive) return;
                hasHome.current = true;
                setHome(next);
            })
            .catch((e: unknown) => {
                if (!alive) return;
                const failure = failureOf(e);
                logger.warn("learning home failed", { code: failure.code, status: failure.status });
                const terminal = failure.code === "feature_not_enabled" || failure.code === "learning_not_available";
                if (terminal) {
                    // The feature went away while the page was open: drop the stale list so "not available" shows.
                    hasHome.current = false;
                    setHome(null);
                }
                if (terminal || !hasHome.current) setError(failure);
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [scope, attempt]);

    const reload = useCallback((): void => setAttempt((n) => n + 1), []);
    return { home, loading, error, reload };
}
