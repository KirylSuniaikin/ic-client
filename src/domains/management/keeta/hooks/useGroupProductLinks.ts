import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { describeError } from "../../_shared/utils/requestText";
import type { KeetaUsageRefTO } from "../types";
import type { UseKeetaGroupsResult } from "./useKeetaGroups";

export interface UseGroupProductLinksResult {
    status: "loading" | "ready" | "error";
    /** describeError text of the usage read. */
    error: string | null;
    /** As last read or written. */
    savedIds: readonly number[];
    /** The draft. */
    linkedIds: readonly number[];
    setLinkedIds: (ids: number[]) => void;
    /** The products as the server named them, to label one the product list no longer knows. */
    usageRefs: readonly KeetaUsageRefTO[];
    /** Set inequality of linkedIds vs savedIds: the server keeps each product's own group order, so ours is irrelevant. */
    dirty: boolean;
    /** Saved links only: a link added in this session is never locked. */
    isSavedLink: (productId: number) => boolean;
    retry: () => void;
    /** Writes linkedIds; on success savedIds = linkedIds = the answer's product ids. Rejects with the KeetaApiError. */
    save: () => Promise<void>;
}

function sameSet(a: readonly number[], b: readonly number[]): boolean {
    if (a.length !== b.length) return false;
    const other = new Set(b);
    return a.every(id => other.has(id));
}

/**
 * The products that offer one choice group, as a draft the group sheet's Save writes in one call. With no group
 * (a new one, not saved yet) it reads nothing and stays loading.
 */
export function useGroupProductLinks(groupId: number | null, actions: UseKeetaGroupsResult): UseGroupProductLinksResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const { loadUsage, replaceGroupProducts } = actions;
    const [status, setStatus] = useState<UseGroupProductLinksResult["status"]>("loading");
    const [error, setError] = useState<string | null>(null);
    const [savedIds, setSavedIds] = useState<number[]>([]);
    const [linkedIds, setLinkedIds] = useState<number[]>([]);
    const [usageRefs, setUsageRefs] = useState<KeetaUsageRefTO[]>([]);
    const [attempt, setAttempt] = useState(0);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (groupId === null) return;
        let cancelled = false;
        setStatus("loading");
        setError(null);
        void (async (): Promise<void> => {
            try {
                const usage = await loadUsage(groupId);
                if (cancelled) return;
                const ids = usage.products.map(product => product.id);
                setUsageRefs(usage.products);
                setSavedIds(ids);
                setLinkedIds(ids);
                setStatus("ready");
            } catch (failure) {
                if (cancelled) return;
                setError(describeError(failure, requestFailed));
                setStatus("error");
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [groupId, loadUsage, requestFailed, attempt]);

    const retry = useCallback((): void => setAttempt(prev => prev + 1), []);

    const isSavedLink = useCallback((productId: number): boolean => savedIds.includes(productId), [savedIds]);

    const save = useCallback(async (): Promise<void> => {
        if (groupId === null) return;
        const usage = await replaceGroupProducts(groupId, [...linkedIds]);
        if (!mounted.current) return;
        const ids = usage.products.map(product => product.id);
        setUsageRefs(usage.products);
        setSavedIds(ids);
        setLinkedIds(ids);
    }, [groupId, linkedIds, replaceGroupProducts]);

    const dirty = !sameSet(linkedIds, savedIds);

    return useMemo(
        () => ({ status, error, savedIds, linkedIds, setLinkedIds, usageRefs, dirty, isSavedLink, retry, save }),
        [status, error, savedIds, linkedIds, usageRefs, dirty, isSavedLink, retry, save]
    );
}
