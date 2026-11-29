import * as React from "react";
import { useEffect, useRef, useState } from "react";
import {
    Alert,
    Box,
    Button,
    ButtonBase,
    Chip,
    CircularProgress,
    IconButton,
    InputAdornment,
    TextField,
    Typography,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { useTranslation } from "react-i18next";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { readSectionExpanded, writeSectionExpanded } from "../../../_shared/utils/sectionMemory";
import type { UseKeetaGroupListResult } from "../../hooks/useKeetaGroups";
import type { UseKeetaProductListResult } from "../../hooks/useKeetaProductList";
import type { KeetaProductSummaryTO } from "../../types";
import { matchesProductQuery, productSections } from "../../utils/modifierLinks";
import type { ProductSection } from "../../utils/modifierLinks";
import { ProductCategorySection } from "./ProductCategorySection";
import { ProductLinksSheet } from "./ProductLinksSheet";

/** `${categoryId}`, or "none" for the products without a known category. */
function sectionKeyOf(section: ProductSection): string {
    return section.category === null ? "none" : `${section.category.id}`;
}

function categoryMemoryKey(sectionKey: string): string {
    return `keetaAdmin.modifiers.products.cat.${sectionKey}`;
}

/** Whitespace alone is no search. */
function isSearch(query: string): boolean {
    return query.trim().length > 0;
}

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
    const [query, setQuery] = useState<string>("");
    const [saved, setSaved] = useState<Record<string, boolean>>({});
    const [searchOverride, setSearchOverride] = useState<Record<string, boolean>>({});
    const readCache = useRef<Record<string, boolean>>({});

    useEffect(() => {
        ensureLoaded();
        ensureGroupsLoaded();
    }, [ensureLoaded, ensureGroupsLoaded]);

    const noRows = products.products.length === 0;
    const searching = isSearch(query);
    const sections = productSections(products.products, products.categories);
    const visibleSections = searching
        ? sections
            .map(section => ({ ...section, products: section.products.filter(product => matchesProductQuery(product, query)) }))
            .filter(section => section.products.length > 0)
        : sections;
    const open = (product: KeetaProductSummaryTO): void => setSheet({ open: true, product });

    // Read once per key: only this list's own toggle writes these keys.
    const savedExpanded = (key: string): boolean => {
        const known = saved[key];
        if (known !== undefined) return known;
        const cached = readCache.current[key];
        if (cached !== undefined) return cached;
        const read = readSectionExpanded(categoryMemoryKey(key), false);
        readCache.current[key] = read;
        return read;
    };
    const isExpanded = (key: string): boolean => (searching ? searchOverride[key] ?? true : savedExpanded(key));
    const toggle = (key: string): void => {
        const next = !isExpanded(key);
        if (searching) {
            // A search only opens what matches for the moment; the owner's saved folds are left as they were (O10).
            setSearchOverride(prev => ({ ...prev, [key]: next }));
            return;
        }
        setSaved(prev => ({ ...prev, [key]: next }));
        writeSectionExpanded(categoryMemoryKey(key), next);
    };
    const changeQuery = (next: string): void => {
        if (isSearch(next) !== searching) setSearchOverride({});
        setQuery(next);
    };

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

            {!noRows && (
                <TextField
                    size="small"
                    fullWidth
                    value={query}
                    onChange={event => changeQuery(event.target.value)}
                    placeholder={t("modifiers.products.search")}
                    sx={{ ...ROUNDED_FIELD_SX, mb: 1.5 }}
                    inputProps={{ "aria-label": t("modifiers.products.search"), "data-testid": "keeta-products-search" }}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <SearchRoundedIcon fontSize="small" sx={{ color: ADMIN_TEXT_MUTED }} />
                            </InputAdornment>
                        ),
                        endAdornment: query.length > 0 ? (
                            <InputAdornment position="end">
                                <IconButton
                                    size="small"
                                    edge="end"
                                    onClick={() => changeQuery("")}
                                    aria-label={t("modifiers.products.searchClear")}
                                    data-testid="keeta-products-search-clear"
                                >
                                    <CloseRoundedIcon fontSize="small" />
                                </IconButton>
                            </InputAdornment>
                        ) : undefined,
                    }}
                />
            )}

            {searching && visibleSections.length === 0 && !noRows && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, wordBreak: "break-word" }} data-testid="keeta-products-no-match">
                    {t("modifiers.products.noMatch", { query: query.trim() })}
                </Typography>
            )}

            <Box sx={{ display: "grid", gap: 2 }}>
                {visibleSections.map(section => {
                    const key = sectionKeyOf(section);
                    const heading = section.category === null
                        ? t("modifiers.products.uncategorised")
                        : section.category.displayName ?? section.category.code;
                    return (
                        <ProductCategorySection
                            key={key}
                            sectionKey={key}
                            heading={heading}
                            count={section.products.length}
                            expanded={isExpanded(key)}
                            onToggle={() => toggle(key)}
                        >
                            {section.products.map(product => (
                                <ProductRow key={product.id} product={product} onOpen={() => open(product)} />
                            ))}
                        </ProductCategorySection>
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
