import * as React from "react";
import { Box, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { ItemSize } from "../../types";
import { shownError } from "../../utils/addonDraft";
import { sizeLabelKey } from "../../utils/menuLabels";
import { OPTION_KEETA_DECIMALS, OUR_PRICE_DECIMALS, sizeKey } from "../../utils/menuRules";
import type { OptionPriceDraft, OptionPriceErrors } from "../../utils/modifierOptionDraft";
import { ROUNDED_SMALL_FIELD_SX } from "../menuFieldSx";

interface OptionPriceFieldsProps {
    /** One entry (size null) is a single price; S, M, L is a price per size with an Offered switch. */
    prices: readonly OptionPriceDraft[];
    /** In the order of `prices`. */
    errors: readonly OptionPriceErrors[];
    /** Save was pressed: from then on a missing figure shows too. */
    attempted: boolean;
    disabled: boolean;
    /** The prices have no size on offer; shown under the grid. */
    sizeNeededText?: string;
    onChange: (size: ItemSize, field: "price" | "keetaPrice", value: string) => void;
    onOffered: (size: ItemSize, offered: boolean) => void;
    /** Prefix of the test ids: `{prefix}-price-S`, `-keeta-S`, `-offered-S` (`single` for one price). */
    testIdPrefix?: string;
}

/** The price grid of an option: one price, or S/M/L with an Offered switch. W5a reuses it for an item's price override. */
export function OptionPriceFields({
    prices,
    errors,
    attempted,
    disabled,
    sizeNeededText,
    onChange,
    onOffered,
    testIdPrefix = "menu-modifier-option",
}: OptionPriceFieldsProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const perSize = prices.length > 1 || prices.some(row => row.size !== null);
    const figureText = (error: OptionPriceErrors["price"], decimals: number): string | undefined => {
        const shown = shownError(error, attempted);
        return shown === null ? undefined : t(`validation.${shown}`, { decimals });
    };

    return (
        <Box>
            <Box
                role="group"
                aria-label={t("modifierGroups.option.prices")}
                sx={{
                    display: "grid",
                    gridTemplateColumns: perSize ? "auto minmax(0, 1fr) minmax(0, 1fr) auto" : "auto minmax(0, 1fr) minmax(0, 1fr)",
                    columnGap: 1.5,
                    rowGap: 1,
                    alignItems: "start",
                    border: `1px solid ${ADMIN_HAIRLINE}`,
                    borderRadius: 3,
                    p: 1.5,
                    minWidth: 0,
                }}
            >
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("modifierGroups.option.sizeHeading")}</Typography>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("modifierGroups.option.priceHeading")}</Typography>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("modifierGroups.option.keetaHeading")}</Typography>
                {perSize && <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("modifierGroups.option.offeredHeading")}</Typography>}
                {prices.map((row, index) => {
                    const key = sizeKey(row.size);
                    const rowErrors = errors[index];
                    const sizeName = row.size === null ? t("modifierGroups.option.priceSingle") : t(sizeLabelKey(row.size));
                    const priceText = rowErrors === undefined ? undefined : figureText(rowErrors.price, OUR_PRICE_DECIMALS);
                    const keetaText = rowErrors === undefined ? undefined : figureText(rowErrors.keetaPrice, OPTION_KEETA_DECIMALS);
                    return (
                        <React.Fragment key={key}>
                            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, lineHeight: "40px", wordBreak: "break-word" }}>{sizeName}</Typography>
                            <TextField
                                size="small"
                                value={row.price}
                                onChange={event => onChange(row.size, "price", event.target.value)}
                                error={priceText !== undefined}
                                helperText={priceText}
                                disabled={disabled}
                                sx={ROUNDED_SMALL_FIELD_SX}
                                inputProps={{
                                    inputMode: "decimal",
                                    "aria-label": t("modifierGroups.option.priceLabel", { size: sizeName }),
                                    "data-testid": `${testIdPrefix}-price-${key}`,
                                }}
                            />
                            <TextField
                                size="small"
                                value={row.keetaPrice}
                                onChange={event => onChange(row.size, "keetaPrice", event.target.value)}
                                error={keetaText !== undefined}
                                helperText={keetaText}
                                disabled={disabled}
                                sx={ROUNDED_SMALL_FIELD_SX}
                                inputProps={{
                                    inputMode: "decimal",
                                    "aria-label": t("modifierGroups.option.keetaLabel", { size: sizeName }),
                                    "data-testid": `${testIdPrefix}-keeta-${key}`,
                                }}
                            />
                            {perSize && (
                                // As tall as a small field, so the switch stays level with its prices when a helper text grows the row.
                                <Box sx={{ height: 40, display: "flex", alignItems: "center" }}>
                                    <AdminSwitch
                                        checked={row.offered}
                                        disabled={disabled}
                                        onChange={next => onOffered(row.size, next)}
                                        ariaLabel={t("modifierGroups.option.offeredLabel", { size: sizeName })}
                                        testId={`${testIdPrefix}-offered-${key}`}
                                    />
                                </Box>
                            )}
                        </React.Fragment>
                    );
                })}
            </Box>
            {sizeNeededText !== undefined && (
                <Typography variant="caption" color="error" sx={{ display: "block", mt: 0.75 }} data-testid={`${testIdPrefix}-size-needed`}>
                    {sizeNeededText}
                </Typography>
            )}
        </Box>
    );
}
