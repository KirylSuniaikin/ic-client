import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchKeetaStatuses, setKeetaProductStatus } from "../../../../shared/api/keeta";
import { describeError } from "../../_shared/utils/requestText";
import { useMenuNotice } from "../../menu-editor/context/MenuNoticeContext";
import type { LoadStatus } from "../../menu-editor/types";
import type { KeetaOptionStatusTO, KeetaProductStatusTO, KeetaStatusChangeTO } from "../types";
import { describeStatusChange } from "../utils/keetaStatusText";

export interface UseKeetaStatusesResult {
    status: LoadStatus;
    error: string | null;
    /** By productId. */
    products: ReadonlyMap<number, KeetaProductStatusTO>;
    /** By optionId. */
    options: ReadonlyMap<number, KeetaOptionStatusTO>;
    /** Ids whose switch change is out, with the value asked for. */
    pendingProducts: Readonly<Record<number, boolean>>;
    /** Idle: reads the statuses once. Any other state: nothing. Safe to call from an effect that runs twice. */
    ensureLoaded: () => void;
    /** Reads the statuses again; the rows on screen stay meanwhile. */
    reload: () => Promise<void>;
    /** Never rejects: the answer or the failure is reported through the menu notice. */
    setProductEnabled: (productId: number, enabled: boolean) => Promise<void>;
}

/**
 * The Keeta "sell" status of every product and option, and the product switch. Shaped like useKeetaProductList; the
 * switch asks Keeta (up to 30 s per shop) and takes whatever row the answer carries, which is the rollback when Keeta
 * did not take the change.
 */
export function useKeetaStatuses(): UseKeetaStatusesResult {
    const { t } = useTranslation("keetaAdmin");
    const notify = useMenuNotice();
    // Through refs, so the callbacks below stay the same functions when the language or the notice changes.
    const translate = useRef(t);
    translate.current = t;
    const notifyRef = useRef(notify);
    notifyRef.current = notify;

    const [products, setProducts] = useState<ReadonlyMap<number, KeetaProductStatusTO>>(() => new Map());
    const [options, setOptions] = useState<ReadonlyMap<number, KeetaOptionStatusTO>>(() => new Map());
    const [pendingProducts, setPendingProducts] = useState<Readonly<Record<number, boolean>>>({});
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    const loadSequence = useRef(0);
    const readOut = useRef(false);
    const requested = useRef(false);
    // The switch's own bookkeeping, readable without closing over state.
    const productsNow = useRef(products);
    productsNow.current = products;
    const pendingNow = useRef<Record<number, boolean>>({});

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const reload = useCallback(async (): Promise<void> => {
        requested.current = true;
        // A slower answer to an earlier read must not overwrite the one awaited now.
        const sequence = ++loadSequence.current;
        readOut.current = true;
        setStatus("loading");
        setError(null);
        try {
            const rows = await fetchKeetaStatuses();
            if (!mounted.current || sequence !== loadSequence.current) return;
            readOut.current = false;
            setProducts(new Map(rows.products.map(row => [row.productId, row])));
            setOptions(new Map(rows.options.map(row => [row.optionId, row])));
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current || sequence !== loadSequence.current) return;
            readOut.current = false;
            // The rows already read stay: a failed refresh is no reason to empty the screen.
            const t = translate.current;
            setError(describeError(failure, t("common.requestFailed")));
            setStatus("error");
        }
    }, []);

    const ensureLoaded = useCallback((): void => {
        if (requested.current) return;
        void reload();
    }, [reload]);

    const clearPending = useCallback((productId: number): void => {
        delete pendingNow.current[productId];
        if (!mounted.current) return;
        setPendingProducts(prev => {
            const rest = { ...prev };
            delete rest[productId];
            return rest;
        });
    }, []);

    const takeAnswer = useCallback(
        (productId: number, change: KeetaStatusChangeTO): void => {
            // A read that was out when the answer came may hold the old value.
            const readWasOut = readOut.current;
            loadSequence.current += 1;
            readOut.current = false;
            if (mounted.current) {
                setProducts(prev => {
                    const current = prev.get(productId);
                    const next = change.product ?? (current === undefined ? undefined : { ...current, enabled: change.enabled });
                    return next === undefined ? prev : new Map(prev).set(productId, next);
                });
            }
            clearPending(productId);
            const words = describeStatusChange(change, (key, values) => translate.current(key, values));
            notifyRef.current(
                words === null
                    ? { kind: "message", text: change.message, severity: "warning" }
                    : { kind: "message", text: words.text, severity: words.severity }
            );
            if (readWasOut) void reload();
        },
        [clearPending, reload]
    );

    const setProductEnabled = useCallback(
        async (productId: number, enabled: boolean): Promise<void> => {
            if (!productsNow.current.has(productId) || pendingNow.current[productId] !== undefined) return;
            pendingNow.current[productId] = enabled;
            setPendingProducts(prev => ({ ...prev, [productId]: enabled }));
            try {
                takeAnswer(productId, await setKeetaProductStatus(productId, enabled));
            } catch (failure) {
                clearPending(productId);
                const t = translate.current;
                const reason = describeError(failure, t("common.requestFailed"));
                notifyRef.current({
                    kind: "message",
                    severity: "error",
                    text: t("modifiers.status.toast.requestFailed", { error: reason }),
                });
            }
        },
        [takeAnswer, clearPending]
    );

    // Handed to a context, so a fresh object per render would re-render every consumer on every render.
    return useMemo(
        () => ({ status, error, products, options, pendingProducts, ensureLoaded, reload, setProductEnabled }),
        [status, error, products, options, pendingProducts, ensureLoaded, reload, setProductEnabled]
    );
}
