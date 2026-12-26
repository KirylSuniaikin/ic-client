// Assumed: the line picker lists every product GET /fetch_products returns (a product with no unit is shown but cannot be picked), as the ingredient sheet's does.
import * as React from "react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Autocomplete, Box, Button, CircularProgress, IconButton, TextField, Typography } from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { useTranslation } from "react-i18next";
import { DecimalCellInput } from "../../../../../shared/components/DecimalCellInput";
import { MEASURE_UNITS } from "../../../../../shared/utils/unitFormat";
import { AdminSegmentedControl } from "../../../_shared/components/AdminSegmentedControl";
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
import { formatBd } from "../../../statistics/components/business/businessFormat";
import InfoHint from "../../../statistics/components/business/InfoHint";
import { useIngredientStore } from "../../context/IngredientStoreContext";
import { useInventoryProducts } from "../../hooks/useInventoryProducts";
import { usePrepForm } from "../../hooks/usePrepForm";
import type { IngredientTO, IngredientUnit, PrepTO } from "../../types";
import { costWarningLabelKey, unitLabelKey } from "../../utils/menuLabels";
import { NAME_MAX_LENGTH, RECIPE_AMOUNT_DECIMALS } from "../../utils/menuRules";
import type { LineError, PrepLineDraft } from "../../utils/prepDraft";
import { SMALL_STANDARD_INPUT_CENTRED_SX } from "../menuFieldSx";

export type PrepSheetMode = "create" | "edit" | "existing";

interface PrepSheetProps {
    open: boolean;
    mode: PrepSheetMode;
    /** The prep to edit; null for "create" and "existing" (which picks its own). */
    prepId: number | null;
    onClose: () => void;
    /** Called with the stored prep after every save, so the list can read again. */
    onSaved: (saved: PrepTO) => void;
}

function asUnit(value: unknown): IngredientUnit | null {
    return MEASURE_UNITS.find(unit => unit === value) ?? null;
}

const AMOUNT_INPUT_SX = { ...SMALL_STANDARD_INPUT_CENTRED_SX, "& input": { textAlign: "right" } };
const INVALID_AMOUNT_INPUT_SX = {
    ...SMALL_STANDARD_INPUT_CENTRED_SX,
    "& input": { textAlign: "right", color: "error.main" },
    "& .MuiInput-underline:before": { borderBottomColor: "error.main" },
    "& .MuiInput-underline:after": { borderBottomColor: "error.main" },
};

/** The prep product editor: a bottom sheet on a phone, a dialog about 720 px wide on a PC. */
export function PrepSheet({ open, mode, prepId, onClose, onSaved }: PrepSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    // The body puts its guarded close here, so Escape, the backdrop and the corner button all ask before discarding.
    const closeGuard = useRef<(() => void) | null>(null);
    const title = mode === "create" ? t("prep.addTitle") : mode === "existing" ? t("prep.existingTitle") : t("prep.editTitle");
    return (
        <ResponsiveSheet open={open} onClose={() => (closeGuard.current ?? onClose)()} title={title} maxWidth={720} testId="menu-prep-sheet">
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <PrepSheetBody mode={mode} prepId={prepId} onSaved={onSaved} onClose={onClose} closeGuard={closeGuard} />
        </ResponsiveSheet>
    );
}

interface BodyProps {
    mode: PrepSheetMode;
    prepId: number | null;
    onSaved: (saved: PrepTO) => void;
    onClose: () => void;
    closeGuard: React.MutableRefObject<(() => void) | null>;
}

function PrepSheetBody({ mode, prepId, onSaved, onClose, closeGuard }: BodyProps): React.JSX.Element {
    const [targetId, setTargetId] = useState<number | null>(null);
    if (mode === "existing" && targetId === null) {
        return <ExistingPicker onPick={setTargetId} onClose={onClose} />;
    }
    return <PrepForm prepId={mode === "existing" ? targetId : prepId} onSaved={onSaved} onClose={onClose} closeGuard={closeGuard} />;
}

interface ExistingPickerProps {
    onPick: (id: number) => void;
    onClose: () => void;
}

/** The components that have neither a batch nor a linked product: the ones a recipe can still be added to. */
function ExistingPicker({ onPick, onClose }: ExistingPickerProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const store = useIngredientStore();
    const { ensureLoaded, ingredients } = store;
    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);
    const candidates = useMemo(() => ingredients.filter(ingredient => !ingredient.batch && ingredient.productId === null), [ingredients]);

    return (
        <Box data-testid="menu-prep-existing">
            {store.status === "error" && store.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 2 }}
                    data-testid="menu-prep-existing-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void store.reload()}>
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("ingredients.loadFailed", { error: store.error })}
                </Alert>
            )}
            <Autocomplete<IngredientTO, false, false, false>
                options={candidates}
                value={null}
                autoHighlight
                loading={store.status === "loading" && ingredients.length === 0}
                noOptionsText={t("prep.noExisting")}
                getOptionLabel={ingredient => ingredient.name}
                onChange={(_, ingredient) => {
                    if (ingredient !== null) onPick(ingredient.id);
                }}
                slotProps={{ popper: { sx: { zIndex: SHEET_Z_INDEX + 10 } } }}
                renderInput={params => (
                    <TextField
                        {...params}
                        label={t("prep.existing")}
                        InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
                        sx={ROUNDED_FIELD_SX}
                        inputProps={{ ...params.inputProps, "data-testid": "menu-prep-existing-input" }}
                    />
                )}
            />
            <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 2 }}>
                <Button onClick={onClose} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-prep-cancel">
                    {t("common.cancel")}
                </Button>
            </Box>
        </Box>
    );
}

/** What one entry of the line picker stands for. */
type LineOption =
    | { kind: "product"; id: number; name: string; unit: IngredientUnit | null }
    | { kind: "component"; id: number; name: string; unit: IngredientUnit };

interface LineRowProps {
    line: PrepLineDraft;
    error: LineError | undefined;
    disabled: boolean;
    onCommit: (key: string, raw: string) => void;
    onRemove: (key: string) => void;
}

function sameLineProps(previous: LineRowProps, next: LineRowProps): boolean {
    return (
        previous.line === next.line &&
        previous.error === next.error &&
        previous.disabled === next.disabled &&
        previous.onCommit === next.onCommit &&
        previous.onRemove === next.onRemove
    );
}

function LineRowInner({ line, error, disabled, onCommit, onRemove }: LineRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const unitKey = unitLabelKey(line.unit);
    const unitText = unitKey === null ? "" : t(unitKey);
    const problem = error === undefined ? null : error === "required" ? t("validation.required") : t(`validation.${error}`, { decimals: RECIPE_AMOUNT_DECIMALS });
    return (
        <Box
            data-testid={`menu-prep-line-${line.key}`}
            sx={{
                display: "grid",
                gridTemplateColumns: { xs: "minmax(0, 1fr) auto", sm: "minmax(0, 1fr) 150px 90px 36px" },
                columnGap: 1,
                rowGap: 0.5,
                alignItems: "center",
                borderBottom: `1px solid ${ADMIN_HAIRLINE}`,
                py: 0.75,
            }}
        >
            <Typography sx={{ fontWeight: 600, color: ADMIN_TEXT, wordBreak: "break-word" }}>{line.name}</Typography>
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.5, gridColumn: { xs: "1 / 2", sm: "auto" }, gridRow: { xs: 2, sm: "auto" } }}>
                <DecimalCellInput
                    value={line.amount}
                    onCommit={raw => onCommit(line.key, raw)}
                    placeholder="—"
                    width={84}
                    sx={error !== undefined ? INVALID_AMOUNT_INPUT_SX : AMOUNT_INPUT_SX}
                    inputProps={{
                        "aria-label": t("prep.amountLabel", { name: line.name, unit: unitText }),
                        "aria-invalid": error !== undefined ? true : undefined,
                        disabled,
                        "data-testid": `menu-prep-amount-${line.key}`,
                    }}
                />
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>
                    {unitText}
                </Typography>
            </Box>
            <Typography
                variant="caption"
                sx={{ color: ADMIN_TEXT_MUTED, textAlign: "right", gridColumn: { xs: "1 / 2", sm: "auto" }, gridRow: { xs: 3, sm: "auto" } }}
                data-testid={`menu-prep-line-cost-${line.key}`}
            >
                {line.lineCost === null ? "—" : formatBd(line.lineCost)}
            </Typography>
            <IconButton
                size="small"
                disabled={disabled}
                onClick={() => onRemove(line.key)}
                aria-label={t("prep.removeLabel", { name: line.name })}
                data-testid={`menu-prep-remove-${line.key}`}
                sx={{ gridColumn: { xs: 2, sm: "auto" }, gridRow: { xs: 1, sm: "auto" }, justifySelf: "end" }}
            >
                <DeleteOutlineRoundedIcon fontSize="small" />
            </IconButton>
            {problem !== null && (
                <Typography variant="caption" color="error" data-testid={`menu-prep-line-error-${line.key}`} sx={{ gridColumn: "1 / -1" }}>
                    {problem}
                </Typography>
            )}
        </Box>
    );
}

const LineRow = memo(LineRowInner, sameLineProps);

interface PrepFormProps {
    prepId: number | null;
    onSaved: (saved: PrepTO) => void;
    onClose: () => void;
    closeGuard: React.MutableRefObject<(() => void) | null>;
}

function PrepForm({ prepId, onSaved, onClose, closeGuard }: PrepFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = usePrepForm({ prepId, onSaved });
    const store = useIngredientStore();
    const { ensureLoaded, ingredients } = store;
    const inventory = useInventoryProducts();
    const { draft, errors, attempted } = form;
    const [discarding, setDiscarding] = useState(false);
    const [closePending, setClosePending] = useState(false);

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    // A figure still being typed reaches the draft only on blur, so a close request commits it first and decides on the
    // next render, when the dirty check can see it.
    const requestClose = (): void => {
        if (form.submitting) return;
        const focused = document.activeElement;
        if (focused instanceof HTMLInputElement && focused.closest('[data-testid="menu-prep-form"]') !== null) focused.blur();
        setClosePending(true);
    };
    useEffect(() => {
        if (!closePending) return;
        setClosePending(false);
        if (form.dirty) setDiscarding(true);
        else onClose();
    }, [closePending]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        closeGuard.current = requestClose;
        return () => {
            closeGuard.current = null;
        };
    });

    const selfId = form.prep?.id ?? prepId;
    const options = useMemo<LineOption[]>(() => {
        const used = new Set(draft.lines.map(line => line.key));
        const products = inventory.products
            .filter(product => !used.has(`p${product.id}`))
            .map((product): LineOption => ({ kind: "product", id: product.id, name: product.name, unit: asUnit(product.unit) }))
            .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
        const components = ingredients
            // A prep cannot hold itself, and the server refuses the ones that contain it.
            .filter(ingredient => ingredient.id !== selfId && !used.has(`c${ingredient.id}`))
            .map((ingredient): LineOption => ({ kind: "component", id: ingredient.id, name: ingredient.name, unit: ingredient.unit }));
        return [...products, ...components];
    }, [inventory.products, ingredients, draft.lines, selfId]);

    const unitText = (unit: string | null): string => {
        const key = unitLabelKey(unit);
        return key === null ? "" : t(key);
    };
    const nameText = form.nameServerError
        ?? (errors.name === "tooLong" || (errors.name === "required" && attempted) ? t(`validation.${errors.name}`, { max: NAME_MAX_LENGTH }) : null);
    const yieldProblem = errors.batchYield;
    const yieldText = yieldProblem === null || (yieldProblem === "required" && !attempted)
        ? null
        : t(`validation.${yieldProblem}`, { decimals: RECIPE_AMOUNT_DECIMALS });
    const showFix = attempted && (errors.name !== null || errors.batchYield !== null || errors.noLines || errors.lines.size > 0);
    const batchCost = form.prep?.batchCost ?? null;
    const unitName = t(unitLabelKey(draft.unit) ?? "units.GRAMS");

    if (form.loading) {
        return (
            <Box sx={{ display: "grid", placeItems: "center", py: 4 }} data-testid="menu-prep-loading">
                <CircularProgress size={26} />
            </Box>
        );
    }
    if (form.loadError !== null) {
        return (
            <Alert
                severity="error"
                data-testid="menu-prep-load-error"
                action={
                    <Button color="inherit" size="small" onClick={form.retryLoad} data-testid="menu-prep-load-retry">
                        {t("common.retry")}
                    </Button>
                }
            >
                {t("prep.loadFailed", { error: form.loadError })}
            </Alert>
        );
    }

    return (
        <Box data-testid="menu-prep-form">
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="menu-prep-error">
                    {form.error}
                </Alert>
            )}
            {showFix && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-prep-fix">
                    {t("validation.fixFields")}
                </Alert>
            )}

            <TextField
                label={t("prep.name")}
                value={draft.name}
                onChange={event => form.setName(event.target.value)}
                error={nameText !== null}
                helperText={nameText ?? undefined}
                fullWidth
                InputLabelProps={{ shrink: true }}
                InputProps={form.stored ? { endAdornment: <InfoHint text={t("prep.renameWarning")} label={t("prep.name")} /> } : undefined}
                sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                inputProps={{ "data-testid": "menu-prep-name" }}
            />

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 0.5 }}>
                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>
                            {t("prep.unit")}
                        </Typography>
                        {form.stored && (
                            <Box sx={{ display: "flex" }} data-testid="menu-prep-unit-fixed">
                                <InfoHint text={t("prep.unitFixed")} label={t("prep.unit")} />
                            </Box>
                        )}
                    </Box>
                    <AdminSegmentedControl
                        ariaLabel={t("prep.unit")}
                        value={draft.unit}
                        onChange={form.setUnit}
                        disabled={form.stored}
                        options={MEASURE_UNITS.map(unit => ({
                            value: unit,
                            label: t(unitLabelKey(unit) ?? "units.GRAMS"),
                            testId: `menu-prep-unit-option-${unit}`,
                        }))}
                    />
                </Box>
                <TextField
                    label={t("prep.batchYield", { unit: unitName })}
                    value={draft.batchYield}
                    onChange={event => form.setBatchYield(event.target.value)}
                    error={yieldText !== null}
                    helperText={yieldText ?? undefined}
                    InputLabelProps={{ shrink: true }}
                    InputProps={{ endAdornment: <InfoHint text={t("prep.batchYieldHint")} label={t("prep.batchYield", { unit: unitName })} /> }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ inputMode: "decimal", "data-testid": "menu-prep-yield" }}
                />
            </Box>

            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, mb: 0.5 }}>{t("prep.lines")}</Typography>
            <Box data-testid="menu-prep-lines" sx={{ mb: 1.5 }}>
                {draft.lines.map(line => (
                    <LineRow
                        key={line.key}
                        line={line}
                        error={attempted ? errors.lines.get(line.key) : undefined}
                        disabled={form.submitting}
                        onCommit={form.commitAmount}
                        onRemove={form.removeLineByKey}
                    />
                ))}
            </Box>
            {attempted && errors.noLines && (
                <Typography variant="caption" color="error" sx={{ display: "block", mb: 1 }} data-testid="menu-prep-no-lines">
                    {t("prep.linesRequired")}
                </Typography>
            )}

            {inventory.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1 }}
                    data-testid="menu-prep-products-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void inventory.reload()} disabled={inventory.loading}>
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("ingredient.productsLoadFailed", { error: inventory.error })}
                </Alert>
            )}
            <Autocomplete<LineOption, false, false, false>
                options={options}
                value={null}
                // The picker keeps nothing: choosing adds a line and the box empties for the next one.
                blurOnSelect
                autoHighlight
                disabled={form.submitting}
                loading={(inventory.loading && inventory.products.length === 0) || (store.status === "loading" && ingredients.length === 0)}
                noOptionsText={t("prep.noOptions")}
                groupBy={option => (option.kind === "product" ? t("prep.products") : t("prep.components"))}
                getOptionLabel={option => option.name}
                getOptionDisabled={option => option.unit === null}
                onChange={(_, option) => {
                    if (option === null || option.unit === null) return;
                    if (option.kind === "product") form.addProduct({ id: option.id, name: option.name, unit: option.unit });
                    else form.addComponent({ id: option.id, name: option.name, unit: option.unit });
                }}
                // A picker opened inside a sheet renders its list in a popper that defaults to BEHIND the sheet.
                slotProps={{ popper: { sx: { zIndex: SHEET_Z_INDEX + 10 } } }}
                renderOption={(props, option) => {
                    const { key, ...optionProps } = props;
                    return (
                        <li key={key} {...optionProps}>
                            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2, width: "100%" }}>
                                <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: "break-word" }}>
                                    {option.name}
                                </Typography>
                                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, flexShrink: 0 }}>
                                    {option.unit === null ? t("prep.noUnit") : unitText(option.unit)}
                                </Typography>
                            </Box>
                        </li>
                    );
                }}
                renderInput={params => (
                    <TextField
                        {...params}
                        size="small"
                        placeholder={t("prep.addLine")}
                        sx={ROUNDED_FIELD_SX}
                        inputProps={{ ...params.inputProps, "aria-label": t("prep.addLine"), "data-testid": "menu-prep-add-line" }}
                    />
                )}
                sx={{ mb: 2 }}
            />

            {form.prep !== null && (
                <Box
                    data-testid="menu-prep-costs"
                    sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5, mb: 2, display: "grid", gap: 0.5 }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT, fontWeight: 600 }} data-testid="menu-prep-batch-cost">
                            {t("prep.batchCost")}: {t("cost.unitCostNoUnit", { cost: formatBd(batchCost) })}
                        </Typography>
                        <InfoHint text={t("prep.costNote")} label={t("prep.batchCost")} />
                    </Box>
                    {form.warnings.length > 0 && (
                        <Alert severity="warning" sx={{ mt: 1 }} data-testid="menu-prep-warnings">
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {t("prep.warnings")}
                            </Typography>
                            {form.warnings.map((warning, index) => {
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

            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                <Button onClick={requestClose} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-prep-cancel">
                    {t("common.close")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={() => void form.submit()}
                    disabled={form.submitting}
                    startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="menu-prep-save"
                >
                    {form.stored ? t("prep.save") : t("prep.create")}
                </Button>
            </Box>

            <ConfirmSheet
                open={discarding}
                title={t("prep.discardTitle")}
                message={t("prep.discardMessage")}
                confirmLabel={t("common.discard")}
                cancelLabel={t("common.keepEditing")}
                busy={false}
                error={null}
                onConfirm={onClose}
                onCancel={() => setDiscarding(false)}
                testId="menu-prep-discard-sheet"
            />
        </Box>
    );
}
