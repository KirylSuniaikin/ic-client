import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchModifierTargets } from "../../../../shared/api/modifierGroups";
import { describeError } from "../../_shared/utils/requestText";
import type { ModifierTargetsTO } from "../modifierGroupTypes";
import type { LoadStatus } from "../types";

export interface UseModifierTargetsResult {
    /** null until the first read answers; kept when a later read fails. */
    targets: ModifierTargetsTO | null;
    status: LoadStatus;
    error: string | null;
    /** Idle: reads once. Any other state: nothing. Safe to call from an effect that runs twice. */
    ensureLoaded: () => void;
    /** Reads again (Retry); the targets on screen stay meanwhile. */
    reload: () => Promise<void>;
}

/** What a group can attach to and pick from (`GET /targets`). Nothing is requested until a sheet asks (`ensureLoaded`). */
export function useModifierTargets(): UseModifierTargetsResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [targets, setTargets] = useState<ModifierTargetsTO | null>(null);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    const loadSequence = useRef(0);
    // A ref, not the status: an effect that runs twice (StrictMode) sees the same value both times.
    const requested = useRef(false);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const load = useCallback(async (): Promise<void> => {
        requested.current = true;
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setError(null);
        try {
            const answer = await fetchModifierTargets();
            if (!mounted.current || sequence !== loadSequence.current) return;
            setTargets(answer);
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current || sequence !== loadSequence.current) return;
            setError(describeError(failure, requestFailed.current));
            setStatus("error");
        }
    }, []);

    const ensureLoaded = useCallback((): void => {
        if (requested.current) return;
        void load();
    }, [load]);

    return useMemo(() => ({ targets, status, error, ensureLoaded, reload: load }), [targets, status, error, ensureLoaded, load]);
}
