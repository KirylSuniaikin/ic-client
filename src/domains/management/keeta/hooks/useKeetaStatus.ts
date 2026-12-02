import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchKeetaStatus, mapKeetaShopToBranch, runKeetaConnectionTest } from "../../../../shared/api/keeta";
import type { KeetaConnectionTestTO, KeetaStatusTO } from "../types";
import { describeError } from "../utils/keetaFormat";
import { useKeetaTokenRefresh } from "./useKeetaTokenRefresh";
import type { KeetaTokenRefreshState } from "./useKeetaTokenRefresh";

export interface KeetaConnectionTestState {
    running: boolean;
    result: KeetaConnectionTestTO | null;
    error: string | null;
}

/** The refusal of one shop's branch mapping, kept with the shop so the card can show it on that row. */
export interface KeetaMappingFailure {
    shopId: number;
    message: string;
}

export interface UseKeetaStatusResult {
    status: KeetaStatusTO | null;
    loading: boolean;
    error: string | null;
    reload: () => Promise<void>;
    /** The shop whose mapping request is in flight, if any. */
    mappingShopId: number | null;
    mappingFailure: KeetaMappingFailure | null;
    mapShopToBranch: (shopId: number, branchId: string) => Promise<void>;
    connectionTest: KeetaConnectionTestState;
    runConnectionTest: () => Promise<void>;
    tokenRefresh: KeetaTokenRefreshState;
}

const IDLE_CONNECTION_TEST: KeetaConnectionTestState = { running: false, result: null, error: null };

/**
 * The one status read the Keeta screen shares. It loads once on mount; a branch mapping or an hours push
 * reloads it. Every refusal ends up in state as text for the owner, never swallowed.
 */
export function useKeetaStatus(): UseKeetaStatusResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [status, setStatus] = useState<KeetaStatusTO | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [mappingShopId, setMappingShopId] = useState<number | null>(null);
    const [mappingFailure, setMappingFailure] = useState<KeetaMappingFailure | null>(null);
    const [connectionTest, setConnectionTest] = useState<KeetaConnectionTestState>(IDLE_CONNECTION_TEST);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const reload = useCallback(async (): Promise<void> => {
        setLoading(true);
        setError(null);
        try {
            const loaded = await fetchKeetaStatus();
            if (mounted.current) setStatus(loaded);
        } catch (err) {
            if (mounted.current) setError(describeError(err, requestFailed));
        } finally {
            if (mounted.current) setLoading(false);
        }
    }, [requestFailed]);

    useEffect(() => {
        void reload();
    }, [reload]);

    const mapShopToBranch = useCallback(async (shopId: number, branchId: string): Promise<void> => {
        setMappingShopId(shopId);
        setMappingFailure(null);
        try {
            await mapKeetaShopToBranch(shopId, branchId);
        } catch (err) {
            if (mounted.current) setMappingFailure({ shopId, message: describeError(err, requestFailed) });
            return;
        } finally {
            if (mounted.current) setMappingShopId(null);
        }
        await reload();
    }, [reload, requestFailed]);

    const runConnectionTest = useCallback(async (): Promise<void> => {
        setConnectionTest({ running: true, result: null, error: null });
        try {
            const result = await runKeetaConnectionTest();
            if (mounted.current) setConnectionTest({ running: false, result, error: null });
        } catch (err) {
            if (mounted.current) setConnectionTest({ running: false, result: null, error: describeError(err, requestFailed) });
        }
    }, [requestFailed]);

    const tokenRefresh = useKeetaTokenRefresh(reload);

    return { status, loading, error, reload, mappingShopId, mappingFailure, mapShopToBranch, connectionTest, runConnectionTest, tokenRefresh };
}
