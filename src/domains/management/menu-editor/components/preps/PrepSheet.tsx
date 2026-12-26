// Assumed: the line picker lists every product GET /fetch_products returns (a product with no unit is shown but cannot be picked), as the ingredient sheet's does.
import * as React from "react";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, Autocomplete, Box, Button, ButtonBase, CircularProgress, IconButton, InputBase, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import { useTranslation } from "react-i18next";
import { DecimalCellInput } from "../../../../../shared/components/DecimalCellInput";
import { MEASURE_UNITS, toStockUnitCost } from "../../../../../shared/utils/unitFormat";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import { AdminSegmentedControl } from "../../../_shared/components/AdminSegmentedControl";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet, { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { SheetFooter } from "../../../_shared/components/SheetFooter";
import {
    ADMIN_CONTROL_OFF,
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
import { draftFromPrep } from "../../utils/prepDraft";
import type { LineError, PrepLineDraft } from "../../utils/prepDraft";
import { ROUNDED_SMALL_FIELD_SX, SMALL_STANDARD_INPUT_CENTRED_SX, WARNING_TEXT } from "../menuFieldSx";
import { costPerText, hasCost } from "./prepCost";

export type PrepSheetMode = "create" | "edit" | "existing";

interface PrepSheetProps {
    open: boolean;
    mode: PrepSheetMode;
    /** The prep to edit; null for "create" and "existing" (which picks its own). */
    prepId: number | null;
    /** The name the list already shows, so the title is right while the prep is being read. */
    prepName: string | null;
    onClose: () => void;
    /** Called with the stored prep after every save, so the list can read again. */
    onSaved: (saved: PrepTO) => void;
}

function asUnit(value: unknown): IngredientUnit | null {
    return MEASURE_UNITS.find(unit => unit === value) ?? null;
}

const LIST_SX = { border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 4, overflow: "hidden" };
const FIGURE_SX = { textAlign: "end", fontWeight: 700, fontVariantNumeric: "tabular-nums" };
const LINE_INPUT_SX = {
    ...SMALL_STANDARD_INPUT_CENTRED_SX,
    flex: 1,
    minWidth: 0,
    "& input": FIGURE_SX,
    // The box around the field draws the border.
    "& .MuiInput-underline:before, & .MuiInput-underline:after": { display: "none" },
};

interface FigureBoxProps {
    unitText: string;
    invalid: boolean;
    children: React.ReactNode;
}

/** The bordered box that holds a figure with its unit at the end. A label, so a tap on the unit focuses the figure. */
function FigureBox({ unitText, invalid, children }: FigureBoxProps): React.JSX.Element {
    return (
        <Box
            component="label"
            sx={{
                display: "flex",
                alignItems: "center",
                gap: 0.5,
                width: { xs: 104, sm: 120 },
                height: 44,
                px: 1.25,
                boxSizing: "border-box",
                border: "1px solid",
                borderColor: invalid ? "error.main" : ADMIN_CONTROL_OFF,
                borderRadius: 3,
                backgroundColor: "#fff",
                cursor: "text",
                "&:focus-within": { borderColor: invalid ? "error.main" : BRAND_RED },
            }}
        >
            {children}
            <Typography component="span" sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED, flexShrink: 0 }}>
                {unitText}
            </Typography>
        </Box>
    );
}

/** The prep product editor: a bottom sheet on a phone, a dialog about 720 px wide on a PC. */
export function PrepSheet({ open, mode, prepId, prepName, onClose, onSaved }: PrepSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    // The body puts its guarded close here, so Escape, the backdrop and the corner button all ask before discarding.
    const closeGuard = useRef<(() => void) | null>(null);
    const [header, setHeader] = useState<SheetHeader | null>(null);
    const fallbackTitle = mode === "create" ? t("prep.addTitle") : prepName ?? t("prep.existingTitle");
    return (
        <ResponsiveSheet
            open={open}
            onClose={() => (closeGuard.current ?? onClose)()}
            title={header?.name ?? fallbackTitle}
            titleAction={
                header !== null && (
                    <IconButton
                        onClick={header.onToggleName}
                        aria-label={t("prep.editName")}
                        aria-expanded={header.nameOpen}
                        data-testid="menu-prep-edit-name"
                        sx={{ width: 40, height: 40, my: -1, flexShrink: 0, color: ADMIN_TEXT_MUTED }}
                    >
                        <EditRoundedIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                )
            }
            maxWidth={720}
            testId="menu-prep-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <PrepSheetBody mode={mode} prepId={prepId} onSaved={onSaved} onClose={onClose} closeGuard={closeGuard} onHeader={setHeader} />
        </ResponsiveSheet>
    );
}

/** What the form puts in the sheet's title bar once it has a stored prep; null shows the plain title. */
interface SheetHeader {
    name: string;
    nameOpen: boolean;
    onToggleName: () => void;
}

interface BodyProps {
    mode: PrepSheetMode;
    prepId: number | null;
    onSaved: (saved: PrepTO) => void;
    onClose: () => void;
    closeGuard: React.MutableRefObject<(() => void) | null>;
    onHeader: (header: SheetHeader | null) => void;
}

function PrepSheetBody({ mode, prepId, onSaved, onClose, closeGuard, onHeader }: BodyProps): React.JSX.Element {
    const [targetId, setTargetId] = useState<number | null>(null);
    if (mode === "existing" && targetId === null) {
        return <ExistingPicker onPick={setTargetId} onClose={onClose} />;
    }
    return <PrepForm prepId={mode === "existing" ? targetId : prepId} onSaved={onSaved} onClose={onClose} closeGuard={closeGuard} onHeader={onHeader} />;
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
    /** The cost from the last save; null when that was for another amount, or for none. */
    cost: number | null;
    error: LineError | undefined;
    disabled: boolean;
    onCommit: (key: string, raw: string) => void;
    onRemove: (key: string) => void;
}

function sameLineProps(previous: LineRowProps, next: LineRowProps): boolean {
    return (
        previous.line === next.line &&
        previous.cost === next.cost &&
        previous.error === next.error &&
        previous.disabled === next.disabled &&
        previous.onCommit === next.onCommit &&
        previous.onRemove === next.onRemove
    );
}

function LineRowInner({ line, cost, error, disabled, onCommit, onRemove }: LineRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const unitKey = unitLabelKey(line.unit);
    const unitText = unitKey === null ? "" : t(unitKey);
    const problem = error === undefined ? null : error === "required" ? t("validation.required") : t(`validation.${error}`, { decimals: RECIPE_AMOUNT_DECIMALS });
    return (
        <Box
            data-testid={`menu-prep-line-${line.key}`}
            sx={{
                display: "grid",
                gridTemplateColumns: { xs: "minmax(0, 1fr) 104px 40px", sm: "minmax(0, 1fr) 120px 100px 40px" },
                columnGap: 1,
                alignItems: "center",
                borderBottom: `1px solid ${ADMIN_HAIRLINE}`,
                paddingBlock: 1,
                paddingInline: "14px 6px",
            }}
        >
            <Typography sx={{ gridColumn: 1, gridRow: 1, alignSelf: { xs: "end", sm: "center" }, fontWeight: 700, lineHeight: 1.25, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>
                {line.name}
            </Typography>
            <Box sx={{ gridColumn: 2, gridRow: { xs: "1 / 3", sm: 1 } }}>
                <FigureBox unitText={unitText} invalid={error !== undefined}>
                    <DecimalCellInput
                        value={line.amount}
                        onCommit={raw => onCommit(line.key, raw)}
                        placeholder="—"
                        sx={LINE_INPUT_SX}
                        inputProps={{
                            "aria-label": t("prep.amountLabel", { name: line.name, unit: unitText }),
                            "aria-invalid": error !== undefined ? true : undefined,
                            disabled,
                            "data-testid": `menu-prep-amount-${line.key}`,
                        }}
                    />
                </FigureBox>
            </Box>
            <Typography
                sx={{
                    gridColumn: { xs: 1, sm: 3 },
                    gridRow: { xs: 2, sm: 1 },
                    alignSelf: { xs: "start", sm: "center" },
                    textAlign: { xs: "start", sm: "end" },
                    fontSize: { xs: "0.8125rem", sm: "1rem" },
                    color: { xs: ADMIN_TEXT_MUTED, sm: ADMIN_TEXT },
                    fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap",
                }}
                data-testid={`menu-prep-line-cost-${line.key}`}
            >
                {cost === null ? "—" : t("cost.unitCostNoUnit", { cost: formatBd(cost) })}
            </Typography>
            <IconButton
                disabled={disabled}
                onClick={() => onRemove(line.key)}
                aria-label={t("prep.removeLabel", { name: line.name })}
                data-testid={`menu-prep-remove-${line.key}`}
                sx={{ gridColumn: { xs: 3, sm: 4 }, gridRow: { xs: "1 / 3", sm: 1 }, width: 40, height: 40, color: ADMIN_TEXT_MUTED }}
            >
                <CloseRoundedIcon fontSize="small" />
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

interface CostSummaryProps {
    prep: PrepTO;
    /** The draft has unsaved edits, so the figures are not of what is on screen. */
    stale: boolean;
}

/** The batch and unit cost of the last save. With unsaved edits they turn grey and say "last saved". */
function CostSummary({ prep, stale }: CostSummaryProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const known = hasCost(prep.batchCost);
    const figureColor = stale ? ADMIN_TEXT_MUTED : known ? ADMIN_TEXT : WARNING_TEXT;
    return (
        <Box data-testid="menu-prep-costs" sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 0.75 }}>
            <Typography sx={{ fontWeight: 700, color: figureColor, whiteSpace: "nowrap" }} data-testid="menu-prep-batch-cost">
                {known ? t("cost.unitCostNoUnit", { cost: formatBd(prep.batchCost) }) : t("preps.noCost")}
            </Typography>
            <InfoHint text={t("prep.costNote")} label={t("prep.batchCost")} />
            {stale && (
                <Typography sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED }} data-testid="menu-prep-cost-stale">
                    {t("prep.lastSaved")}
                </Typography>
            )}
            {known && (
                <Typography
                    sx={{
                        fontSize: "0.8125rem",
                        color: ADMIN_TEXT_MUTED,
                        width: { xs: "100%", sm: "auto" },
                        // On a PC it follows "last saved" on the same line.
                        ...(stale && { "&::before": { content: { xs: "none", sm: '"· "' } } }),
                    }}
                    data-testid="menu-prep-unit-cost"
                >
                    {t("prep.perBatch")}
                    {hasCost(prep.unitCost) && ` · ${formatBd(toStockUnitCost(prep.unitCost, prep.unit))} ${costPerText(prep.unit, t)}`}
                </Typography>
            )}
        </Box>
    );
}

interface PrepFormProps {
    prepId: number | null;
    onSaved: (saved: PrepTO) => void;
    onClose: () => void;
    closeGuard: React.MutableRefObject<(() => void) | null>;
    onHeader: (header: SheetHeader | null) => void;
}

function PrepForm({ prepId, onSaved, onClose, closeGuard, onHeader }: PrepFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = usePrepForm({ prepId, onSaved });
    const store = useIngredientStore();
    const { ensureLoaded, ingredients } = store;
    const inventory = useInventoryProducts();
    const { draft, errors, attempted } = form;
    const [discarding, setDiscarding] = useState(false);
    const [closePending, setClosePending] = useState(false);
    const [adding, setAdding] = useState(false);
    const [nameOpen, setNameOpen] = useState(prepId === null);
    const [saveCount, setSaveCount] = useState(0);
    const alerts = useRef<HTMLDivElement | null>(null);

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
    const unitName = unitText(draft.unit);

    // An error on the name must be seen, so it opens the fields, and they stay open while it is being corrected.
    const nameInvalid = nameText !== null;
    useEffect(() => {
        if (nameInvalid) setNameOpen(true);
    }, [nameInvalid]);
    const nameShown = nameOpen || nameInvalid;

    const { prep } = form;
    const headerName = prep === null ? null : draft.name.trim() || prep.name;
    useLayoutEffect(() => {
        onHeader(headerName === null ? null : { name: headerName, nameOpen: nameShown, onToggleName: () => setNameOpen(!nameShown) });
    }, [onHeader, headerName, nameShown]);
    useLayoutEffect(() => () => onHeader(null), [onHeader]);

    // Save is pinned in view while the messages are at the top of the body, so a refused save scrolls to them.
    useEffect(() => {
        if (saveCount > 0) alerts.current?.scrollIntoView?.({ block: "nearest" });
    }, [saveCount, form.error, showFix]);

    // The server priced the amounts of the last save: a line edited since has no cost to show.
    const savedAmounts = useMemo(() => new Map((prep === null ? [] : draftFromPrep(prep).lines).map(line => [line.key, line.amount])), [prep]);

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
        // The pinned footer covers the bottom of the scroll area, so a focused figure keeps clear of it.
        <Box data-testid="menu-prep-form" sx={{ "& input": { scrollMarginBottom: "96px" } }}>
            <Box ref={alerts}>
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
            </Box>

            {nameShown && (
                <Box sx={{ mb: 2 }} data-testid="menu-prep-name-fields">
                    <TextField
                        label={t("prep.name")}
                        value={draft.name}
                        onChange={event => form.setName(event.target.value)}
                        error={nameInvalid}
                        helperText={nameText ?? undefined}
                        fullWidth
                        InputLabelProps={{ shrink: true }}
                        InputProps={form.stored ? { endAdornment: <InfoHint text={t("prep.renameWarning")} label={t("prep.name")} /> } : undefined}
                        sx={{ mb: 1.5, ...ROUNDED_FIELD_SX }}
                        inputProps={{ "data-testid": "menu-prep-name" }}
                    />
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                            {t("prep.unit")}
                        </Typography>
                        <AdminSegmentedControl
                            ariaLabel={t("prep.unit")}
                            value={draft.unit}
                            onChange={form.setUnit}
                            disabled={form.stored}
                            options={MEASURE_UNITS.map(unit => ({ value: unit, label: unitText(unit), testId: `menu-prep-unit-option-${unit}` }))}
                        />
                        {form.stored && (
                            <Box sx={{ display: "flex" }} data-testid="menu-prep-unit-fixed">
                                <InfoHint text={t("prep.unitFixed")} label={t("prep.unit")} />
                            </Box>
                        )}
                    </Box>
                </Box>
            )}

            <Box
                sx={{
                    ...LIST_SX,
                    borderColor: { xs: ADMIN_HAIRLINE, sm: "transparent" },
                    display: "grid",
                    // On a PC the figure stands in the column of the ingredients' figures.
                    gridTemplateColumns: { xs: "minmax(0, 1fr) 104px", sm: "minmax(0, 1fr) 120px 100px 40px" },
                    columnGap: 1,
                    alignItems: "center",
                    paddingBlock: 1,
                    paddingInline: { xs: "14px", sm: "14px 6px" },
                    mb: { xs: 2, sm: 1 },
                }}
            >
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>{t("prep.batchYield")}</Typography>
                <FigureBox unitText={unitName} invalid={yieldText !== null}>
                    <InputBase
                        value={draft.batchYield}
                        onChange={event => form.setBatchYield(event.target.value)}
                        placeholder="—"
                        sx={{ flex: 1, minWidth: 0, "& input": FIGURE_SX }}
                        inputProps={{
                            "aria-label": `${t("prep.batchYield")} (${unitName})`,
                            "aria-invalid": yieldText !== null ? true : undefined,
                            inputMode: "decimal",
                            "data-testid": "menu-prep-yield",
                        }}
                    />
                </FigureBox>
                {yieldText !== null && (
                    <Typography variant="caption" color="error" component="p" data-testid="menu-prep-yield-error" sx={{ gridColumn: "1 / -1" }}>
                        {yieldText}
                    </Typography>
                )}
            </Box>

            {inventory.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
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
            <Typography sx={{ display: { xs: "block", sm: "none" }, fontSize: "0.8125rem", fontWeight: 700, textTransform: "uppercase", color: ADMIN_TEXT_MUTED, mb: 0.75 }}>
                {t("prep.lines")}
            </Typography>
            <Box sx={LIST_SX}>
                <Box data-testid="menu-prep-lines">
                    {draft.lines.map(line => (
                        <LineRow
                            key={line.key}
                            line={line}
                            cost={savedAmounts.get(line.key) === line.amount ? line.lineCost : null}
                            error={attempted ? errors.lines.get(line.key) : undefined}
                            disabled={form.submitting}
                            onCommit={form.commitAmount}
                            onRemove={form.removeLineByKey}
                        />
                    ))}
                </Box>
                {adding ? (
                    <Autocomplete<LineOption, false, false, false>
                        options={options}
                        value={null}
                        // The picker keeps nothing: choosing adds a line and the button comes back for the next one.
                        openOnFocus
                        autoHighlight
                        disabled={form.submitting}
                        loading={(inventory.loading && inventory.products.length === 0) || (store.status === "loading" && ingredients.length === 0)}
                        noOptionsText={t("prep.noOptions")}
                        groupBy={option => (option.kind === "product" ? t("prep.products") : t("prep.components"))}
                        getOptionLabel={option => option.name}
                        getOptionDisabled={option => option.unit === null}
                        onChange={(_, option) => {
                            if (option === null || option.unit === null) return;
                            setAdding(false);
                            if (option.kind === "product") form.addProduct({ id: option.id, name: option.name, unit: option.unit });
                            else form.addComponent({ id: option.id, name: option.name, unit: option.unit });
                        }}
                        onBlur={() => setAdding(false)}
                        onClose={(_, reason) => {
                            if (reason === "escape") setAdding(false);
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
                                autoFocus
                                placeholder={t("prep.addLine")}
                                sx={ROUNDED_SMALL_FIELD_SX}
                                inputProps={{ ...params.inputProps, "aria-label": t("prep.addLine"), "data-testid": "menu-prep-add-line" }}
                            />
                        )}
                        sx={{ px: 1, py: 1 }}
                    />
                ) : (
                    <ButtonBase
                        onClick={() => setAdding(true)}
                        disabled={form.submitting}
                        data-testid="menu-prep-add"
                        sx={{ width: "100%", minHeight: 56, justifyContent: "flex-start", gap: 0.5, paddingInline: "14px", color: BRAND_RED, fontSize: "1rem", fontWeight: 700 }}
                    >
                        <AddRoundedIcon fontSize="small" />
                        {t("prep.addLine")}
                    </ButtonBase>
                )}
            </Box>
            {attempted && errors.noLines && (
                <Typography variant="caption" color="error" sx={{ display: "block", mt: 1 }} data-testid="menu-prep-no-lines">
                    {t("prep.linesRequired")}
                </Typography>
            )}

            {form.warnings.length > 0 && (
                <Alert severity="warning" sx={{ mt: 2 }} data-testid="menu-prep-warnings">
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

            <SheetFooter
                testId="menu-prep-footer"
                summary={prep !== null && <CostSummary prep={prep} stale={form.dirty} />}
            >
                <Button
                    variant="contained"
                    disableElevation
                    onClick={() => {
                        setSaveCount(count => count + 1);
                        void form.submit();
                    }}
                    disabled={form.submitting}
                    startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={{ ...ADMIN_PRIMARY_BUTTON_SX, minHeight: 44 }}
                    data-testid="menu-prep-save"
                >
                    {form.stored ? t("prep.save") : t("prep.create")}
                </Button>
            </SheetFooter>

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
