import * as React from "react";
import { useEffect } from "react";
import { Alert, Box, Button, CircularProgress, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { MenuHint } from "../../../menu-editor/components/MenuHint";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import {
    ADMIN_HAIRLINE,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { shownError } from "../../../menu-editor/utils/addonDraft";
import { NAME_MAX_LENGTH, OPTION_KEETA_DECIMALS } from "../../../menu-editor/utils/menuRules";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import type { UseKeetaGroupListResult, UseKeetaGroupsResult } from "../../hooks/useKeetaGroups";
import { useKeetaOptionForm } from "../../hooks/useKeetaOptionForm";
import type { UseKeetaProductListResult } from "../../hooks/useKeetaProductList";
import type { KeetaGroupSummaryTO, KeetaOptionTO } from "../../types";
import { productChoiceLabel } from "../../utils/optionDraft";
import { NestedGroupsField } from "./NestedGroupsField";
import { RelatedProductField } from "./RelatedProductField";

interface OptionSheetProps {
    open: boolean;
    /** The group the option is in. */
    group: KeetaGroupSummaryTO;
    /** The option to edit; null for a new one. */
    option: KeetaOptionTO | null;
    /** Every choice group, for the nested groups the option opens. */
    groups: UseKeetaGroupListResult;
    /** Every Keeta product, for the related product; read when the sheet opens. */
    products: UseKeetaProductListResult;
    actions: UseKeetaGroupsResult;
    /** Something was written, so the group on screen is out of date. */
    onChanged: () => void;
    onClose: () => void;
}

/**
 * Adds a free option to a group, or edits or deletes one: its names, its Keeta price, and either the product it is
 * bound to or the groups it opens.
 */
export function OptionSheet({ open, group, option, groups, products, actions, onChanged, onClose }: OptionSheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={option === null ? t("modifiers.option.addTitle") : t("modifiers.option.editTitle")}
            subtitle={group.displayName ?? group.code}
            maxWidth={600}
            testId="keeta-option-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from the option given. */}
            <OptionForm
                group={group}
                option={option}
                groups={groups}
                products={products}
                actions={actions}
                onChanged={onChanged}
                onDone={onClose}
            />
        </ResponsiveSheet>
    );
}

interface OptionFormProps {
    group: KeetaGroupSummaryTO;
    option: KeetaOptionTO | null;
    groups: UseKeetaGroupListResult;
    products: UseKeetaProductListResult;
    actions: UseKeetaGroupsResult;
    onChanged: () => void;
    onDone: () => void;
}

const BOX_SX = { border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5 } as const;

const SECTION_TITLE_ROW_SX = { color: ADMIN_TEXT_MUTED, display: "flex", alignItems: "center", gap: 0.75, mb: 1 } as const;

function OptionForm({ group, option, groups, products, actions, onChanged, onDone }: OptionFormProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const form = useKeetaOptionForm({ group, option, actions, onChanged, onDone });
    const { draft, setField, errors, attempted } = form;
    const { ensureLoaded: ensureProducts } = products;
    // The form mounts only while the sheet is open, so the products are read on the first opening and not before.
    useEffect(() => {
        ensureProducts();
    }, [ensureProducts]);
    const productChoices = products.products.map(product => ({ id: product.id, label: productChoiceLabel(product, products.categories) }));
    const productsError = products.status === "error" ? products.error : null;
    const madeFrom = option !== null && (option.sourceKind !== null || option.flag !== null) ? option.sourceKind ?? "FLAG" : null;

    // "Required" waits for the first Save; a name that is too long or a malformed price shows as typed.
    const shownName = shownError(errors.name, attempted);
    const nameText = shownName !== null
        ? t(`modifiers.validation.${shownName}`, { max: NAME_MAX_LENGTH })
        : undefined;
    const nameArText = errors.nameAr !== null ? t(`modifiers.validation.${errors.nameAr}`, { max: NAME_MAX_LENGTH }) : undefined;
    const shownPrice = shownError(errors.price, attempted);
    const priceText = shownPrice !== null ? t(`modifiers.validation.${shownPrice}`, { decimals: OPTION_KEETA_DECIMALS }) : undefined;
    const shownNamePlaceholder = option !== null && option.name === null ? option.displayName : null;
    const shownNameArPlaceholder = option !== null && option.nameAr === null ? option.displayNameAr : null;

    return (
        <Box data-testid="keeta-option-form">
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="keeta-option-error">
                    {form.error}
                </Alert>
            )}

            {madeFrom !== null && (
                <Box data-testid="keeta-option-made-from" sx={{ ...BOX_SX, mb: 2 }}>
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT }}>
                        {t("modifiers.option.madeFromFixed", { kind: t(`modifiers.options.sourceKinds.${madeFrom}`) })}
                    </Typography>
                </Box>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("modifiers.option.name")}
                    value={draft.name}
                    onChange={event => setField("name", event.target.value)}
                    placeholder={shownNamePlaceholder ?? undefined}
                    error={shownName !== null}
                    helperText={nameText}
                    disabled={form.submitting}
                    InputProps={
                        form.nameRequired
                            ? undefined
                            : { endAdornment: <MenuHint text={t("modifiers.option.nameInherited")} label={t("modifiers.option.name")} testId="keeta-option-name-hint" /> }
                    }
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "keeta-option-name" }}
                />
                <TextField
                    label={t("modifiers.option.nameAr")}
                    value={draft.nameAr}
                    onChange={event => setField("nameAr", event.target.value)}
                    placeholder={shownNameArPlaceholder ?? undefined}
                    error={nameArText !== undefined}
                    helperText={nameArText}
                    disabled={form.submitting}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "keeta-option-name-ar" }}
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                {form.priceLocked && option !== null ? (
                    <>
                        <Box data-testid="keeta-option-price-locked" sx={{ ...BOX_SX, display: "grid", gap: 0.5 }}>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>
                                    {t("modifiers.option.price")}
                                </Typography>
                                <MenuHint text={t("modifiers.option.priceLocked")} label={t("modifiers.option.price")} testId="keeta-option-price-locked-hint" />
                            </Box>
                            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>
                                {option.keetaPrice === null ? t("modifiers.options.noPrice") : formatBd(option.keetaPrice)}
                            </Typography>
                        </Box>
                    </>
                ) : (
                    <TextField
                        label={t("modifiers.option.price")}
                        fullWidth
                        value={draft.price}
                        onChange={event => setField("price", event.target.value)}
                        error={shownPrice !== null}
                        helperText={priceText}
                        disabled={form.submitting}
                        InputProps={{ endAdornment: <MenuHint text={t("modifiers.option.priceHint")} label={t("modifiers.option.price")} testId="keeta-option-price-hint" /> }}
                        InputLabelProps={{ shrink: true }}
                        sx={ROUNDED_FIELD_SX}
                        inputProps={{ inputMode: "decimal", "data-testid": "keeta-option-price" }}
                    />
                )}
            </Box>

            <Box sx={{ mb: 2 }}>
                <Box sx={SECTION_TITLE_ROW_SX}>
                    <Typography variant="caption">{t("modifiers.option.relatedTitle")}</Typography>
                    <MenuHint text={t("modifiers.option.relatedHint")} label={t("modifiers.option.relatedTitle")} testId="keeta-option-related-hint" />
                </Box>
                <RelatedProductField
                    choices={productChoices}
                    loadError={productsError}
                    productId={draft.relatedProductId}
                    kind={draft.relatedKind}
                    onProductChange={productId => setField("relatedProductId", productId)}
                    onKindChange={kind => setField("relatedKind", kind)}
                    locked={form.relatedBlocked}
                    disabled={form.submitting}
                />
            </Box>

            {/* An option that already has both (legacy data) keeps the block: it is the only way to remove the groups. */}
            {draft.relatedProductId !== null && draft.nestedGroupIds.length === 0 ? (
                <Box sx={{ ...SECTION_TITLE_ROW_SX, mb: 2.5 }}>
                    <Typography variant="caption">{t("modifiers.option.nestedTitle")}</Typography>
                    <MenuHint text={t("modifiers.option.nestedHiddenByProduct")} label={t("modifiers.option.nestedTitle")} testId="keeta-option-groups-hidden" />
                </Box>
            ) : (
                <Box sx={{ mb: 2.5 }}>
                    <Box sx={SECTION_TITLE_ROW_SX}>
                        <Typography variant="caption">{t("modifiers.option.nestedTitle")}</Typography>
                        <MenuHint text={t("modifiers.option.nestedHint")} label={t("modifiers.option.nestedTitle")} testId="keeta-option-groups-hint" />
                    </Box>
                    <NestedGroupsField
                        groups={groups.groups}
                        optionGroup={group}
                        linkedIds={draft.nestedGroupIds}
                        onChange={ids => setField("nestedGroupIds", ids)}
                        blocked={form.nestedBlocked}
                        disabled={form.submitting}
                    />
                </Box>
            )}

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {option !== null && (
                        <Button color="error" onClick={form.askDelete} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="keeta-option-delete">
                            {t("modifiers.delete")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="keeta-option-cancel">
                        {t("common.cancel")}
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={() => void form.submit()}
                        disabled={form.submitting}
                        startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={ADMIN_PRIMARY_BUTTON_SX}
                        data-testid="keeta-option-save"
                    >
                        {option === null ? t("modifiers.create") : t("modifiers.save")}
                    </Button>
                </Box>
            </Box>

            <ConfirmSheet
                open={form.confirmingDelete}
                title={t("modifiers.option.deleteTitle")}
                message={t("modifiers.option.deleteMessage", { name: option?.displayName ?? option?.code ?? "" })}
                confirmLabel={t("modifiers.delete")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.deleteError}
                onConfirm={() => void form.confirmDelete()}
                onCancel={form.cancelDelete}
                testId="keeta-option-delete-sheet"
            />
        </Box>
    );
}
