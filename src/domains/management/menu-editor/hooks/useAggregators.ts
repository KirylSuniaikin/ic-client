import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { dryRunKeeta, fetchAggregators, pushKeeta } from "../../../../shared/api/menuAdmin";
import { describeError } from "../../_shared/utils/requestText";
import type { KeetaSyncReportTO } from "../../keeta/types";
import type { AggregatorsTO, LoadStatus } from "../types";
import { isCleanDryRun } from "../utils/aggregators";

export type AggregatorWork = "check" | "send";

export interface AggregatorWorking {
    shopId: number;
    work: AggregatorWork;
}

export interface AggregatorShopAnswers {
    /** The newest dry run of the store: a DRY_RUN report, clean or not, or the refusal it got. */
    check: KeetaSyncReportTO | null;
    /** The newest push of the store: SUBMITTED, or the backend's or Keeta's refusal. */
    push: KeetaSyncReportTO | null;
    /** The newest request of the store that failed outright, in words. */
    error: string | null;
}

export interface UseAggregatorsResult {
    overview: AggregatorsTO | null;
    status: LoadStatus;
    /** Why the newest overview read failed. */
    error: string | null;
    /** Idle: reads the overview once. Any other state: nothing. Safe in an effect that runs twice. */
    ensureLoaded: () => void;
    /** Reads the overview again; the stores on screen stay meanwhile. */
    reload: () => Promise<void>;
    /** The one request out for the whole section, or null. */
    working: AggregatorWorking | null;
    /** By shop id; a store with nothing done yet has no entry. */
    answers: Readonly<Record<number, AggregatorShopAnswers>>;
    /** The store whose DRY_RUN the review sheet shows; null while it is closed. */
    reviewShopId: number | null;
    /** The store the confirm sheet asks about; null while it is closed. */
    confirmShopId: number | null;
    /** A push that failed outright, shown on the confirm sheet. */
    sendError: string | null;
    checkMenu: (shopId: number) => Promise<void>;
    closeReview: () => void;
    askToSend: (shopId: number) => void;
    cancelSend: () => void;
    confirmSend: () => Promise<void>;
}

type AnswersByShop = UseAggregatorsResult["answers"];

const NO_ANSWERS: AggregatorShopAnswers = { check: null, push: null, error: null };

/**
 * The Keeta stores of Config → Menu → Aggregators and what the owner has done to them this visit. Nothing is
 * requested until the section asks (`ensureLoaded`). One request is out at a time for the whole section, which
 * also keeps the owner from tripping the backend's own BUSY.
 *
 * A store can be sent only while its newest check answered a clean DRY_RUN (`isCleanDryRun`). Any push that
 * Keeta or the backend answered, refusals included, spends that check: the menu may have changed since, and
 * the owner checks again.
 */
export function useAggregators(): UseAggregatorsResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [overview, setOverview] = useState<AggregatorsTO | null>(null);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
    const [working, setWorking] = useState<AggregatorWorking | null>(null);
    const [answers, setAnswers] = useState<AnswersByShop>({});
    const [reviewShopId, setReviewShopId] = useState<number | null>(null);
    const [confirmShopId, setConfirmShopId] = useState<number | null>(null);
    const [sendError, setSendError] = useState<string | null>(null);
    // What the stable actions read. Each is written together with its state, in the same call, so a click
    // that lands before React has rendered still sees the request a click before it started.
    const workingRef = useRef<AggregatorWorking | null>(null);
    const answersRef = useRef<AnswersByShop>({});
    const confirmShopIdRef = useRef<number | null>(null);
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
        // A slower answer to an earlier read must not overwrite the one awaited now.
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setError(null);
        try {
            const read = await fetchAggregators();
            if (!mounted.current || sequence !== loadSequence.current) return;
            setOverview(read);
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current || sequence !== loadSequence.current) return;
            // The stores already read stay: a failed refresh is no reason to empty the screen.
            setError(describeError(failure, requestFailed.current));
            setStatus("error");
        }
    }, []);

    const ensureLoaded = useCallback((): void => {
        if (requested.current) return;
        void load();
    }, [load]);

    const startWork = useCallback((shopId: number, work: AggregatorWork): void => {
        const started: AggregatorWorking = { shopId, work };
        workingRef.current = started;
        setWorking(started);
    }, []);

    const endWork = useCallback((): void => {
        workingRef.current = null;
        if (mounted.current) setWorking(null);
    }, []);

    const putAnswers = useCallback((shopId: number, next: AggregatorShopAnswers): void => {
        answersRef.current = { ...answersRef.current, [shopId]: next };
        setAnswers(answersRef.current);
    }, []);

    const putConfirmShopId = useCallback((shopId: number | null): void => {
        confirmShopIdRef.current = shopId;
        setConfirmShopId(shopId);
    }, []);

    const checkMenu = useCallback(
        async (shopId: number): Promise<void> => {
            if (workingRef.current !== null) return;
            startWork(shopId, "check");
            putAnswers(shopId, NO_ANSWERS);
            setReviewShopId(null);
            try {
                const report = await dryRunKeeta({ shopId });
                if (!mounted.current) return;
                putAnswers(shopId, { check: report, push: null, error: null });
                if (report.outcome === "DRY_RUN") setReviewShopId(shopId);
            } catch (failure) {
                if (!mounted.current) return;
                putAnswers(shopId, { check: null, push: null, error: describeError(failure, requestFailed.current) });
            } finally {
                endWork();
            }
        },
        [startWork, putAnswers, endWork]
    );

    const closeReview = useCallback((): void => setReviewShopId(null), []);

    const askToSend = useCallback(
        (shopId: number): void => {
            if (workingRef.current !== null || !isCleanDryRun(answersRef.current[shopId]?.check)) return;
            setReviewShopId(null);
            setSendError(null);
            putConfirmShopId(shopId);
        },
        [putConfirmShopId]
    );

    const cancelSend = useCallback((): void => {
        // Once the push is out it cannot be recalled; the confirm stays until Keeta answers.
        if (workingRef.current?.work === "send") return;
        putConfirmShopId(null);
        setSendError(null);
    }, [putConfirmShopId]);

    const confirmSend = useCallback(
        async (): Promise<void> => {
            const shopId = confirmShopIdRef.current;
            if (shopId === null || workingRef.current !== null) return;
            startWork(shopId, "send");
            setSendError(null);
            try {
                const answer = await pushKeeta(shopId);
                if (!mounted.current) return;
                // Any answer spends the check: the owner checks again before the next send.
                putAnswers(shopId, { check: null, push: answer, error: null });
                putConfirmShopId(null);
                // Not awaited: the rows stay on screen while the overview catches up with the new sync.
                void load();
            } catch (failure) {
                if (!mounted.current) return;
                // Nothing reached an answer: the confirm stays open, and with it the check that allowed it.
                setSendError(describeError(failure, requestFailed.current));
            } finally {
                endWork();
            }
        },
        [startWork, putAnswers, putConfirmShopId, load, endWork]
    );

    // Memoized, so a consumer that takes the result as a prop or a dependency gets a new object only when
    // something in it changed.
    return useMemo(
        () => ({
            overview,
            status,
            error,
            ensureLoaded,
            reload: load,
            working,
            answers,
            reviewShopId,
            confirmShopId,
            sendError,
            checkMenu,
            closeReview,
            askToSend,
            cancelSend,
            confirmSend,
        }),
        [
            overview,
            status,
            error,
            ensureLoaded,
            load,
            working,
            answers,
            reviewShopId,
            confirmShopId,
            sendError,
            checkMenu,
            closeReview,
            askToSend,
            cancelSend,
            confirmSend,
        ]
    );
}
