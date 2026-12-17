import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchKeetaProduct } from "../../../../shared/api/keeta";
import { describeError } from "../../_shared/utils/requestText";
import type { KeetaProductTO } from "../../keeta/types";
import type { LoadStatus } from "../types";

export interface UseItemKeetaProductsResult {
    /** "idle" while there are no product ids to read (a new item, or one without Keeta products yet). */
    status: LoadStatus;
    /** One per Keeta product of the item (one per size), in the order of the ids. */
    products: KeetaProductTO[];
    error: string | null;
    /** Reads every product again; the rows on screen stay meanwhile. */
    reload: () => void;
}

/**
 * The item's Keeta products (one per size), with their size names and the choice groups each offers, for the item
 * editor's Channels & prices and Modifiers cards. Read whenever the set of ids changes, and again on `reload`.
 */
export function useItemKeetaProducts(productIds: readonly number[] | null): UseItemKeetaProductsResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the read is not repeated when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const idsKey = productIds === null ? "" : productIds.join(",");
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [products, setProducts] = useState<KeetaProductTO[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const mounted = useRef(true);
    // The ids and attempt last read, and the newest read's number: refs rather than a cancelled flag, so the
    // effect that StrictMode runs twice sends one round of requests and the answer to it still lands.
    const readKey = useRef<string | null>(null);
    const sequence = useRef(0);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (idsKey === "") return;
        const key = `${idsKey}:${attempt}`;
        if (readKey.current === key) return;
        readKey.current = key;
        const mine = ++sequence.current;
        const ids = idsKey.split(",").map(Number);
        setStatus("loading");
        setError(null);
        void (async (): Promise<void> => {
            try {
                const read = await Promise.all(ids.map(id => fetchKeetaProduct(id)));
                if (!mounted.current || mine !== sequence.current) return;
                setProducts(read);
                setStatus("ready");
            } catch (failure) {
                if (!mounted.current || mine !== sequence.current) return;
                setError(describeError(failure, requestFailed.current));
                setStatus("error");
            }
        })();
    }, [idsKey, attempt]);

    const reload = useCallback((): void => {
        setAttempt(previous => previous + 1);
    }, []);

    return { status, products, error, reload };
}
