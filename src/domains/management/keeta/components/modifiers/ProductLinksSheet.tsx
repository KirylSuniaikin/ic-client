import * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { describeError } from "../../../_shared/utils/requestText";
import { useMenuNotice } from "../../../menu-editor/context/MenuNoticeContext";
import type { UseKeetaGroupListResult } from "../../hooks/useKeetaGroups";
import type { UseKeetaProductListResult } from "../../hooks/useKeetaProductList";
import type { KeetaGroupSummaryTO, KeetaProductSummaryTO, KeetaProductTO } from "../../types";
import { isProductLinkLocked } from "../../utils/modifierLinks";
import { GroupLinkPicker } from "./GroupLinkPicker";

interface ProductLinksSheetProps {
    open: boolean;
    /** The product to edit, as the list holds it. */
    product: KeetaProductSummaryTO | null;
    products: UseKeetaProductListResult;
    /** Every choice group, to name and offer; read again after a save, since its product counts changed. */
    groups: UseKeetaGroupListResult;
    onClose: () => void;
}

function nameOf(product: KeetaProductSummaryTO): string {
    return product.displayName ?? product.code;
}

/** The choice groups a Keeta product offers, in order: link, unlink and reorder them. Seeded links are locked (K2). */
export function ProductLinksSheet({ open, product, products, groups, onClose }: ProductLinksSheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={t("modifiers.productLinks.title")}
            subtitle={product === null ? undefined : nameOf(product)}
            maxWidth={560}
            testId="keeta-product-links-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh read. */}
            {product !== null && <ProductLinksBody productId={product.id} products={products} groups={groups} onDone={onClose} />}
        </ResponsiveSheet>
    );
}

interface ProductLinksBodyProps {
    productId: number;
    products: UseKeetaProductListResult;
    groups: UseKeetaGroupListResult;
    onDone: () => void;
}

function ProductLinksBody({ productId, products, groups, onDone }: ProductLinksBodyProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const { loadProduct } = products;
    const [loaded, setLoaded] = useState<KeetaProductTO | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        void (async (): Promise<void> => {
            try {
                const read = await loadProduct(productId);
                if (!cancelled) setLoaded(read);
            } catch (failure) {
                if (!cancelled) setLoadError(describeError(failure, requestFailed));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [productId, loadProduct, requestFailed]);

    // The locks are decided per group, so the links are not offered for editing before the groups are known:
    // an unknown group is never locked, and a seeded link would otherwise show up as removable.
    const groupsKnown = groups.status === "ready" || groups.groups.length > 0;
    if (loadError !== null || (!groupsKnown && groups.status === "error")) {
        return (
            <Alert severity="error" data-testid="keeta-product-links-load-error">
                {loadError !== null
                    ? t("modifiers.productLinks.loadFailed", { error: loadError })
                    : t("modifiers.groups.loadFailed", { error: groups.error ?? requestFailed })}
            </Alert>
        );
    }
    if (loaded === null || !groupsKnown) return <CircularProgress size={22} data-testid="keeta-product-links-loading" />;
    return <ProductLinksForm product={loaded} products={products} groups={groups} onDone={onDone} />;
}

interface ProductLinksFormProps {
    product: KeetaProductTO;
    products: UseKeetaProductListResult;
    groups: UseKeetaGroupListResult;
    onDone: () => void;
}

function sameIds(a: readonly number[], b: readonly number[]): boolean {
    return a.length === b.length && a.every((id, index) => id === b[index]);
}

function ProductLinksForm({ product, products, groups, onDone }: ProductLinksFormProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const notify = useMenuNotice();
    const [initialIds] = useState<number[]>(() => product.groups.map(group => group.groupId));
    const [linkedIds, setLinkedIds] = useState<number[]>(initialIds);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const isLocked = useCallback((group: KeetaGroupSummaryTO): boolean => isProductLinkLocked(product, group), [product]);

    const submit = async (): Promise<void> => {
        if (submitting) return;
        if (sameIds(linkedIds, initialIds)) {
            onDone();
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            await products.replaceGroups(product.id, linkedIds);
        } catch (failure) {
            if (!mounted.current) return;
            setError(describeError(failure, requestFailed));
            setSubmitting(false);
            return;
        }
        if (!mounted.current) return;
        void groups.reload();
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        notify({ kind: "saved", name: nameOf(product), warnings: [] });
        onDone();
    };

    return (
        <Box>
            {error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="keeta-product-links-error">
                    {error}
                </Alert>
            )}

            <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 1.5 }}>
                {t("modifiers.productLinks.hint")}
            </Typography>
            <Box sx={{ mb: 2 }}>
                <GroupLinkPicker
                    groups={groups.groups}
                    linkedIds={linkedIds}
                    onChange={setLinkedIds}
                    isLocked={isLocked}
                    disabled={submitting}
                    testId="keeta-product-groups"
                />
            </Box>

            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, flexWrap: "wrap" }}>
                <Button onClick={onDone} disabled={submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="keeta-product-links-cancel">
                    {t("common.cancel")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={() => void submit()}
                    disabled={submitting}
                    startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="keeta-product-links-save"
                >
                    {t("modifiers.save")}
                </Button>
            </Box>
        </Box>
    );
}
