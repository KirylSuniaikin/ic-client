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
    /** The check that stopped the newest Send: a DRY_RUN that is not clean, or a refusal. Null when it got past the check. */
    blocked: KeetaSyncReportTO | null;
    /** The newest push answer of the store: SUBMITTED, or the backend's or Keeta's refusal. */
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
    /** The store the confirm sheet asks about; null while it is closed. */
    confirmShopId: number | null;
    /** A check or a push that failed outright, shown on the confirm sheet. */
    sendError: string | null;
    askToSend: (shopId: number) => void;
    cancelSend: () => void;
    confirmSend: () => Promise<void>;
    /**
     * Sync to channels: every store of the overview, one after another, each with the same check-then-push as its
     * own Send. Resolves true when every store got an answer (sent, or stopped by its check); false when a request
     * failed outright (`sendError` says why, and the stores after it were not tried) or another request was out.
     */
    sendAll: () => Promise<boolean>;
}

type AnswersByShop = UseAggregatorsResult["answers"];

/**
 * The Keeta stores of Config → Menu → Aggregators and what the owner has done to them this visit. Nothing is
 * requested until the section asks (`ensureLoaded`). One request is out at a time for the whole section, which
 * also keeps the owner from tripping the backend's own BUSY.
 *
 * One Send per store: Confirm runs a dry run and pushes only when it is clean (`isCleanDryRun`), so the check
 * always reads the menu as it is at the moment of sending. A check that is not clean pushes nothing.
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
    const [confirmShopId, setConfirmShopId] = useState<number | null>(null);
    const [sendError, setSendError] = useState<string | null>(null);
    // What the stable actions read. Each is written together with its state, in the same call, so a click
    // that lands before React has rendered still sees the request a click before it started.
    const workingRef = useRef<AggregatorWorking | null>(null);
    const overviewRef = useRef<AggregatorsTO | null>(null);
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
            overviewRef.current = read;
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

    const askToSend = useCallback(
        (shopId: number): void => {
            if (workingRef.current !== null) return;
            setSendError(null);
            putConfirmShopId(shopId);
        },
        [putConfirmShopId]
    );

    const cancelSend = useCallback((): void => {
        // Once the check is out the push may follow it, and a push cannot be recalled: the confirm stays until both are done.
        if (workingRef.current !== null) return;
        putConfirmShopId(null);
        setSendError(null);
    }, [putConfirmShopId]);

    /** The dry run, then the push only when it was clean. False when a request failed outright (the confirm stays). */
    const checkThenPush = useCallback(
        async (shopId: number): Promise<boolean> => {
            let report: KeetaSyncReportTO;
            try {
                report = await dryRunKeeta({ shopId });
            } catch (failure) {
                if (mounted.current) setSendError(describeError(failure, requestFailed.current));
                return false;
            }
            if (!mounted.current) return false;
            if (!isCleanDryRun(report)) {
                putAnswers(shopId, { blocked: report, push: null, error: null });
                return true;
            }
            startWork(shopId, "send");
            try {
                const answer = await pushKeeta(shopId);
                if (!mounted.current) return false;
                putAnswers(shopId, { blocked: null, push: answer, error: null });
                // Not awaited: the rows stay on screen while the overview catches up with the new sync.
                void load();
                return true;
            } catch (failure) {
                // Nothing reached an answer: the confirm stays open, and Confirm again repeats both calls.
                if (mounted.current) setSendError(describeError(failure, requestFailed.current));
                return false;
            }
        },
        [startWork, putAnswers, load]
    );

    const confirmSend = useCallback(
        async (): Promise<void> => {
            const shopId = confirmShopIdRef.current;
            if (shopId === null || workingRef.current !== null) return;
            startWork(shopId, "check");
            setSendError(null);
            try {
                const answered = await checkThenPush(shopId);
                if (answered && mounted.current) putConfirmShopId(null);
            } finally {
                endWork();
            }
        },
        [startWork, checkThenPush, putConfirmShopId, endWork]
    );

    const sendAll = useCallback(async (): Promise<boolean> => {
        if (workingRef.current !== null) return false;
        const shops = overviewRef.current?.shops ?? [];
        setSendError(null);
        try {
            for (const shop of shops) {
                startWork(shop.shopId, "check");
                const answered = await checkThenPush(shop.shopId);
                if (!answered) return false;
            }
            return true;
        } finally {
            endWork();
        }
    }, [startWork, checkThenPush, endWork]);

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
            confirmShopId,
            sendError,
            askToSend,
            cancelSend,
            confirmSend,
            sendAll,
        }),
        [
            overview,
            status,
            error,
            ensureLoaded,
            load,
            working,
            answers,
            confirmShopId,
            sendError,
            askToSend,
            cancelSend,
            confirmSend,
            sendAll,
        ]
    );
}
