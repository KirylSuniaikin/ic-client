import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchKeetaSyncs } from "../../../../shared/api/keeta";
import type { KeetaSyncLogTO } from "../types";
import { describeError } from "../utils/keetaFormat";

const HISTORY_LIMIT = 20;

export interface UseKeetaSyncHistoryResult {
    entries: KeetaSyncLogTO[];
    loading: boolean;
    error: string | null;
    reload: () => Promise<void>;
}

/** The newest syncs of every shop, read on mount. A failed read keeps the rows already on screen. */
export function useKeetaSyncHistory(): UseKeetaSyncHistoryResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [entries, setEntries] = useState<KeetaSyncLogTO[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    const latestRequest = useRef(0);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const reload = useCallback(async (): Promise<void> => {
        // A slower earlier read must not overwrite the newer one.
        const request = ++latestRequest.current;
        const isNewest = (): boolean => mounted.current && request === latestRequest.current;
        setLoading(true);
        setError(null);
        try {
            const rows = await fetchKeetaSyncs(undefined, HISTORY_LIMIT);
            if (isNewest()) setEntries(rows);
        } catch (err) {
            if (isNewest()) setError(describeError(err, requestFailed));
        } finally {
            if (isNewest()) setLoading(false);
        }
    }, [requestFailed]);

    useEffect(() => {
        void reload();
    }, [reload]);

    return { entries, loading, error, reload };
}
