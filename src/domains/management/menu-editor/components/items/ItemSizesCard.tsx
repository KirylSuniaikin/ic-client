import * as React from "react";
import { Box, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { ItemSwitchRow } from "./ItemSwitchRow";
import type { UseItemFormResult } from "../../hooks/useItemForm";
import { shownError } from "../../utils/addonDraft";
import { sizeLabelKey } from "../../utils/menuLabels";
import { OUR_PRICE_DECIMALS, ruleFor } from "../../utils/menuRules";
import type { MoneyError } from "../../utils/menuRules";

/** One row per size, each with our price and the Keeta price. Sizes follow the category and cannot be added or removed here. */
export function ItemSizesCard({ form }: { form: UseItemFormResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { draft, errors, attempted } = form;
    const locked = form.readOnly || form.submitting;
    const keetaDecimals = ruleFor(draft.category).keetaDecimals;

    // D3: "required" waits for the first Save; a malformed figure shows as typed.
    const figureText = (error: MoneyError | null, decimals: number): string | undefined => {
        const shown = shownError(error, attempted);
        return shown === null ? undefined : t(`validation.${shown}`, { decimals });
    };

    return (
        <FoldableCard title={t("item.sizes")} testId="menu-item-sizes">
            <Box
                role="group"
                aria-label={t("item.sizes")}
                sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr) minmax(0, 1fr)", columnGap: 1.5, rowGap: 1, alignItems: "start" }}
            >
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("item.sizeHeading")}</Typography>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("item.priceHeading")}</Typography>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("item.keetaHeading")}</Typography>
                {draft.sizes.map(row => {
                    const sizeErrors = errors.sizes[row.key];
                    const sizeName = t(sizeLabelKey(row.size));
                    const priceText = figureText(sizeErrors?.price ?? null, OUR_PRICE_DECIMALS);
                    const keetaText = figureText(sizeErrors?.keetaPrice ?? null, keetaDecimals);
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
                                sx={ROUNDED_FIELD_SX}
                                inputProps={{
                                    inputMode: "decimal",
                                    "aria-label": t("item.priceLabel", { size: sizeName }),
                                    "data-testid": `menu-item-price-${row.key}`,
                                }}
                            />
                            <TextField
                                size="small"
                                value={row.keetaPrice}
                                onChange={event => form.setSizeField(row.key, "keetaPrice", event.target.value)}
                                error={keetaText !== undefined}
                                helperText={keetaText}
                                disabled={locked}
                                sx={ROUNDED_FIELD_SX}
                                inputProps={{
                                    inputMode: "decimal",
                                    "aria-label": t("item.keetaLabel", { size: sizeName }),
                                    "data-testid": `menu-item-keeta-${row.key}`,
                                }}
                            />
                        </React.Fragment>
                    );
                })}
            </Box>
            <Box sx={{ mt: 1.5 }}>
                <ItemSwitchRow
                    label={t("item.onKeeta")}
                    checked={draft.onKeeta}
                    disabled={locked}
                    onChange={checked => form.setField("onKeeta", checked)}
                    testId="menu-item-on-keeta"
                />
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("item.onKeetaCaption")}</Typography>
            </Box>
        </FoldableCard>
    );
}
