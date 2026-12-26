import * as React from "react";
import { Alert, Box, Button, CircularProgress, Divider, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { ADMIN_HAIRLINE, ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { KeetaProductTO } from "../../../keeta/types";
import type { UseItemFormResult } from "../../hooks/useItemForm";
import type { UseItemKeetaProductsResult } from "../../hooks/useItemKeetaProducts";
import type { UseKeetaSellingTimeResult } from "../../hooks/useKeetaSellingTime";
import type { MenuItemGroupTO } from "../../types";
import { shownError } from "../../utils/addonDraft";
import { sizeLabelKey } from "../../utils/menuLabels";
import { OUR_PRICE_DECIMALS } from "../../utils/menuRules";
import type { MoneyError } from "../../utils/menuRules";
import { ItemKeetaTimeCard } from "./ItemKeetaTimeCard";
import { ItemSwitchRow } from "./ItemSwitchRow";
import { NoKeetaProduct } from "./NoKeetaProduct";
import { MenuHint } from "../MenuHint";
import { ROUNDED_SMALL_FIELD_SX } from "../menuFieldSx";

/**
 * A delivery channel's price column. Keeta is the only one; a second channel (Talabat) adds an entry here, a
 * price field on the size draft, and its own block below the grid.
 */
interface PriceChannel {
    key: "keeta";
    headingKey: string;
    labelKey: string;
    field: "keetaPrice";
}

const PRICE_CHANNELS: ReadonlyArray<PriceChannel> = [
    { key: "keeta", headingKey: "item.keetaHeading", labelKey: "item.keetaLabel", field: "keetaPrice" },
];

interface ItemChannelsCardProps {
    form: UseItemFormResult;
    selling: UseKeetaSellingTimeResult;
    keetaProducts: UseItemKeetaProductsResult;
    /** Opens the Keeta product's sheet (its size name and the groups it offers). */
    onEditKeetaProduct: (product: KeetaProductTO) => void;
}

/**
 * Channels & prices: one row per size with our price (website, app, POS, kiosk) and a price column per delivery
 * channel, then one block per channel with what only that channel has: sold there or not, its selling time and its
 * size names. Sizes follow the category and cannot be added or removed here.
 */
export function ItemChannelsCard({ form, selling, keetaProducts, onEditKeetaProduct }: ItemChannelsCardProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { draft, errors, attempted, group } = form;
    const locked = form.readOnly || form.submitting;
    const keetaDecimals = form.rule.keetaDecimals;

    // D3: "required" waits for the first Save; a malformed figure shows as typed.
    const figureText = (error: MoneyError | null, decimals: number): string | undefined => {
        const shown = shownError(error, attempted);
        return shown === null ? undefined : t(`validation.${shown}`, { decimals });
    };

    return (
        <FoldableCard title={t("item.channels.title")} testId="menu-item-channels">
            <Box
                role="group"
                aria-label={t("item.channels.title")}
                sx={{
                    display: "grid",
                    gridTemplateColumns: `auto repeat(${1 + PRICE_CHANNELS.length}, minmax(0, 1fr))`,
                    columnGap: 1.5,
                    rowGap: 1,
                    alignItems: "start",
                }}
            >
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("item.sizeHeading")}</Typography>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("item.priceHeading")}</Typography>
                {PRICE_CHANNELS.map(channel => (
                    <Typography key={channel.key} variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t(channel.headingKey)}</Typography>
                ))}
                {draft.sizes.map(row => {
                    const sizeErrors = errors.sizes[row.key];
                    const sizeName = t(sizeLabelKey(row.size));
                    const priceText = figureText(sizeErrors?.price ?? null, OUR_PRICE_DECIMALS);
                    return (
                        <React.Fragment key={row.key}>
                            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, lineHeight: "40px" }}>{sizeName}</Typography>
                            <TextField
                                size="small"
                                value={row.price}
                                onChange={event => form.setSizeField(row.key, "price", event.target.value)}
                                error={priceText !== undefined}
                                helperText={priceText}
                                disabled={locked}
                                sx={ROUNDED_SMALL_FIELD_SX}
                                inputProps={{
                                    inputMode: "decimal",
                                    "aria-label": t("item.priceLabel", { size: sizeName }),
                                    "data-testid": `menu-item-price-${row.key}`,
                                }}
                            />
                            {PRICE_CHANNELS.map(channel => {
                                const channelText = figureText(sizeErrors?.[channel.field] ?? null, keetaDecimals);
                                return (
                                    <TextField
                                        key={channel.key}
                                        size="small"
                                        value={row[channel.field]}
                                        onChange={event => form.setSizeField(row.key, channel.field, event.target.value)}
                                        error={channelText !== undefined}
                                        helperText={channelText}
                                        disabled={locked}
                                        sx={ROUNDED_SMALL_FIELD_SX}
                                        inputProps={{
                                            inputMode: "decimal",
                                            "aria-label": t(channel.labelKey, { size: sizeName }),
                                            "data-testid": `menu-item-${channel.key}-${row.key}`,
                                        }}
                                    />
                                );
                            })}
                        </React.Fragment>
                    );
                })}
            </Box>

            <Box
                data-testid="menu-item-channel-keeta"
                sx={{ mt: 2, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5, display: "grid", gap: 1.5 }}
            >
                <Typography component="h3" sx={{ fontWeight: 700, color: ADMIN_TEXT }}>
                    {t("channels.keeta")}
                </Typography>
                {/* Beside the row, not in it: the whole row is the switch's label, so a tap on the icon would flip it. */}
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <ItemSwitchRow
                            label={t("item.onKeeta")}
                            checked={draft.onKeeta}
                            disabled={locked}
                            onChange={checked => form.setField("onKeeta", checked)}
                            testId="menu-item-on-keeta"
                        />
                    </Box>
                    <MenuHint text={t("item.onKeetaCaption")} label={t("item.onKeeta")} testId="menu-item-on-keeta-hint" />
                </Box>
                <Divider />
                <ItemKeetaTimeCard group={group} disabled={locked} selling={selling} />
                <Divider />
                <KeetaSizeNames group={group} keetaProducts={keetaProducts} disabled={locked} onEdit={onEditKeetaProduct} />
            </Box>
        </FoldableCard>
    );
}

/** The size a Keeta product stands for, in the editor's words: matched through the menu item id of each size. */
export function keetaProductSizeName(
    product: KeetaProductTO,
    group: MenuItemGroupTO | null,
    t: (key: string) => string
): string {
    const size = group?.sizes.find(row => row.menuItemId === product.menuItemId);
    if (size !== undefined) return t(sizeLabelKey(size.size));
    return product.source?.size ?? product.displayName ?? product.code;
}

interface KeetaSizeNamesProps {
    group: MenuItemGroupTO | null;
    keetaProducts: UseItemKeetaProductsResult;
    disabled: boolean;
    onEdit: (product: KeetaProductTO) => void;
}

function KeetaSizeNames({ group, keetaProducts, disabled, onEdit }: KeetaSizeNamesProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { status, products } = keetaProducts;

    return (
        <Box data-testid="menu-item-keeta-size-names">
            <Typography component="h3" sx={{ fontWeight: 700, fontSize: "0.9rem", color: ADMIN_TEXT, mb: 1 }}>
                {t("item.channels.sizeName", { channel: t("channels.keeta") })}
            </Typography>
            {status === "idle" && (
                <NoKeetaProduct hint={t("item.channels.noProduct")} testId="menu-item-keeta-size-names-no-product" />
            )}
            {status === "loading" && products.length === 0 && <CircularProgress size={22} data-testid="menu-item-keeta-size-names-loading" />}
            {status === "error" && (
                <Alert
                    severity="error"
                    data-testid="menu-item-keeta-products-error"
                    action={
                        <Button color="inherit" size="small" onClick={keetaProducts.reload}>
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("item.channels.productsLoadFailed", { error: keetaProducts.error ?? t("common.requestFailed") })}
                </Alert>
            )}
            <Box sx={{ display: "grid", gap: 0.75 }}>
                {products.map(product => {
                    const size = keetaProductSizeName(product, group, t);
                    const shown =
                        product.displaySpec === null
                            ? t("item.channels.sizeNameNone")
                            : product.displaySpecAr === null
                              ? product.displaySpec
                              : `${product.displaySpec} / ${product.displaySpecAr}`;
                    return (
                        <Box
                            key={product.id}
                            data-testid={`menu-item-keeta-size-name-${product.id}`}
                            sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0 }}
                        >
                            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, width: 72, flexShrink: 0 }}>{size}</Typography>
                            <Typography variant="body2" sx={{ color: ADMIN_TEXT, flexGrow: 1, minWidth: 0, wordBreak: "break-word" }}>
                                <bdi>{shown}</bdi>
                            </Typography>
                            <Button
                                size="small"
                                variant="outlined"
                                onClick={() => onEdit(product)}
                                disabled={disabled}
                                aria-label={t("item.channels.editSizeName", { size })}
                                sx={ADMIN_PILL_BUTTON_SX}
                                data-testid={`menu-item-keeta-size-name-edit-${product.id}`}
                            >
                                {t("common.edit")}
                            </Button>
                        </Box>
                    );
                })}
            </Box>
        </Box>
    );
}
