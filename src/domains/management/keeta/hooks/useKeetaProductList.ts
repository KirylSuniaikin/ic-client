import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    fetchKeetaCategories,
    fetchKeetaProduct,
    fetchKeetaProducts,
    replaceKeetaProductGroups,
    updateKeetaProduct,
} from "../../../../shared/api/keeta";
import { describeError } from "../../_shared/utils/requestText";
import type { LoadStatus } from "../../menu-editor/types";
import type { KeetaCategoryTO, KeetaProductSummaryTO, KeetaProductTO, ProductUpdateRequest } from "../types";

export interface UseKeetaProductListResult {
    /** Every Keeta product, in the server's order. */
    products: KeetaProductSummaryTO[];
    categories: KeetaCategoryTO[];
    status: LoadStatus;
    error: string | null;
    /** Idle: reads the products and categories once. Any other state: nothing. Safe to call from an effect that runs twice. */
    ensureLoaded: () => void;
    /** Reads the products and categories again; the rows on screen stay meanwhile. */
    reload: () => Promise<void>;
    /** Rejects with the KeetaApiError of a refusal, for the caller to show. */
    loadProduct: (id: number) => Promise<KeetaProductTO>;
    /** `groupIds` is every group the product offers, in the wanted order. Rejects like loadProduct. */
    replaceGroups: (id: number, groupIds: number[]) => Promise<KeetaProductTO>;
    /** A full replace of the product's editable fields. Rejects like loadProduct. */
    updateProduct: (id: number, request: ProductUpdateRequest) => Promise<KeetaProductTO>;
}

/**
 * Every Keeta product with its categories, for the Products card. Nothing is requested until the card asks
 * (`ensureLoaded`), so a folded card costs nothing. Shaped like useKeetaGroupList.
 */
export function useKeetaProductList(): UseKeetaProductListResult {
    const { t } = useTranslation("keetaAdmin");
    // Through a ref, so `reload` stays the same function when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [products, setProducts] = useState<KeetaProductSummaryTO[]>([]);
    const [categories, setCategories] = useState<KeetaCategoryTO[]>([]);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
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

    const reload = useCallback(async (): Promise<void> => {
        requested.current = true;
        // A slower answer to an earlier read must not overwrite the one awaited now.
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setError(null);
        try {
            const [productRows, categoryRows] = await Promise.all([fetchKeetaProducts(), fetchKeetaCategories()]);
            if (!mounted.current || sequence !== loadSequence.current) return;
            setProducts(productRows);
            setCategories(categoryRows);
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current || sequence !== loadSequence.current) return;
            // The rows already read stay: a failed refresh is no reason to empty the screen.
            setError(describeError(failure, requestFailed.current));
            setStatus("error");
        }
    }, []);

    const ensureLoaded = useCallback((): void => {
        if (requested.current) return;
        void reload();
    }, [reload]);

    const loadProduct = useCallback((id: number): Promise<KeetaProductTO> => fetchKeetaProduct(id), []);
    const replaceGroups = useCallback(
        (id: number, groupIds: number[]): Promise<KeetaProductTO> => replaceKeetaProductGroups(id, groupIds),
        []
    );
    const updateProduct = useCallback(
        (id: number, request: ProductUpdateRequest): Promise<KeetaProductTO> => updateKeetaProduct(id, request),
        []
    );

    // Handed to a prop, so a fresh object per render would re-render every consumer on every render.
    return useMemo(
        () => ({ products, categories, status, error, ensureLoaded, reload, loadProduct, replaceGroups, updateProduct }),
        [products, categories, status, error, ensureLoaded, reload, loadProduct, replaceGroups, updateProduct]
    );
}
