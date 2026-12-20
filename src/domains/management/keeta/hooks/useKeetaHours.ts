import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { compareKeetaHours, pushKeetaHours } from "../../../../shared/api/keeta";
import type { KeetaHoursResultTO } from "../types";
import { describeError } from "../utils/keetaFormat";

type HoursWork = "compare" | "preview" | "push";

export interface UseKeetaHoursResult {
    /** What is in flight, so the card can disable both buttons and say which. */
    working: HoursWork | null;
    /** The newest comparison with Keeta's week, or a refusal to compare. */
    comparison: KeetaHoursResultTO | null;
    /** The dry run's week while it waits for the owner's confirmation; null once confirmed or dismissed. */
    preview: KeetaHoursResultTO | null;
    /** A push that was refused (at the dry run or live) or sent: the owner reads it in words. */
    pushResult: KeetaHoursResultTO | null;
    error: string | null;
    compare: () => Promise<void>;
    startPush: () => Promise<void>;
    confirmPush: () => Promise<void>;
    cancelPush: () => void;
}

/**
 * One shop's hours actions. A push is always a dry run first: the owner sees the exact week, and only
 * a confirmed second call (`dryRun=false`) sends it. `onPushed` fires after Keeta accepted the week,
 * so the status page can reload the summary it shows.
 */
export function useKeetaHours(shopId: number, onPushed: () => void): UseKeetaHoursResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [working, setWorking] = useState<HoursWork | null>(null);
    const [comparison, setComparison] = useState<KeetaHoursResultTO | null>(null);
    const [preview, setPreview] = useState<KeetaHoursResultTO | null>(null);
    const [pushResult, setPushResult] = useState<KeetaHoursResultTO | null>(null);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const compare = useCallback(async (): Promise<void> => {
        setWorking("compare");
        setError(null);
        try {
            const result = await compareKeetaHours(shopId);
            if (mounted.current) setComparison(result);
        } catch (err) {
            if (mounted.current) setError(describeError(err, requestFailed));
        } finally {
            if (mounted.current) setWorking(null);
        }
    }, [shopId, requestFailed]);

    const startPush = useCallback(async (): Promise<void> => {
        setWorking("preview");
        setError(null);
        setPushResult(null);
        try {
            const result = await pushKeetaHours(shopId, true);
            if (!mounted.current) return;
            if (result.outcome === "DRY_RUN") setPreview(result);
            else setPushResult(result);
        } catch (err) {
            if (mounted.current) setError(describeError(err, requestFailed));
        } finally {
            if (mounted.current) setWorking(null);
        }
    }, [shopId, requestFailed]);

    const confirmPush = useCallback(async (): Promise<void> => {
        setWorking("push");
        setError(null);
        try {
            const result = await pushKeetaHours(shopId, false);
            if (!mounted.current) return;
            setPreview(null);
            setPushResult(result);
            // A pushed week replaces what Keeta held, so the comparison on screen is stale.
            if (result.outcome === "PUSHED") {
                setComparison(null);
                onPushed();
            }
        } catch (err) {
            if (mounted.current) {
                setPreview(null);
                setError(describeError(err, requestFailed));
            }
        } finally {
            if (mounted.current) setWorking(null);
        }
    }, [shopId, onPushed, requestFailed]);

    const cancelPush = useCallback((): void => setPreview(null), []);

    return { working, comparison, preview, pushResult, error, compare, startPush, confirmPush, cancelPush };
}
