import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchProducts } from "../../../../shared/api/management";
import { describeError } from "../../_shared/utils/requestText";
import type { ProductTO } from "../../inventory/types";

export interface UseInventoryProductsResult {
    products: ProductTO[];
    loading: boolean;
    error: string | null;
    /** For Retry after a failed read. */
    reload: () => Promise<void>;
}

/**
 * The products an ingredient can be priced from, read once when the sheet that needs them mounts. A slower
 * answer to an earlier read, and any answer after the sheet has gone, is dropped.
 */
export function useInventoryProducts(): UseInventoryProductsResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the effect below runs once per mount rather than once per language change.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [products, setProducts] = useState<ProductTO[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    const sequence = useRef(0);

    const reload = useCallback(async (): Promise<void> => {
        const current = ++sequence.current;
        setLoading(true);
        setError(null);
        try {
            const rows = await fetchProducts();
            if (mounted.current && current === sequence.current) setProducts(rows);
        } catch (failure) {
            if (mounted.current && current === sequence.current) setError(describeError(failure, requestFailed.current));
        } finally {
            if (mounted.current && current === sequence.current) setLoading(false);
        }
    }, []);

    useEffect(() => {
        mounted.current = true;
        void reload();
        return () => {
            mounted.current = false;
        };
    }, [reload]);

    return { products, loading, error, reload };
}
