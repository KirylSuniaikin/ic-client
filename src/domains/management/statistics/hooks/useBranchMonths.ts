import {useCallback, useEffect, useRef, useState} from "react";
import {getBusinessBranchMonths} from "../../../../shared/api/management";
import type {BranchMonthsResponse} from "../types";
import {logger} from "../../../../shared/utils/logger";

type UseBranchMonths = {
    data: BranchMonthsResponse | null;
    loading: boolean;
    /** True when the last request failed; cleared by the next one. */
    failed: boolean;
    reload: () => void;
};

/**
 * Loads the Business overview (branch by month) for a month range given as yyyy-MM keys. Refetches
 * when either key changes; an answer for a range that has since been replaced is dropped.
 */
export function useBranchMonths(from: string, to: string, enabled: boolean): UseBranchMonths {
    const [data, setData] = useState<BranchMonthsResponse | null>(null);
    const [loading, setLoading] = useState<boolean>(enabled);
    const [failed, setFailed] = useState<boolean>(false);
    const [reloadKey, setReloadKey] = useState<number>(0);
    const seqRef = useRef<number>(0);

    useEffect(() => {
        if (!enabled) return;
        const seq = ++seqRef.current;
        setLoading(true);
        setFailed(false);
        getBusinessBranchMonths(from, to)
            .then(next => {
                if (seq === seqRef.current) setData(next);
            })
            .catch((e: unknown) => {
                logger.error("Failed to load the business overview", e);
                if (seq === seqRef.current) setFailed(true);
            })
            .finally(() => {
                if (seq === seqRef.current) setLoading(false);
            });
    }, [from, to, enabled, reloadKey]);

    const reload = useCallback((): void => setReloadKey(k => k + 1), []);

    return {data, loading, failed, reload};
}
