import * as React from "react";
import { useEffect } from "react";
import { Alert, Box, Button, CircularProgress, MenuItem, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet, { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { ROUNDED_FIELD_SX, roundedMenuProps } from "../../../_shared/components/roundedSelect";
import { useKeetaOptionForm, useKeetaProductChoices } from "../../hooks/useKeetaOptionForm";
import type { UseKeetaCatalogResult } from "../../hooks/useKeetaCatalog";
import type { UseKeetaGroupsResult } from "../../hooks/useKeetaGroups";
import { KEETA_CHOSEN_SOURCE_KINDS } from "../../types";
import type { KeetaChosenSourceKind, KeetaGroupSummaryTO, KeetaOptionTO } from "../../types";
import { productChoiceLabel, sourceChoices } from "../../utils/optionDraft";
import { KEETA_PILL_BUTTON_SX, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaGroupLinkPicker } from "./KeetaGroupLinkPicker";
import { KeetaRelatedProductField } from "./KeetaRelatedProductField";

const FREE_OPTION_VALUE = "";
const MENU_PROPS = roundedMenuProps(SHEET_Z_INDEX + 10);

interface KeetaOptionSheetProps {
    open: boolean;
    /** The group the option is in. */
    group: KeetaGroupSummaryTO;
    /** The option to edit; null to add a new one. */
    option: KeetaOptionTO | null;
    /** The group's live options, so a source the group already offers is not offered again. */
    offered: KeetaOptionTO[];
    catalog: UseKeetaCatalogResult;
    actions: UseKeetaGroupsResult;
    /** Something was written, so the group on screen is out of date. */
    onChanged: () => void;
    onClose: () => void;
}

/** Adds an option to a group or edits one: its source, names, price, related product and nested groups. */
export function KeetaOptionSheet({ open, group, option, offered, catalog, actions, onChanged, onClose }: KeetaOptionSheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={option === null ? t("catalog.option.addTitle") : t("catalog.option.editTitle")}
            subtitle={group.displayName ?? group.code}
            maxWidth={600}
            testId="keeta-option-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from the option given. */}
            <OptionForm group={group} option={option} offered={offered} catalog={catalog} actions={actions} onChanged={onChanged} onClose={onClose} />
        </ResponsiveSheet>
    );
}

type OptionFormProps = Omit<KeetaOptionSheetProps, "open">;

function toChosenKind(value: unknown): KeetaChosenSourceKind | null {
    return KEETA_CHOSEN_SOURCE_KINDS.find(kind => kind === value) ?? null;
}

function OptionForm({ group, option, offered, catalog, actions, onChanged, onClose }: OptionFormProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const form = useKeetaOptionForm({ groupId: group.id, option, actions, onChanged, onDone: onClose });
    const { products, error: productsError } = useKeetaProductChoices(actions.loadProducts);
    const { loadSources } = catalog;
    const { draft, setField } = form;

    useEffect(() => {
        // Only a new option picks what it is made from, so only it needs the list.
        if (option === null) void loadSources();
    }, [option, loadSources]);

    const items = draft.sourceKind === null ? [] : sourceChoices(catalog.sources, draft.sourceKind, offered);
    const productChoices = products.map(product => ({ id: product.id, label: productChoiceLabel(product, catalog.categories) }));
    const nestedCandidates = catalog.groups.filter(candidate => candidate.id !== group.id);
    const shownName = option !== null && option.name === null ? option.displayName : null;
    const shownNameAr = option !== null && option.nameAr === null ? option.displayNameAr : null;
    // An option this sheet has just created has no `option` prop yet, but its draft still names the source.
    const madeFrom = option?.sourceKind ?? draft.sourceKind ?? "FREE";

    return (
        <Box data-testid="keeta-option-form">
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="keeta-option-error">
                    {form.error}
                </Alert>
            )}

            {form.exists ? (
                <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mb: 2 }} data-testid="keeta-option-made-from">
                    {t("catalog.option.madeFromFixed", { kind: t(`catalog.options.sourceKinds.${madeFrom}`) })}
                </Typography>
            ) : (
                <Box sx={{ mb: 2 }}>
                    <TextField
                        select
                        fullWidth
                        label={t("catalog.option.madeFrom")}
                        value={draft.sourceKind ?? FREE_OPTION_VALUE}
                        onChange={event => form.chooseSourceKind(toChosenKind(event.target.value))}
                        SelectProps={{ displayEmpty: true, MenuProps: MENU_PROPS }}
                        InputLabelProps={{ shrink: true }}
                        sx={{ mb: draft.sourceKind === null ? 0 : 2, ...ROUNDED_FIELD_SX }}
                        data-testid="keeta-option-source-kind"
                    >
                        <MenuItem value={FREE_OPTION_VALUE}>{t("catalog.option.free")}</MenuItem>
                        {KEETA_CHOSEN_SOURCE_KINDS.map(kind => (
                            <MenuItem key={kind} value={kind}>{t(`catalog.options.sourceKinds.${kind}`)}</MenuItem>
                        ))}
                    </TextField>
                    {draft.sourceKind !== null && (
                        <TextField
                            select
                            fullWidth
                            label={t("catalog.option.sourceItem")}
                            value={draft.sourceId === null ? "" : String(draft.sourceId)}
                            onChange={event => setField("sourceId", Number(event.target.value))}
                            disabled={items.length === 0}
                            error={catalog.sourcesError !== null}
                            helperText={catalog.sourcesError ?? (items.length === 0 ? t("catalog.option.noneLeft") : undefined)}
                            SelectProps={{ MenuProps: MENU_PROPS }}
                            InputLabelProps={{ shrink: true }}
                            sx={ROUNDED_FIELD_SX}
                            data-testid="keeta-option-source-item"
                        >
                            {items.map(item => (
                                <MenuItem key={item.id} value={String(item.id)}>{item.label}</MenuItem>
                            ))}
                        </TextField>
                    )}
                </Box>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("catalog.option.name")}
                    value={draft.name}
                    onChange={event => setField("name", event.target.value)}
                    placeholder={shownName ?? undefined}
                    helperText={form.nameRequired ? t("catalog.option.nameFree") : t("catalog.option.nameInherited")}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "keeta-option-name" }}
                />
                <TextField
                    label={t("catalog.option.nameAr")}
                    value={draft.nameAr}
                    onChange={event => setField("nameAr", event.target.value)}
                    placeholder={shownNameAr ?? undefined}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "keeta-option-name-ar" }}
                />
            </Box>

            <TextField
                label={t("catalog.option.price")}
                fullWidth
                value={draft.price}
                onChange={event => setField("price", event.target.value)}
                error={form.priceInvalid}
                helperText={form.priceInvalid ? t("catalog.option.priceInvalid") : t("catalog.option.priceHint")}
                InputLabelProps={{ shrink: true }}
                sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                inputProps={{ inputMode: "decimal", "data-testid": "keeta-option-price" }}
            />

            <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("catalog.option.relatedTitle")}
                </Typography>
                <KeetaRelatedProductField
                    choices={productChoices}
                    loadError={productsError}
                    productId={draft.relatedProductId}
                    kind={draft.relatedKind}
                    onProductChange={productId => setField("relatedProductId", productId)}
                    onKindChange={kind => setField("relatedKind", kind)}
                    locked={form.productLocked}
                    disabled={form.submitting}
                />
            </Box>

            <Box sx={{ mb: 2.5 }}>
                <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("catalog.option.nestedTitle")}
                </Typography>
                <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mb: 1 }}>
                    {t("catalog.option.nestedHint")}
                </Typography>
                {form.groupsLocked && (
                    <Alert severity="info" sx={{ mb: 1.5 }} data-testid="keeta-option-groups-blocked">
                        {t("catalog.option.nestedBlocked")}
                    </Alert>
                )}
                <KeetaGroupLinkPicker
                    groups={nestedCandidates}
                    linkedIds={draft.nestedGroupIds}
                    onChange={ids => setField("nestedGroupIds", ids)}
                    disabled={form.submitting || form.groupsLocked}
                    testId="keeta-option-groups"
                />
            </Box>

            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                <Button onClick={onClose} disabled={form.submitting} sx={KEETA_PILL_BUTTON_SX} data-testid="keeta-option-cancel">
                    {t("common.cancel")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={() => void form.submit()}
                    disabled={!form.canSubmit}
                    startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={KEETA_PRIMARY_BUTTON_SX}
                    data-testid="keeta-option-save"
                >
                    {t("common.save")}
                </Button>
            </Box>
        </Box>
    );
}
