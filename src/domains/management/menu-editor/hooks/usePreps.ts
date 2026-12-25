import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchPreps } from "../../../../shared/api/recipes";
import { describeError } from "../../_shared/utils/requestText";
import type { LoadStatus, PrepSummaryTO } from "../types";

export interface UsePrepsResult {
    /** Sorted by name, case-insensitively. */
    preps: PrepSummaryTO[];
    status: LoadStatus;
    error: string | null;
    /** The rows already shown stay on screen meanwhile. */
    reload: () => Promise<void>;
}

/** The prep products list, read once when the section mounts. A slower answer to an earlier read is dropped. */
export function usePreps(): UsePrepsResult {
    const { t } = useTranslation("menuAdmin");
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [preps, setPreps] = useState<PrepSummaryTO[]>([]);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    const sequence = useRef(0);

    const reload = useCallback(async (): Promise<void> => {
        const current = ++sequence.current;
        setStatus("loading");
        setError(null);
        try {
            const rows = await fetchPreps();
            if (!mounted.current || current !== sequence.current) return;
            setPreps([...rows].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.id - b.id));
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current || current !== sequence.current) return;
            setError(describeError(failure, requestFailed.current));
            setStatus("error");
        }
    }, []);

    useEffect(() => {
        mounted.current = true;
        void reload();
        return () => {
            mounted.current = false;
        };
    }, [reload]);

    return { preps, status, error, reload };
}
