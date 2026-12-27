import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import { Alert, Autocomplete, Box, Button, Chip, CircularProgress, TextField, Tooltip, Typography } from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import { useTranslation } from "react-i18next";
import { MenuHint } from "../../../menu-editor/components/MenuHint";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import type { UseGroupProductLinksResult } from "../../hooks/useGroupProductLinks";
import type { UseKeetaProductListResult } from "../../hooks/useKeetaProductList";
import type { KeetaGroupSummaryTO, KeetaProductSummaryTO } from "../../types";
import { isProductLinkLocked, matchesProductQuery, productSections } from "../../utils/modifierLinks";

interface GroupProductsFieldProps {
    /** For isProductLinkLocked(product, group). */
    group: KeetaGroupSummaryTO;
    /** Calls ensureLoaded() on mount. */
    products: UseKeetaProductListResult;
    links: UseGroupProductLinksResult;
    /** The sheet is saving. */
    disabled: boolean;
}

const BOX_SX = { border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5 } as const;

// Long names (Arabic included) wrap inside the chip instead of pushing the sheet wider at 360 px.
const CHIP_SX = {
    height: "auto",
    maxWidth: "100%",
    "& .MuiChip-label": { whiteSpace: "normal", wordBreak: "break-word", py: 0.5 },
} as const;

function nameOf(product: Pick<KeetaProductSummaryTO, "displayName" | "code">): string {
    return product.displayName ?? product.code;
}

/** The Keeta products that offer a choice group: a searchable picker grouped by category, and the links as chips. */
export function GroupProductsField({ group, products, links, disabled }: GroupProductsFieldProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { ensureLoaded } = products;

    useEffect(() => ensureLoaded(), [ensureLoaded]);

    const productsLoading = products.status === "idle" || products.status === "loading";
    const ready = links.status === "ready" && products.status === "ready";

    return (
        <Box sx={BOX_SX} data-testid="keeta-group-products">
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1.5 }}>
                <Typography component="h3" sx={{ fontWeight: 700, fontSize: "0.95rem", color: ADMIN_TEXT }}>
                    {t("modifiers.groupProducts.title")}{" "}
                    <Box component="span" sx={{ color: ADMIN_TEXT_MUTED }}>
                        ({links.linkedIds.length})
                    </Box>
                </Typography>
                <MenuHint text={t("modifiers.groupProducts.hint")} label={t("modifiers.groupProducts.title")} testId="keeta-group-products-hint" />
            </Box>

            {(links.status === "loading" || productsLoading) && links.status !== "error" && products.status !== "error" && (
                <CircularProgress size={22} data-testid="keeta-group-products-loading" />
            )}
            {links.status === "error" && (
                <Alert
                    severity="error"
                    data-testid="keeta-group-products-usage-error"
                    action={
                        <Button color="inherit" size="small" onClick={links.retry}>
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("modifiers.groupProducts.usageFailed", { error: links.error })}
                </Alert>
            )}
            {products.status === "error" && (
                <Alert
                    severity="error"
                    sx={{ mt: links.status === "error" ? 1 : 0 }}
                    data-testid="keeta-group-products-load-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void products.reload()}>
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("modifiers.products.loadFailed", { error: products.error })}
                </Alert>
            )}
            {ready && <GroupProductsPicker group={group} products={products} links={links} disabled={disabled} />}
        </Box>
    );
}

/** Rendered only once both the products and the links are read, so every lock is decided on known data. */
function GroupProductsPicker({ group, products, links, disabled }: GroupProductsFieldProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { linkedIds, isSavedLink, setLinkedIds, usageRefs } = links;
    const [query, setQuery] = useState("");

    const { options, headingOf, byId } = useMemo(() => {
        const sections = productSections(products.products, products.categories);
        const headings = new Map<number, string>();
        const flat: KeetaProductSummaryTO[] = [];
        for (const section of sections) {
            const heading =
                section.category === null
                    ? t("modifiers.products.uncategorised")
                    : section.category.displayName ?? section.category.code;
            for (const product of section.products) {
                headings.set(product.id, heading);
                flat.push(product);
            }
        }
        return { options: flat, headingOf: headings, byId: new Map(flat.map(product => [product.id, product])) };
    }, [products.products, products.categories, t]);

    // A product the list does not know (withdrawn) is never locked: nothing on screen says it was built from the menu.
    const isLockedId = (id: number): boolean => {
        const product = byId.get(id);
        return product !== undefined && isSavedLink(id) && isProductLinkLocked(product, group);
    };

    const value = linkedIds.flatMap(id => {
        const product = byId.get(id);
        return product === undefined ? [] : [product];
    });

    // Chips follow the list's section order; ids the list does not know go last.
    const chipIds = [
        ...options.filter(product => linkedIds.includes(product.id)).map(product => product.id),
        ...linkedIds.filter(id => !byId.has(id)),
    ];

    const chipName = (id: number): string => {
        const product = byId.get(id);
        if (product !== undefined) return nameOf(product);
        const ref = usageRefs.find(candidate => candidate.id === id);
        return ref === undefined ? String(id) : nameOf(ref);
    };

    const handleChange = (next: KeetaProductSummaryTO[]): void => {
        const nextIds = new Set(next.map(product => product.id));
        // Unknown ids are not in the picker's value, so the picker can never mean to drop them; a locked link
        // stays whatever the picker reports (Backspace in the empty input removes the last value).
        const kept = linkedIds.filter(id => !byId.has(id) || nextIds.has(id) || isLockedId(id));
        const added = next.map(product => product.id).filter(id => !linkedIds.includes(id));
        setLinkedIds([...kept, ...added]);
    };

    return (
        <Box>
            <Autocomplete<KeetaProductSummaryTO, true, true, false>
                multiple
                disableCloseOnSelect
                disableClearable
                options={options}
                value={value}
                disabled={disabled || options.length === 0}
                groupBy={product => headingOf.get(product.id) ?? ""}
                filterOptions={(candidates, state) => candidates.filter(product => matchesProductQuery(product, state.inputValue))}
                getOptionLabel={nameOf}
                isOptionEqualToValue={(option, selected) => option.id === selected.id}
                getOptionDisabled={product => isLockedId(product.id)}
                noOptionsText={t("modifiers.products.noMatch", { query: query.trim() })}
                inputValue={query}
                // The list stays open after a pick, so the search stays too: the owner picks several matches in a row.
                onInputChange={(_, next, reason) => {
                    if (reason === "input" || reason === "clear" || reason === "blur") setQuery(next);
                }}
                onChange={(_, next) => handleChange(next)}
                renderValue={() => null}
                // A picker opened inside a sheet renders its list in a popper that defaults to BEHIND the sheet.
                slotProps={{ popper: { sx: { zIndex: SHEET_Z_INDEX + 10 } } }}
                renderOption={(props, option, state) => {
                    const { key, ...optionProps } = props;
                    return (
                        <li key={key} {...optionProps}>
                            <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, minWidth: 0, width: "100%" }}>
                                <CheckRoundedIcon
                                    fontSize="small"
                                    aria-hidden
                                    sx={{ color: state.selected ? BRAND_RED : "transparent", flexShrink: 0, mt: 0.25 }}
                                />
                                <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 600, color: ADMIN_TEXT, wordBreak: "break-word" }}>
                                        {nameOf(option)}
                                    </Typography>
                                    {option.displayNameAr !== null && (
                                        <Typography
                                            variant="caption"
                                            dir="rtl"
                                            sx={{ display: "block", color: ADMIN_TEXT_MUTED, wordBreak: "break-word" }}
                                        >
                                            {option.displayNameAr}
                                        </Typography>
                                    )}
                                </Box>
                            </Box>
                        </li>
                    );
                }}
                renderInput={params => (
                    <TextField
                        {...params}
                        label={t("modifiers.groupProducts.pick")}
                        placeholder={t("modifiers.products.search")}
                        InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
                        sx={ROUNDED_FIELD_SX}
                        inputProps={{ ...params.inputProps, "data-testid": "keeta-group-products-picker" }}
                    />
                )}
            />

            {chipIds.length === 0 ? (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mt: 1.5 }} data-testid="keeta-group-products-empty">
                    {t("modifiers.groupProducts.empty")}
                </Typography>
            ) : (
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mt: 1.5 }} data-testid="keeta-group-products-chips">
                    {chipIds.map(id => {
                        const name = chipName(id);
                        if (isLockedId(id)) {
                            return (
                                <Tooltip key={id} title={t("modifiers.lockedReason")} arrow>
                                    <Chip
                                        size="small"
                                        variant="outlined"
                                        icon={<LockRoundedIcon data-testid={`keeta-group-products-locked-${id}`} />}
                                        label={name}
                                        tabIndex={0}
                                        sx={CHIP_SX}
                                        data-testid={`keeta-group-products-chip-${id}`}
                                        data-locked="true"
                                    />
                                </Tooltip>
                            );
                        }
                        return (
                            <Chip
                                key={id}
                                size="small"
                                variant="outlined"
                                label={name}
                                disabled={disabled}
                                onDelete={() => setLinkedIds(linkedIds.filter(linked => linked !== id))}
                                deleteIcon={
                                    <CloseRoundedIcon
                                        aria-label={t("modifiers.groupLinks.remove", { name })}
                                        data-testid={`keeta-group-products-remove-${id}`}
                                    />
                                }
                                sx={CHIP_SX}
                                data-testid={`keeta-group-products-chip-${id}`}
                            />
                        );
                    })}
                </Box>
            )}
        </Box>
    );
}

