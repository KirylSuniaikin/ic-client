import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchKeetaSyncs, syncKeetaMenu } from "../../../../shared/api/keeta";
import { useManagementBranchScope } from "../../_shared/context/ManagementBranchScope";
import type { IBranch } from "../../inventory/types";
import type { KeetaShopTO, KeetaSyncLogTO, KeetaSyncReportTO, KeetaSyncTarget } from "../types";
import { describeError } from "../utils/keetaFormat";

const HISTORY_LIMIT = 20;

export type KeetaSyncPhase = "idle" | "checking" | "review" | "sending";

export interface UseKeetaSyncResult {
    /** The shops a menu can be sent to: still authorized and mapped to a branch. */
    syncShops: KeetaShopTO[];
    shop: KeetaShopTO | null;
    selectShop: (shopId: number) => void;
    branches: IBranch[];
    /** Only meaningful without a sync shop: the branch a dry run is aimed at. */
    branchId: string | null;
    selectBranch: (branchId: string) => void;
    /** A live sync needs a shop; a branch-only target can be dry-run but never sent. */
    canSendLive: boolean;
    phase: KeetaSyncPhase;
    /** The dry run while it waits for the owner's decision. */
    report: KeetaSyncReportTO | null;
    /** The dry run was answered with a refusal instead of a report (unmapped, busy, unknown branch). */
    refusal: KeetaSyncReportTO | null;
    /** What the live sync answered: submitted, or the refusal. */
    liveResult: KeetaSyncReportTO | null;
    error: string | null;
    history: KeetaSyncLogTO[];
    historyLoading: boolean;
    historyError: string | null;
    startSync: () => Promise<void>;
    confirmSend: () => Promise<void>;
    cancelReview: () => void;
    reloadHistory: () => Promise<void>;
}

/**
 * The Sync to Keeta flow: dry run first, then (only if the owner confirms and the menu is valid) the
 * live sync, then the history reloads so the new row appears. Edits never reach Keeta any other way.
 */
export function useKeetaSync(shops: KeetaShopTO[]): UseKeetaSyncResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const { branches, homeBranch } = useManagementBranchScope();
    const [selectedShopId, setSelectedShopId] = useState<number | null>(null);
    const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
    const [phase, setPhase] = useState<KeetaSyncPhase>("idle");
    const [report, setReport] = useState<KeetaSyncReportTO | null>(null);
    const [refusal, setRefusal] = useState<KeetaSyncReportTO | null>(null);
    const [liveResult, setLiveResult] = useState<KeetaSyncReportTO | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [history, setHistory] = useState<KeetaSyncLogTO[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState<string | null>(null);
    const mounted = useRef(true);
    const historyRequest = useRef(0);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const syncShops = useMemo(
        () => shops.filter(candidate => !candidate.removedAt && Boolean(candidate.branchId)),
        [shops]
    );
    const shop = syncShops.find(candidate => candidate.shopId === selectedShopId) ?? syncShops[0] ?? null;
    const branchId = selectedBranchId ?? homeBranch?.id ?? branches[0]?.id ?? null;
    const shopId = shop?.shopId;

    const loadHistory = useCallback(async (forShopId: number | undefined): Promise<void> => {
        // A slower earlier read must not overwrite the newer one (the owner switched shops meanwhile).
        const request = ++historyRequest.current;
        setHistoryLoading(true);
        setHistoryError(null);
        try {
            const rows = await fetchKeetaSyncs(forShopId, HISTORY_LIMIT);
            if (mounted.current && request === historyRequest.current) setHistory(rows);
        } catch (err) {
            if (mounted.current && request === historyRequest.current) setHistoryError(describeError(err, requestFailed));
        } finally {
            if (mounted.current && request === historyRequest.current) setHistoryLoading(false);
        }
    }, [requestFailed]);

    useEffect(() => {
        void loadHistory(shopId);
    }, [loadHistory, shopId]);

    const clearAnswers = useCallback((): void => {
        setReport(null);
        setRefusal(null);
        setLiveResult(null);
        setError(null);
    }, []);

    const selectShop = useCallback((id: number): void => {
        setSelectedShopId(id);
        clearAnswers();
    }, [clearAnswers]);

    const selectBranch = useCallback((id: string): void => {
        setSelectedBranchId(id);
        clearAnswers();
    }, [clearAnswers]);

    const startSync = useCallback(async (): Promise<void> => {
        const target: KeetaSyncTarget | null = shop !== null
            ? { shopId: shop.shopId }
            : branchId !== null ? { branchId } : null;
        if (target === null) return;
        clearAnswers();
        setPhase("checking");
        try {
            const result = await syncKeetaMenu(target, true);
            if (!mounted.current) return;
            if (result.outcome === "DRY_RUN") {
                setReport(result);
                setPhase("review");
            } else {
                setRefusal(result);
                setPhase("idle");
            }
        } catch (err) {
            if (!mounted.current) return;
            setError(describeError(err, requestFailed));
            setPhase("idle");
        }
    }, [clearAnswers, shop, branchId, requestFailed]);

    const confirmSend = useCallback(async (): Promise<void> => {
        if (shop === null || report === null || !report.valid) return;
        setPhase("sending");
        try {
            const result = await syncKeetaMenu({ shopId: shop.shopId }, false);
            if (!mounted.current) return;
            setReport(null);
            setLiveResult(result);
        } catch (err) {
            if (!mounted.current) return;
            setReport(null);
            setError(describeError(err, requestFailed));
        }
        setPhase("idle");
        await loadHistory(shop.shopId);
    }, [shop, report, loadHistory, requestFailed]);

    const cancelReview = useCallback((): void => {
        // Once the live request is out it cannot be recalled; the sheet stays until it answers.
        if (phase === "sending") return;
        setReport(null);
        setPhase("idle");
    }, [phase]);

    const reloadHistory = useCallback((): Promise<void> => loadHistory(shopId), [loadHistory, shopId]);

    return {
        syncShops,
        shop,
        selectShop,
        branches,
        branchId,
        selectBranch,
        canSendLive: shop !== null,
        phase,
        report,
        refusal,
        liveResult,
        error,
        history,
        historyLoading,
        historyError,
        startSync,
        confirmSend,
        cancelReview,
        reloadHistory,
    };
}
