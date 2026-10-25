import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    copyKeetaWebPrices,
    createKeetaCategory,
    createKeetaProduct,
    deleteKeetaCategory,
    deleteKeetaProduct,
    deleteKeetaProductPhoto,
    fetchKeetaCategories,
    fetchKeetaGroups,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaSources,
    reorderKeetaCategories,
    reorderKeetaProducts,
    replaceKeetaProductGroups,
    seedKeetaMenu,
    updateKeetaCategory,
    updateKeetaProduct,
    uploadKeetaProductPhoto,
} from "../../../../shared/api/keeta";
import type {
    CategoryRequest,
    KeetaCategoryTO,
    KeetaGroupSummaryTO,
    KeetaPhotoResultTO,
    KeetaPriceCopyResultTO,
    KeetaProductSummaryTO,
    KeetaProductTO,
    KeetaSeedResultTO,
    KeetaSourcesTO,
    ProductCreateRequest,
    ProductUpdateRequest,
} from "../types";
import { describeError } from "../utils/keetaFormat";

/** What one import of our menu did: the catalog rows the seed added, then the empty prices it filled from the web. */
export interface KeetaMenuImportResult {
    seed: KeetaSeedResultTO;
    prices: KeetaPriceCopyResultTO;
}

export interface UseKeetaCatalogResult {
    categories: KeetaCategoryTO[];
    categoriesLoading: boolean;
    categoriesError: string | null;
    /** The category whose products are listed: the one the owner picked, else the first. */
    selectedCategory: KeetaCategoryTO | null;
    selectCategory: (id: number) => void;
    products: KeetaProductSummaryTO[];
    productsLoading: boolean;
    productsError: string | null;
    /** Every choice group, for the pickers. Reloaded on demand after a group changes. */
    groups: KeetaGroupSummaryTO[];
    groupsError: string | null;
    /** What a new product or option can be made from; null until `loadSources` has answered. */
    sources: KeetaSourcesTO | null;
    sourcesError: string | null;
    reloadCategories: () => Promise<void>;
    reloadProducts: () => Promise<void>;
    reloadGroups: () => Promise<void>;
    loadSources: () => Promise<void>;
    // Every action below rejects with the KeetaApiError of a refusal, for the caller to show.
    createCategory: (request: CategoryRequest) => Promise<KeetaCategoryTO>;
    updateCategory: (id: number, request: CategoryRequest) => Promise<KeetaCategoryTO>;
    /** `ids` is every category, in the wanted order. */
    reorderCategories: (ids: number[]) => Promise<void>;
    deleteCategory: (id: number) => Promise<void>;
    loadProduct: (id: number) => Promise<KeetaProductTO>;
    createProduct: (request: ProductCreateRequest) => Promise<KeetaProductTO>;
    updateProduct: (id: number, request: ProductUpdateRequest) => Promise<KeetaProductTO>;
    /** `ids` is every product of the selected category, in the wanted order. */
    reorderProducts: (ids: number[]) => Promise<void>;
    deleteProduct: (id: number) => Promise<void>;
    replaceProductGroups: (id: number, groupIds: number[]) => Promise<KeetaProductTO>;
    uploadPhoto: (id: number, file: File) => Promise<KeetaPhotoResultTO>;
    removePhoto: (id: number) => Promise<KeetaProductTO>;
    /** Copies our menu into the catalog, then fills its empty prices from the web; the lists are read again either way. */
    importMenu: () => Promise<KeetaMenuImportResult>;
}

function adjustCount(categories: KeetaCategoryTO[], categoryId: number | null, delta: number): KeetaCategoryTO[] {
    if (categoryId === null) return categories;
    return categories.map(category =>
        category.id === categoryId ? { ...category, productCount: Math.max(0, category.productCount + delta) } : category
    );
}

/**
 * The catalog editor's state and every call it makes: the categories, the products of the selected one,
 * the groups the pickers offer and the sources a new product can be linked to. A write patches the lists
 * from the answer (the server returns what it stored), so an edit never needs a second read. Nothing
 * here reaches Keeta except `uploadPhoto`; the menu is sent by the sync panel alone.
 */
export function useKeetaCatalog(): UseKeetaCatalogResult {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const [categories, setCategories] = useState<KeetaCategoryTO[]>([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [categoriesError, setCategoriesError] = useState<string | null>(null);
    const [selectedId, setSelectedId] = useState<number | null>(null);
    const [products, setProducts] = useState<KeetaProductSummaryTO[]>([]);
    const [productsLoading, setProductsLoading] = useState(false);
    const [productsError, setProductsError] = useState<string | null>(null);
    const [groups, setGroups] = useState<KeetaGroupSummaryTO[]>([]);
    const [groupsError, setGroupsError] = useState<string | null>(null);
    const [sources, setSources] = useState<KeetaSourcesTO | null>(null);
    const [sourcesError, setSourcesError] = useState<string | null>(null);
    const mounted = useRef(true);
    const productsRequest = useRef(0);

    const selectedCategory = categories.find(category => category.id === selectedId) ?? categories[0] ?? null;
    const selectedCategoryId = selectedCategory?.id ?? null;
    // Actions are stable callbacks, so they read the current lists through refs instead of closing over them.
    const selectedCategoryIdRef = useRef<number | null>(selectedCategoryId);
    selectedCategoryIdRef.current = selectedCategoryId;
    const productsRef = useRef<KeetaProductSummaryTO[]>(products);
    productsRef.current = products;

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const reloadCategories = useCallback(async (): Promise<void> => {
        setCategoriesLoading(true);
        setCategoriesError(null);
        try {
            const rows = await fetchKeetaCategories();
            if (mounted.current) setCategories(rows);
        } catch (err) {
            if (mounted.current) setCategoriesError(describeError(err, requestFailed));
        } finally {
            if (mounted.current) setCategoriesLoading(false);
        }
    }, [requestFailed]);

    const reloadGroups = useCallback(async (): Promise<void> => {
        setGroupsError(null);
        try {
            const rows = await fetchKeetaGroups();
            if (mounted.current) setGroups(rows);
        } catch (err) {
            if (mounted.current) setGroupsError(describeError(err, requestFailed));
        }
    }, [requestFailed]);

    const loadSources = useCallback(async (): Promise<void> => {
        setSourcesError(null);
        try {
            const loaded = await fetchKeetaSources();
            if (mounted.current) setSources(loaded);
        } catch (err) {
            if (mounted.current) setSourcesError(describeError(err, requestFailed));
        }
    }, [requestFailed]);

    const loadProducts = useCallback(async (categoryId: number): Promise<void> => {
        // A slower read of the category the owner just left must not overwrite the one they are on.
        const request = ++productsRequest.current;
        setProductsLoading(true);
        setProductsError(null);
        try {
            const rows = await fetchKeetaProducts(categoryId);
            if (mounted.current && request === productsRequest.current) setProducts(rows);
        } catch (err) {
            if (mounted.current && request === productsRequest.current) setProductsError(describeError(err, requestFailed));
        } finally {
            if (mounted.current && request === productsRequest.current) setProductsLoading(false);
        }
    }, [requestFailed]);

    const reloadProducts = useCallback((): Promise<void> => {
        const categoryId = selectedCategoryIdRef.current;
        return categoryId === null ? Promise.resolve() : loadProducts(categoryId);
    }, [loadProducts]);

    useEffect(() => {
        void reloadCategories();
        void reloadGroups();
    }, [reloadCategories, reloadGroups]);

    useEffect(() => {
        setProducts([]);
        if (selectedCategoryId === null) {
            productsRequest.current++;
            setProductsLoading(false);
            return;
        }
        void loadProducts(selectedCategoryId);
    }, [selectedCategoryId, loadProducts]);

    const selectCategory = useCallback((id: number): void => {
        setSelectedId(id);
    }, []);

    const createCategory = useCallback(async (request: CategoryRequest): Promise<KeetaCategoryTO> => {
        const created = await createKeetaCategory(request);
        // The server puts a new category last, and the owner's next step is to fill it.
        setCategories(prev => [...prev, created]);
        setSelectedId(created.id);
        return created;
    }, []);

    const updateCategory = useCallback(async (id: number, request: CategoryRequest): Promise<KeetaCategoryTO> => {
        const updated = await updateKeetaCategory(id, request);
        setCategories(prev => prev.map(category => (category.id === id ? updated : category)));
        return updated;
    }, []);

    const reorderCategories = useCallback(async (ids: number[]): Promise<void> => {
        setCategories(await reorderKeetaCategories(ids));
    }, []);

    const deleteCategory = useCallback(async (id: number): Promise<void> => {
        await deleteKeetaCategory(id);
        setCategories(prev => prev.filter(category => category.id !== id));
    }, []);

    const loadProduct = useCallback((id: number): Promise<KeetaProductTO> => fetchKeetaProduct(id), []);

    const createProduct = useCallback(async (request: ProductCreateRequest): Promise<KeetaProductTO> => {
        const created = await createKeetaProduct(request);
        setCategories(prev => adjustCount(prev, created.categoryId, 1));
        // A product is appended to the end of its category; it is listed only when that is the open one.
        setProducts(prev => (created.categoryId === selectedCategoryIdRef.current ? [...prev, created] : prev));
        return created;
    }, []);

    const updateProduct = useCallback(async (id: number, request: ProductUpdateRequest): Promise<KeetaProductTO> => {
        const updated = await updateKeetaProduct(id, request);
        const before = productsRef.current.find(product => product.id === id);
        if (before !== undefined && before.categoryId !== updated.categoryId) {
            setCategories(prev => adjustCount(adjustCount(prev, before.categoryId, -1), updated.categoryId, 1));
        }
        // A product moved to another category leaves the list that is open.
        setProducts(prev =>
            updated.categoryId === selectedCategoryIdRef.current
                ? prev.map(product => (product.id === id ? updated : product))
                : prev.filter(product => product.id !== id)
        );
        return updated;
    }, []);

    const reorderProducts = useCallback(async (ids: number[]): Promise<void> => {
        const categoryId = selectedCategoryIdRef.current;
        if (categoryId === null) return;
        setProducts(await reorderKeetaProducts(categoryId, ids));
    }, []);

    const deleteProduct = useCallback(async (id: number): Promise<void> => {
        await deleteKeetaProduct(id);
        const before = productsRef.current.find(product => product.id === id);
        setCategories(prev => adjustCount(prev, before?.categoryId ?? null, -1));
        setProducts(prev => prev.filter(product => product.id !== id));
    }, []);

    const replaceProductGroups = useCallback(
        (id: number, groupIds: number[]): Promise<KeetaProductTO> => replaceKeetaProductGroups(id, groupIds),
        []
    );

    const uploadPhoto = useCallback(async (id: number, file: File): Promise<KeetaPhotoResultTO> => {
        const result = await uploadKeetaProductPhoto(id, file);
        const pictureUrl = result.pictureUrl;
        if ((result.outcome === "UPLOADED" || result.outcome === "UNCHANGED") && pictureUrl !== null) {
            setProducts(prev => prev.map(product => (product.id === id ? { ...product, pictureUrl } : product)));
        }
        return result;
    }, []);

    const removePhoto = useCallback(async (id: number): Promise<KeetaProductTO> => {
        const product = await deleteKeetaProductPhoto(id);
        setProducts(prev => prev.map(row => (row.id === id ? { ...row, pictureUrl: product.pictureUrl } : row)));
        return product;
    }, []);

    const importMenu = useCallback(async (): Promise<KeetaMenuImportResult> => {
        try {
            // The seed adds only what is missing and the copy fills only empty prices, so running both again
            // after a failure halfway is safe.
            const seed = await seedKeetaMenu();
            const prices = await copyKeetaWebPrices();
            return { seed, prices };
        } finally {
            // Also after a failure halfway: whatever the seed added is real and belongs on screen.
            await Promise.all([reloadCategories(), reloadGroups()]);
        }
    }, [reloadCategories, reloadGroups]);

    return {
        categories,
        categoriesLoading,
        categoriesError,
        selectedCategory,
        selectCategory,
        products,
        productsLoading,
        productsError,
        groups,
        groupsError,
        sources,
        sourcesError,
        reloadCategories,
        reloadProducts,
        reloadGroups,
        loadSources,
        createCategory,
        updateCategory,
        reorderCategories,
        deleteCategory,
        loadProduct,
        createProduct,
        updateProduct,
        reorderProducts,
        deleteProduct,
        replaceProductGroups,
        uploadPhoto,
        removePhoto,
        importMenu,
    };
}
