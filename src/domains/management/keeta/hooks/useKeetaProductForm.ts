import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { KeetaProductTO } from "../types";
import { describeError } from "../utils/keetaFormat";
import { sameIds } from "../../_shared/utils/listOrder";
import { draftFromProduct, emptyDraft, isValidPrice, toUpdateRequest } from "../utils/productDraft";
import type { ProductDraft } from "../utils/productDraft";
import type { UseKeetaCatalogResult } from "./useKeetaCatalog";

type ProductActions = Pick<
    UseKeetaCatalogResult,
    "loadProduct" | "createProduct" | "updateProduct" | "deleteProduct" | "replaceProductGroups"
>;

export interface UseKeetaProductLoadResult {
    product: KeetaProductTO | null;
    error: string | null;
}

/** Reads the product a sheet was opened on. With no id (a new product) there is nothing to read. */
export function useKeetaProductLoad(productId: number | null, loadProduct: ProductActions["loadProduct"]): UseKeetaProductLoadResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [product, setProduct] = useState<KeetaProductTO | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (productId === null) return;
        let cancelled = false;
        setProduct(null);
        setError(null);
        void (async (): Promise<void> => {
            try {
                const loaded = await loadProduct(productId);
                if (!cancelled) setProduct(loaded);
            } catch (failure) {
                if (!cancelled) setError(describeError(failure, requestFailed));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [productId, loadProduct, requestFailed]);

    return { product, error };
}

export interface UseKeetaProductFormResult {
    draft: ProductDraft;
    setField: <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => void;
    /** The price typed is not an amount with up to three decimals. */
    priceInvalid: boolean;
    canSubmit: boolean;
    submitting: boolean;
    error: string | null;
    submit: () => Promise<void>;
    confirmingDelete: boolean;
    askDelete: () => void;
    cancelDelete: () => void;
    confirmDelete: () => Promise<void>;
    deleteError: string | null;
}

interface ProductFormOptions {
    /** The loaded product to edit; null for a new one. */
    product: KeetaProductTO | null;
    /** The category a new product starts in. */
    defaultCategoryId: number | null;
    catalog: ProductActions;
    /** Called once the product is saved, or deleted, and the sheet can close. */
    onDone: () => void;
}

/**
 * The product sheet's state and its two operations. A save is one full-replace write, then the group
 * links when their order or membership changed. The links are a second request, so a failure of that
 * one is reported as such: the product itself was saved, and a repeat save only retries the links.
 */
export function useKeetaProductForm({ product, defaultCategoryId, catalog, onDone }: ProductFormOptions): UseKeetaProductFormResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [draft, setDraft] = useState<ProductDraft>(() => (product === null ? emptyDraft(defaultCategoryId) : draftFromProduct(product)));
    // The product the saves target: the one being edited, or the one a first save created.
    const [saved, setSaved] = useState<KeetaProductTO | null>(product);
    const [linkedIds, setLinkedIds] = useState<number[]>(() => product?.groups.map(group => group.groupId) ?? []);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const setField = useCallback(<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]): void => {
        setDraft(prev => ({ ...prev, [key]: value }));
    }, []);

    const priceInvalid = !isValidPrice(draft.price);
    // A Keeta-only product has nothing to inherit its name from, so it needs one.
    const needsName = saved === null && draft.menuItemId === null;
    const canSubmit = draft.categoryId !== null && !priceInvalid && !(needsName && draft.name.trim() === "") && !submitting;

    const submit = async (): Promise<void> => {
        if (!canSubmit || draft.categoryId === null) return;
        setSubmitting(true);
        setError(null);
        const request = toUpdateRequest(draft, draft.categoryId);
        let target: KeetaProductTO;
        try {
            target = saved === null
                ? await catalog.createProduct({ ...request, menuItemId: draft.menuItemId })
                : await catalog.updateProduct(saved.id, request);
        } catch (failure) {
            setError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        setSaved(target);
        if (!sameIds(linkedIds, draft.groupIds)) {
            try {
                await catalog.replaceProductGroups(target.id, draft.groupIds);
                setLinkedIds(draft.groupIds);
            } catch (failure) {
                setError(t("catalog.product.groupLinksFailed", { error: describeError(failure, requestFailed) }));
                setSubmitting(false);
                return;
            }
        }
        setSubmitting(false);
        onDone();
    };

    const confirmDelete = async (): Promise<void> => {
        if (saved === null) return;
        setSubmitting(true);
        setDeleteError(null);
        try {
            await catalog.deleteProduct(saved.id);
            onDone();
        } catch (failure) {
            setDeleteError(describeError(failure, requestFailed));
            setSubmitting(false);
        }
    };

    return {
        draft,
        setField,
        priceInvalid,
        canSubmit,
        submitting,
        error,
        submit,
        confirmingDelete,
        askDelete: () => setConfirmingDelete(true),
        cancelDelete: () => {
            setConfirmingDelete(false);
            setDeleteError(null);
        },
        confirmDelete,
        deleteError,
    };
}
