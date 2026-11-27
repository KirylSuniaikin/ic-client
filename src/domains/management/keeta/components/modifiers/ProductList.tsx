import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { UseKeetaGroupListResult } from "../../hooks/useKeetaGroups";
import type { UseKeetaProductListResult } from "../../hooks/useKeetaProductList";
import type { KeetaProductSummaryTO } from "../../types";
import { productSections } from "../../utils/modifierLinks";
import { ProductLinksSheet } from "./ProductLinksSheet";

/** The sheet's state. The product outlives `open`, so the sheet keeps its title and content while it fades out. */
interface SheetState {
    open: boolean;
    product: KeetaProductSummaryTO | null;
}

/**
 * Every Keeta product under its category; each row opens the choice groups it offers. Reads the products, and the
 * groups the sheet names, when it mounts.
 */
export function ProductList({ products, groups }: { products: UseKeetaProductListResult; groups: UseKeetaGroupListResult }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { ensureLoaded, status } = products;
    const ensureGroupsLoaded = groups.ensureLoaded;
    const [sheet, setSheet] = useState<SheetState>({ open: false, product: null });

    useEffect(() => {
        ensureLoaded();
        ensureGroupsLoaded();
    }, [ensureLoaded, ensureGroupsLoaded]);

    const noRows = products.products.length === 0;
    const sections = productSections(products.products, products.categories);
    const open = (product: KeetaProductSummaryTO): void => setSheet({ open: true, product });

    return (
        <Box data-testid="keeta-products">
            {status === "error" && products.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="keeta-products-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void products.reload()} data-testid="keeta-products-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("modifiers.products.loadFailed", { error: products.error })}
                </Alert>
            )}
            {noRows && (status === "idle" || status === "loading") && <CircularProgress size={22} data-testid="keeta-products-loading" />}

            <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 1.5 }} data-testid="keeta-products-hint">
                {t("modifiers.products.hint")}
            </Typography>

            {noRows && status === "ready" && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="keeta-products-empty">
                    {t("modifiers.products.empty")}
                </Typography>
            )}

            <Box sx={{ display: "grid", gap: 2 }}>
                {sections.map(section => {
                    const key = section.category?.id ?? "none";
                    const heading = section.category === null
                        ? t("modifiers.products.uncategorised")
                        : section.category.displayName ?? section.category.code;
                    return (
                        <Box key={key} data-testid={`keeta-products-category-${key}`}>
                            <Typography component="h3" sx={{ fontWeight: 700, fontSize: "0.95rem", color: ADMIN_TEXT, mb: 1, wordBreak: "break-word" }}>
                                {heading}
                            </Typography>
                            <Box sx={{ display: "grid", gap: 1 }}>
                                {section.products.map(product => (
                                    <ProductRow key={product.id} product={product} onOpen={() => open(product)} />
                                ))}
                            </Box>
                        </Box>
                    );
                })}
            </Box>

            <ProductLinksSheet
                open={sheet.open}
                product={sheet.product}
                products={products}
                groups={groups}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
            />
        </Box>
    );
}

const ROW_BODY_SX = {
    flexGrow: 1,
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-start",
    textAlign: "left",
    p: 1,
    borderRadius: 3,
} as const;

function ProductRow({ product, onOpen }: { product: KeetaProductSummaryTO; onOpen: () => void }): React.JSX.Element {
    const { id } = product;
    return (
        <Box data-testid={`keeta-product-row-${id}`} sx={{ display: "flex", alignItems: "center", border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3 }}>
            <ButtonBase onClick={onOpen} data-testid={`keeta-product-open-${id}`} sx={ROW_BODY_SX}>
                <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }} data-testid={`keeta-product-name-${id}`}>
                        {product.displayName ?? product.code}
                    </Typography>
                    {product.displayNameAr && (
                        <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left", wordBreak: "break-word" }}>
                            {product.displayNameAr}
                        </Typography>
                    )}
                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                        <Chip size="small" variant="outlined" label={product.code} data-testid={`keeta-product-code-${id}`} />
                    </Box>
                </Box>
            </ButtonBase>
        </Box>
    );
}
