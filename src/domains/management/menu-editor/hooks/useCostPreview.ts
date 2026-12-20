// Assumed: `loading` is true from the moment a request is asked, the delay included, so the panel never shows "add ingredients" for a request about to be sent.
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { previewMenuCost } from "../../../../shared/api/menuAdmin";
import { describeError } from "../../_shared/utils/requestText";
import type { CostPreviewRequest, CostPreviewResponse } from "../types";

/** How long the request must stay as it is before it is sent: typing a price asks once, not once per key. */
export const COST_PREVIEW_DEBOUNCE_MS = 400;

export interface UseCostPreviewResult {
    /** The latest answer. It stays on screen while the next one is on its way and after a failure; null with nothing to cost. */
    result: CostPreviewResponse | null;
    /** The request now asked has no answer yet: it is waiting out the delay or on its way. */
    loading: boolean;
    error: string | null;
    /** Sends the request now asked at once, without waiting out the delay. */
    retry: () => void;
}

/**
 * The live cost of the item being edited. A change to the request, or to the ingredient list it was costed
 * against (`ingredientsVersion`), is sent once it has stayed unchanged for `COST_PREVIEW_DEBOUNCE_MS`. A null
 * request (no good recipe line yet) asks nothing and shows nothing. Only the answer to the latest request that was
 * sent is kept, so a slow answer to an earlier one cannot overwrite a newer figure.
 */
export function useCostPreview(request: CostPreviewRequest | null, ingredientsVersion: number): UseCostPreviewResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so `send` stays the same function when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");

    // What is asked, as one string: the request itself and the version of the ingredient list it is costed against.
    const key = request === null ? null : `${ingredientsVersion}|${JSON.stringify(request)}`;
    // The effect and `retry` read the request through a ref, so a new object with the same content restarts nothing.
    const latest = useRef({ request, key });
    latest.current = { request, key };

    const [result, setResult] = useState<CostPreviewResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    // The key whose answer, or failure, has landed: the figures on screen are current exactly when it is the key now asked.
    const [settledKey, setSettledKey] = useState<string | null>(null);
    const sequence = useRef(0);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const send = useCallback(async (asked: CostPreviewRequest, askedKey: string): Promise<void> => {
        const mine = ++sequence.current;
        setError(null);
        try {
            const answer = await previewMenuCost(asked);
            if (!mounted.current || mine !== sequence.current) return;
            setResult(answer);
        } catch (failure) {
            if (!mounted.current || mine !== sequence.current) return;
            // The figures already shown stay: a failed refresh is no reason to empty the panel.
            setError(describeError(failure, requestFailed.current));
        }
        setSettledKey(askedKey);
    }, []);

    useEffect(() => {
        const asked = latest.current.request;
        if (key === null || asked === null) {
            // Nothing to cost: an answer still on its way, and the figures on screen, no longer describe anything.
            sequence.current += 1;
            setResult(null);
            setError(null);
            setSettledKey(null);
            return undefined;
        }
        const handle = setTimeout(() => {
            timer.current = null;
            void send(asked, key);
        }, COST_PREVIEW_DEBOUNCE_MS);
        timer.current = handle;
        return () => {
            clearTimeout(handle);
            if (timer.current === handle) timer.current = null;
        };
    }, [key, send]);

    const retry = useCallback((): void => {
        const { request: asked, key: askedKey } = latest.current;
        if (asked === null || askedKey === null) return;
        if (timer.current !== null) {
            clearTimeout(timer.current);
            timer.current = null;
        }
        setSettledKey(null);
        void send(asked, askedKey);
    }, [send]);

    // Derived here, not only cleared in the effect, so the render after the request went away shows nothing stale.
    return {
        result: key === null ? null : result,
        loading: key !== null && settledKey !== key,
        error: key === null ? null : error,
        retry,
    };
}
