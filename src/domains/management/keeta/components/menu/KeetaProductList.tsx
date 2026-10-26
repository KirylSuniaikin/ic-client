import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import { useTranslation } from "react-i18next";
import type { UseKeetaCatalogResult } from "../../hooks/useKeetaCatalog";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import type { KeetaProductSummaryTO } from "../../types";
import { describeError, knownCount } from "../../utils/keetaFormat";
import { KeetaCard } from "../KeetaCard";
import { KeetaDragHandle } from "../KeetaDragHandle";
import { KEETA_HAIRLINE, KEETA_PAGE_BG, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaProductSheet } from "./KeetaProductSheet";

/** The sheet's state. The product outlives `open`, so the sheet keeps its title and content while it fades out. */
interface SheetState {
    open: boolean;
    /** The product to edit; null for a new one. */
    productId: number | null;
}

// Outside the component so the sortable list gets the same function on every render.
const getProductId = (product: KeetaProductSummaryTO): number => product.id;

/** The products of the category picked above, in the order Keeta shows them. */
export function KeetaProductList({ catalog }: { catalog: UseKeetaCatalogResult }): React.JSX.Element | null {
    const { t } = useTranslation("keetaAdmin");
    const { selectedCategory, products } = catalog;
    const [sheet, setSheet] = useState<SheetState>({ open: false, productId: null });
    const [error, setError] = useState<string | null>(null);
    // Before the early returns below: a hook cannot be skipped by one.
    const sortable = useSortableList({
        items: products,
        getId: getProductId,
        onReorder: ids => {
            setError(null);
            return catalog.reorderProducts(ids);
        },
        onError: failure => setError(describeError(failure, t("common.requestFailed"))),
    });

    if (selectedCategory === null) {
        // "Add a category first" is true only once the categories have been read and there are none:
        // while they load, or when they could not be read, the category card says what is going on.
        if (catalog.categoriesLoading) {
            return (
                <KeetaCard title={t("catalog.products.titleNoCategory")} testId="keeta-product-list" sectionKey="products">
                    <CircularProgress size={22} data-testid="keeta-products-categories-loading" />
                </KeetaCard>
            );
        }
        if (catalog.categoriesError !== null) return null;
        return (
            <KeetaCard title={t("catalog.products.titleNoCategory")} testId="keeta-product-list" sectionKey="products">
                <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }} data-testid="keeta-products-no-category">
                    {t("catalog.products.noCategory")}
                </Typography>
            </KeetaCard>
        );
    }

    return (
        <>
            <KeetaCard
                title={t("catalog.products.title", { category: selectedCategory.displayName ?? selectedCategory.code })}
                testId="keeta-product-list"
                sectionKey="products"
                count={knownCount(products.length, catalog.productsLoading, catalog.productsError !== null)}
                actions={
                    <Button
                        variant="contained"
                        disableElevation
                        startIcon={<AddRoundedIcon />}
                        onClick={() => setSheet({ open: true, productId: null })}
                        sx={KEETA_PRIMARY_BUTTON_SX}
                        data-testid="keeta-product-add"
                    >
                        {t("catalog.products.add")}
                    </Button>
                }
            >
                {catalog.productsError && (
                    <Alert
                        severity="error"
                        sx={{ mb: 1.5 }}
                        data-testid="keeta-products-error"
                        action={
                            <Button color="inherit" size="small" onClick={() => void catalog.reloadProducts()} disabled={catalog.productsLoading}>
                                {t("common.retry")}
                            </Button>
                        }
                    >
                        {t("catalog.products.loadFailed", { error: catalog.productsError })}
                    </Alert>
                )}
                {error && (
                    <Alert severity="error" sx={{ mb: 1.5 }} data-testid="keeta-products-action-error">
                        {error}
                    </Alert>
                )}
                {catalog.productsLoading && products.length === 0 && <CircularProgress size={22} />}
                {!catalog.productsLoading && !catalog.productsError && products.length === 0 && (
                    <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }} data-testid="keeta-products-empty">
                        {t("catalog.products.empty")}
                    </Typography>
                )}

                <Box sx={{ display: "grid", gap: 1 }}>
                    {sortable.items.map(product => (
                        <Box
                            key={product.id}
                            ref={sortable.rowRef(product.id)}
                            data-testid={`keeta-product-row-${product.id}`}
                            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3, pr: 0.5 }}
                        >
                            <ButtonBase
                                onClick={() => setSheet({ open: true, productId: product.id })}
                                data-testid={`keeta-product-open-${product.id}`}
                                sx={{ flexGrow: 1, minWidth: 0, display: "flex", gap: 1.5, alignItems: "center", justifyContent: "flex-start", textAlign: "left", p: 1, borderRadius: 3 }}
                            >
                                {product.pictureUrl !== null ? (
                                    <Box
                                        component="img"
                                        src={product.pictureUrl}
                                        alt=""
                                        data-testid={`keeta-product-thumb-${product.id}`}
                                        sx={{ width: 56, height: 56, objectFit: "cover", borderRadius: 2, flexShrink: 0 }}
                                    />
                                ) : (
                                    <Box
                                        data-testid={`keeta-product-no-thumb-${product.id}`}
                                        sx={{ width: 56, height: 56, borderRadius: 2, flexShrink: 0, bgcolor: KEETA_PAGE_BG, display: "grid", placeItems: "center", color: KEETA_TEXT_MUTED }}
                                    >
                                        <ImageRoundedIcon />
                                    </Box>
                                )}
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography sx={{ fontWeight: 700, color: KEETA_TEXT, wordBreak: "break-word" }}>
                                        {product.displayName ?? product.code}
                                    </Typography>
                                    {product.displayNameAr && (
                                        <Typography variant="body2" dir="rtl" sx={{ color: KEETA_TEXT_MUTED, textAlign: "left" }}>
                                            {product.displayNameAr}
                                        </Typography>
                                    )}
                                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                                        {product.keetaPrice === null ? (
                                            <Chip size="small" color="warning" label={t("catalog.products.noPrice")} data-testid={`keeta-product-no-price-${product.id}`} />
                                        ) : (
                                            <Chip size="small" label={t("catalog.products.price", { price: product.keetaPrice.toFixed(3) })} data-testid={`keeta-product-price-${product.id}`} />
                                        )}
                                        {product.specialty && (
                                            <Chip size="small" color="primary" icon={<StarRoundedIcon />} label={t("catalog.products.featured")} data-testid={`keeta-product-featured-${product.id}`} />
                                        )}
                                        {!product.enabled && (
                                            <Chip size="small" variant="outlined" label={t("catalog.products.disabled")} data-testid={`keeta-product-disabled-${product.id}`} />
                                        )}
                                    </Box>
                                </Box>
                            </ButtonBase>
                            <KeetaDragHandle
                                {...sortable.handleProps(product.id)}
                                label={product.displayName ?? product.code}
                                testId={`keeta-product-${product.id}-handle`}
                            />
                        </Box>
                    ))}
                </Box>
            </KeetaCard>

            <KeetaProductSheet
                open={sheet.open}
                productId={sheet.productId}
                catalog={catalog}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
            />
        </>
    );
}
