import * as React from "react";
import { Alert, Box, MenuItem, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX, roundedMenuProps } from "../../../_shared/components/roundedSelect";
import type { KeetaRelatedKind } from "../../types";

const NO_PRODUCT = "";
const MENU_PROPS = roundedMenuProps(SHEET_Z_INDEX + 10);
const KINDS: KeetaRelatedKind[] = ["SPU", "SKU"];

function toKind(value: unknown): KeetaRelatedKind | null {
    return KINDS.find(kind => kind === value) ?? null;
}

export interface ProductChoice {
    id: number;
    label: string;
}

interface RelatedProductFieldProps {
    choices: ProductChoice[];
    /** Why the products could not be read; shown above the select. */
    loadError: string | null;
    productId: number | null;
    kind: KeetaRelatedKind;
    onProductChange: (productId: number | null) => void;
    onKindChange: (kind: KeetaRelatedKind) => void;
    /** The option opens nested groups, which Keeta does not allow together with a related product. */
    locked: boolean;
    disabled?: boolean;
}

/** The product an option is bound to (a combo's pizza or drink) and whether it is bound whole or by size. */
export function RelatedProductField({
    choices,
    loadError,
    productId,
    kind,
    onProductChange,
    onKindChange,
    locked,
    disabled = false,
}: RelatedProductFieldProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    // The product an option already has may be missing from the list (still loading, or withdrawn since):
    // naming it keeps the select from holding a value it cannot show.
    const known = productId === null || choices.some(choice => choice.id === productId);
    const shown = known ? choices : [{ id: productId ?? 0, label: t("modifiers.option.relatedUnknown", { id: productId }) }, ...choices];

    return (
        <Box data-testid="keeta-option-related">
            <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 1 }}>
                {t("modifiers.option.relatedHint")}
            </Typography>
            {locked && (
                <Alert severity="info" sx={{ mb: 1.5 }} data-testid="keeta-option-related-blocked">
                    {t("modifiers.option.relatedBlocked")}
                </Alert>
            )}
            {loadError !== null && (
                <Alert severity="error" sx={{ mb: 1.5 }} data-testid="keeta-option-related-error">
                    {t("modifiers.option.relatedLoadFailed", { error: loadError })}
                </Alert>
            )}
            <TextField
                select
                fullWidth
                label={t("modifiers.option.relatedProduct")}
                value={productId === null ? NO_PRODUCT : String(productId)}
                onChange={event => onProductChange(event.target.value === NO_PRODUCT ? null : Number(event.target.value))}
                disabled={disabled || locked}
                SelectProps={{ displayEmpty: true, MenuProps: MENU_PROPS }}
                InputLabelProps={{ shrink: true }}
                sx={ROUNDED_FIELD_SX}
                data-testid="keeta-option-related-product"
            >
                <MenuItem value={NO_PRODUCT}>{t("modifiers.option.relatedNone")}</MenuItem>
                {shown.map(choice => (
                    <MenuItem key={choice.id} value={String(choice.id)}>
                        {choice.label}
                    </MenuItem>
                ))}
            </TextField>
            {productId !== null && (
                <Box sx={{ mt: 1.5 }}>
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        aria-label={t("modifiers.option.relatedTitle")}
                        value={kind}
                        disabled={disabled}
                        // MUI types the emitted value as `any`; narrowed by toKind, and a click on the selected button
                        // emits null, which keeps the choice where it is.
                        onChange={(_, next: unknown) => {
                            const chosen = toKind(next);
                            if (chosen !== null) onKindChange(chosen);
                        }}
                        sx={{ flexWrap: "wrap", "& .MuiToggleButton-root": { textTransform: "none", px: 2 } }}
                    >
                        <ToggleButton value="SPU" data-testid="keeta-option-related-kind-spu">
                            {t("modifiers.option.kindSpu")}
                        </ToggleButton>
                        <ToggleButton value="SKU" data-testid="keeta-option-related-kind-sku">
                            {t("modifiers.option.kindSku")}
                        </ToggleButton>
                    </ToggleButtonGroup>
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mt: 0.75 }}>
                        {t(kind === "SKU" ? "modifiers.option.kindHintSku" : "modifiers.option.kindHintSpu")}
                    </Typography>
                </Box>
            )}
        </Box>
    );
}
