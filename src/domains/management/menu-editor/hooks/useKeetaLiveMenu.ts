import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchKeetaLiveMenu } from "../../../../shared/api/menuAdmin";
import { describeError } from "../../_shared/utils/requestText";
import type { KeetaLiveMenuTO } from "../types";

export interface UseKeetaLiveMenuResult {
    /** The store the sheet is about; null while the sheet is closed. */
    shopId: number | null;
    /** Keeta's answer, a refusal included; null while a fetch is out or none was made. */
    report: KeetaLiveMenuTO | null;
    loading: boolean;
    /** Why the newest fetch failed outright, in words. */
    error: string | null;
    fetchMenu: (shopId: number) => Promise<void>;
    retry: () => void;
    close: () => void;
}

/**
 * Reads Keeta's live menu for one store at a time. A read changes nothing, so it does not wait for a check or a
 * send; a second fetch while one is out is ignored. Closing keeps the answer so the sheet can fade out with it.
 */
export function useKeetaLiveMenu(): UseKeetaLiveMenuResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [shopId, setShopId] = useState<number | null>(null);
    const [report, setReport] = useState<KeetaLiveMenuTO | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const shopIdRef = useRef<number | null>(null);
    const loadingRef = useRef(false);
    const sequence = useRef(0);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const fetchMenu = useCallback(async (target: number): Promise<void> => {
        if (loadingRef.current) return;
        const mine = ++sequence.current;
        loadingRef.current = true;
        shopIdRef.current = target;
        setShopId(target);
        setLoading(true);
        setReport(null);
        setError(null);
        try {
            const answer = await fetchKeetaLiveMenu(target);
            if (!mounted.current || mine !== sequence.current) return;
            setReport(answer);
        } catch (failure) {
            if (!mounted.current || mine !== sequence.current) return;
            setError(describeError(failure, requestFailed.current));
        } finally {
            if (mine === sequence.current) {
                loadingRef.current = false;
                if (mounted.current) setLoading(false);
            }
        }
    }, []);

    const retry = useCallback((): void => {
        if (shopIdRef.current !== null) void fetchMenu(shopIdRef.current);
    }, [fetchMenu]);

    const close = useCallback((): void => {
        shopIdRef.current = null;
        setShopId(null);
    }, []);

    return useMemo(
        () => ({ shopId, report, loading, error, fetchMenu, retry, close }),
        [shopId, report, loading, error, fetchMenu, retry, close]
    );
}
