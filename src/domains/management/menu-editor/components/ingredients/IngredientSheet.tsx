// Assumed: the product picker lists every product GET /fetch_products returns (no inventory-only filter), sorted by name.
import * as React from "react";
import { useMemo } from "react";
import {
    Alert,
    Autocomplete,
    Box,
    Button,
    Chip,
    CircularProgress,
    TextField,
    Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { MEASURE_UNITS } from "../../../../../shared/utils/unitFormat";
import { AdminSegmentedControl } from "../../../_shared/components/AdminSegmentedControl";
import { AdminSwitchRow } from "../../../_shared/components/AdminSwitch";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet, { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import {
    ADMIN_HAIRLINE,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import type { ProductTO } from "../../../inventory/types";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import { useIngredientForm } from "../../hooks/useIngredientForm";
import { useInventoryProducts } from "../../hooks/useInventoryProducts";
import type { IngredientTO, IngredientUnit } from "../../types";
import { formatUnitCost } from "../../utils/costFormat";
import { perUnitHint, productUnitMismatch } from "../../utils/ingredientDraft";
import {
    costBasisKey,
    costSourceLabelKey,
    costWarningLabelKey,
    unitLabelKey,
} from "../../utils/menuLabels";
import { MANUAL_COST_DECIMALS, NAME_MAX_LENGTH } from "../../utils/menuRules";
import { MenuHint } from "../MenuHint";

interface IngredientSheetProps {
    open: boolean;
    /** The ingredient to edit; null for a new one. */
    ingredient: IngredientTO | null;
    /** The name a new ingredient starts with. */
    prefillName?: string;
    onClose: () => void;
    /** Called with the stored ingredient after a save, before the sheet closes. */
    onSaved?: (saved: IngredientTO) => void;
}

/** Everything the owner can set on an ingredient: a save is the whole ingredient at once. */
export function IngredientSheet({ open, ingredient, prefillName, onClose, onSaved }: IngredientSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={ingredient === null ? t("ingredient.addTitle") : t("ingredient.editTitle")}
            maxWidth={560}
            testId="menu-ingredient-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <IngredientForm ingredient={ingredient} prefillName={prefillName} onSaved={onSaved} onDone={onClose} />
        </ResponsiveSheet>
    );
}

/** A cost source as a chip: our wording for a known one, the raw value for an unknown one, red when no cost resolves. */
export function CostSourceChip({ source, testId }: { source: string; testId: string }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const labelKey = costSourceLabelKey(source);
    const missing = source === "MISSING";
    return (
        <Chip
            size="small"
            color={missing ? "error" : "default"}
            label={labelKey === null ? source : t(labelKey)}
            data-testid={testId}
            data-missing={missing ? "true" : undefined}
        />
    );
}

/** What one entry of the product picker stands for; `id` null is the "No link" entry. */
interface ProductChoice {
    id: number | null;
    name: string;
    price: number | null;
    unit: string | null | undefined;
}

function choiceFromProduct(product: ProductTO): ProductChoice {
    return { id: product.id, name: product.name, price: product.price, unit: product.unit };
}

function compareProducts(first: ProductChoice, second: ProductChoice): number {
    return first.name.localeCompare(second.name, "en", { sensitivity: "base" });
}

function asUnit(value: unknown): IngredientUnit | null {
    return MEASURE_UNITS.find(unit => unit === value) ?? null;
}

interface IngredientFormProps {
    ingredient: IngredientTO | null;
    prefillName?: string;
    onSaved?: (saved: IngredientTO) => void;
    onDone: () => void;
}

function IngredientForm({ ingredient, prefillName, onSaved, onDone }: IngredientFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = useIngredientForm({ ingredient, prefillName, onSaved, onDone });
    const inventory = useInventoryProducts();
    const { draft, errors, attempted } = form;

    const noLink = useMemo<ProductChoice>(
        () => ({ id: null, name: t("ingredient.noLink"), price: null, unit: null }),
        [t]
    );
    const choices = useMemo<ProductChoice[]>(
        () => [noLink, ...inventory.products.map(choiceFromProduct).sort(compareProducts)],
        [noLink, inventory.products]
    );
    const selected = useMemo<ProductChoice>(() => {
        if (draft.productId === null) return noLink;
        const listed = choices.find(choice => choice.id === draft.productId);
        if (listed !== undefined) return listed;
        // The list has not loaded (or failed): the stored link still reads by name.
        const stored = ingredient !== null && ingredient.productId === draft.productId ? ingredient : null;
        return {
            id: draft.productId,
            name: stored?.productName ?? String(draft.productId),
            price: stored?.productPrice ?? null,
            unit: stored?.productUnit ?? null,
        };
    }, [choices, draft.productId, ingredient, noLink]);

    // "g" for a known unit, the raw text for one the web does not know, nothing for no unit.
    const unitText = (unit: string | null | undefined): string | null => {
        if (unit === null || unit === undefined) return null;
        const key = unitLabelKey(unit);
        return key === null ? unit : t(key);
    };
    const mismatchedUnit = asUnit(selected.unit);
    const mismatch = productUnitMismatch(selected.unit, draft.unit);
    const hint = perUnitHint(draft);

    // D3: "required" waits for the first Save; a name that is too long or a malformed figure shows as typed.
    const showNameError = errors.name === "tooLong" || (errors.name === "required" && attempted);
    const nameText = form.nameServerError
        ?? (showNameError && errors.name !== null ? t(`validation.${errors.name}`, { max: NAME_MAX_LENGTH }) : null);
    const manualCostText = errors.manualCost === null
        ? null
        : t(`validation.${errors.manualCost}`, { decimals: MANUAL_COST_DECIMALS });
    const showFix = attempted && (errors.name !== null || errors.manualCost !== null);

    const productDetail = (choice: ProductChoice): string => {
        if (choice.price === null) return t("ingredient.productNotBought");
        const unit = asUnit(choice.unit);
        return unit === null
            ? t("ingredient.productPriceFlat", { price: formatBd(choice.price) })
            : t("ingredient.productPrice", { price: formatBd(choice.price), basis: t(costBasisKey(unit)) });
    };

    return (
        <Box data-testid="menu-ingredient-form">
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="menu-ingredient-error">
                    {form.error}
                </Alert>
            )}
            {showFix && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-ingredient-fix">
                    {t("validation.fixFields")}
                </Alert>
            )}

            <TextField
                label={t("ingredient.name")}
                value={draft.name}
                onChange={event => form.setField("name", event.target.value)}
                error={nameText !== null}
                helperText={nameText ?? undefined}
                fullWidth
                InputLabelProps={{ shrink: true }}
                InputProps={{
                    endAdornment: form.renamed ? (
                        <MenuHint text={t("ingredient.renameWarning")} label={t("ingredient.name")} testId="menu-ingredient-rename-hint" />
                    ) : undefined,
                }}
                sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                inputProps={{ "data-testid": "menu-ingredient-name" }}
            />

            <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("ingredient.unit")}
                </Typography>
                <AdminSegmentedControl
                    ariaLabel={t("ingredient.unit")}
                    value={draft.unit}
                    onChange={unit => form.setField("unit", unit)}
                    options={MEASURE_UNITS.map(unit => ({
                        value: unit,
                        label: unitText(unit),
                        testId: `menu-ingredient-unit-option-${unit}`,
                    }))}
                />
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("ingredient.label")}
                    value={draft.label}
                    onChange={event => form.setField("label", event.target.value)}
                    InputLabelProps={{ shrink: true }}
                    InputProps={{
                        endAdornment: (
                            <MenuHint text={t("ingredient.labelHint")} label={t("ingredient.label")} testId="menu-ingredient-label-hint" />
                        ),
                    }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "menu-ingredient-label" }}
                />
                <TextField
                    label={t("ingredient.labelAr")}
                    value={draft.labelAr}
                    onChange={event => form.setField("labelAr", event.target.value)}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "menu-ingredient-label-ar" }}
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("ingredient.defaults")}
                </Typography>
                <Box sx={{ display: "grid", gap: 1 }}>
                    <AdminSwitchRow
                        label={t("ingredient.defaultShown")}
                        checked={draft.defaultShowToCustomer}
                        onChange={form.setDefaultShown}
                        testId="menu-ingredient-default-shown"
                    />
                    <AdminSwitchRow
                        label={t("ingredient.defaultRemovable")}
                        checked={draft.defaultDeletable}
                        disabled={!draft.defaultShowToCustomer}
                        onChange={checked => form.setField("defaultDeletable", checked)}
                        testId="menu-ingredient-default-removable"
                    />
                </Box>
            </Box>

            <Box sx={{ mb: 2 }}>
                {inventory.error !== null && (
                    <Alert
                        severity="error"
                        sx={{ mb: 1 }}
                        data-testid="menu-ingredient-products-error"
                        action={
                            <Button
                                color="inherit"
                                size="small"
                                onClick={() => void inventory.reload()}
                                disabled={inventory.loading}
                                data-testid="menu-ingredient-products-retry"
                            >
                                {t("common.retry")}
                            </Button>
                        }
                    >
                        {t("ingredient.productsLoadFailed", { error: inventory.error })}
                    </Alert>
                )}
                <Autocomplete<ProductChoice, false, true, false>
                    options={choices}
                    value={selected}
                    disableClearable
                    autoHighlight
                    loading={inventory.loading}
                    getOptionLabel={choice => choice.name}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                    onChange={(_, choice) => form.setField("productId", choice.id)}
                    // A picker opened inside a sheet renders its list in a popper that defaults to BEHIND the sheet.
                    slotProps={{ popper: { sx: { zIndex: SHEET_Z_INDEX + 10 } } }}
                    renderOption={(props, option) => {
                        const { key, ...optionProps } = props;
                        return (
                            <li key={key} {...optionProps}>
                                <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                                        <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: "break-word" }}>
                                            {option.name}
                                        </Typography>
                                        {option.id !== null && unitText(option.unit) !== null && (
                                            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, flexShrink: 0 }}>
                                                {unitText(option.unit)}
                                            </Typography>
                                        )}
                                    </Box>
                                    {option.id !== null && (
                                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>
                                            {productDetail(option)}
                                        </Typography>
                                    )}
                                </Box>
                            </li>
                        );
                    }}
                    renderInput={params => (
                        <TextField
                            {...params}
                            label={t("ingredient.product")}
                            InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
                            sx={ROUNDED_FIELD_SX}
                            inputProps={{ ...params.inputProps, "data-testid": "menu-ingredient-product" }}
                        />
                    )}
                />
                {mismatch && mismatchedUnit !== null && (
                    <Alert severity="warning" sx={{ mt: 1 }} data-testid="menu-ingredient-unit-mismatch">
                        {t("ingredient.unitMismatch", {
                            productUnit: unitText(mismatchedUnit),
                            unit: unitText(draft.unit),
                        })}
                    </Alert>
                )}
            </Box>

            <Box sx={{ mb: 2 }}>
                <TextField
                    label={t("ingredient.manualCost", { basis: t(costBasisKey(draft.unit)) })}
                    value={draft.manualCost}
                    onChange={event => form.setField("manualCost", event.target.value)}
                    error={manualCostText !== null}
                    helperText={manualCostText ?? undefined}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ inputMode: "decimal", "data-testid": "menu-ingredient-manual-cost" }}
                />
                {hint !== null && (
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mt: 0.5 }} data-testid="menu-ingredient-per-unit-hint">
                        {t("ingredient.perUnitHint", { cost: hint, unit: unitText(draft.unit) })}
                    </Typography>
                )}
            </Box>

            {ingredient !== null && (
                <Box
                    data-testid="menu-ingredient-facts"
                    sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5, mb: 2, display: "grid", gap: 1 }}
                >
                    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT, fontWeight: 600 }} data-testid="menu-ingredient-fact-cost">
                            {t("ingredients.unitCost", { cost: formatUnitCost(ingredient.unitCost), unit: unitText(ingredient.unit) })}
                        </Typography>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                            <CostSourceChip source={ingredient.costSource} testId="menu-ingredient-fact-source" />
                            {ingredient.batch && (
                                <MenuHint text={t("ingredient.batchNote")} label={t("costSources.BATCH")} testId="menu-ingredient-batch-hint" />
                            )}
                        </Box>
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-ingredient-fact-used">
                            {t("ingredients.usedIn", { total: ingredient.usedByLines })}
                        </Typography>
                    </Box>
                    {ingredient.warnings.length > 0 && (
                        <Alert severity="warning" data-testid="menu-ingredient-warnings">
                            {ingredient.warnings.map((warning, index) => {
                                const labelKey = costWarningLabelKey(warning.code);
                                return (
                                    // The server may repeat a warning, so the code alone is not a unique key.
                                    <Typography key={`${index}-${warning.code}`} variant="body2">
                                        {labelKey === null ? warning.message : t(labelKey)}
                                    </Typography>
                                );
                            })}
                        </Alert>
                    )}
                </Box>
            )}

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {ingredient !== null && (
                        <Button color="error" onClick={form.askDelete} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-ingredient-delete">
                            {t("common.delete")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-ingredient-cancel">
                        {t("common.cancel")}
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={() => void form.submit()}
                        disabled={form.submitting}
                        startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={ADMIN_PRIMARY_BUTTON_SX}
                        data-testid="menu-ingredient-save"
                    >
                        {t("common.save")}
                    </Button>
                </Box>
            </Box>

            <ConfirmSheet
                open={form.confirmingDelete}
                title={t("ingredient.deleteTitle")}
                message={t("ingredient.deleteMessage", { name: ingredient?.name ?? "" })}
                confirmLabel={t("common.delete")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.deleteError}
                onConfirm={() => void form.confirmDelete()}
                onCancel={form.cancelDelete}
                testId="menu-ingredient-delete-sheet"
            />
        </Box>
    );
}
