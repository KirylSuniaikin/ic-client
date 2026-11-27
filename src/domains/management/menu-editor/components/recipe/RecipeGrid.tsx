// Assumed: the wide row layout starts at `lg` (the editor's left column is only 444-644 px wide from `md` up); the test ids of the switches and the bin are not named in the spec.
import * as React from "react";
import { memo, useEffect, useMemo, useState } from "react";
import { Alert, Autocomplete, Box, Button, IconButton, Switch, TextField, Typography, createFilterOptions } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { useTranslation } from "react-i18next";
import { DecimalCellInput } from "../../../../../shared/components/DecimalCellInput";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { BRAND_SWITCH_SX, ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { normalizeProductName } from "../../../_shared/utils/productName";
import { useIngredientStore } from "../../context/IngredientStoreContext";
import type { IngredientTO, ItemSize } from "../../types";
import { sizeLabelKey, unitLabelKey } from "../../utils/menuLabels";
import { RECIPE_AMOUNT_DECIMALS, cleanName } from "../../utils/menuRules";
import type { CategoryRule, SizeKey } from "../../utils/menuRules";
import { amountProblem } from "../../utils/recipeDraft";
import type { RecipeDraft, RecipeRow, RecipeRowError } from "../../utils/recipeDraft";

interface RecipeGridProps {
    recipe: RecipeDraft;
    /** The size columns, in the order of the item's size rows. */
    sizeKeys: readonly SizeKey[];
    rule: CategoryRule;
    errors: ReadonlyMap<number, RecipeRowError>;
    /** Save was pressed: from then on a row's problem shows. */
    showErrors: boolean;
    disabled: boolean;
    onAdd: (ingredient: IngredientTO) => void;
    /** The owner typed a name no ingredient has and asked to create it. */
    onCreate: (typedName: string) => void;
    onRemove: (componentId: number) => void;
    onCommitAmount: (componentId: number, key: SizeKey, raw: string) => void;
    onShown: (componentId: number, shown: boolean) => void;
    onRemovable: (componentId: number, removable: boolean) => void;
}

function itemSizeOf(key: SizeKey): ItemSize {
    return key === "single" ? null : key;
}

// From `lg` the rows line up in columns under one header. Below it (a phone, but also the narrow column of a
// tablet) each row reflows into a small card: the name on top, the amounts in a row, the switches below. It is one
// markup: the groups of cells are `display: contents` in the wide layout and flex rows in the narrow one.
const WIDE = "lg";

// The narrowest the wide layout gets is a pizza with its switches in the editor's left column (644 px of card): 110 for
// the name, 90 for each of three amounts (the cell and its unit), 72 and 56 for the switches and 36 for the bin, with
// the gaps between them.
function columnsFor(sizeCount: number, showFlags: boolean): string {
    return `minmax(110px, 1.4fr) repeat(${sizeCount}, minmax(90px, 1fr))${showFlags ? " 72px 56px" : ""} 36px`;
}

/** A caption that exists only on the narrow layout and is painted by CSS, so the wide layout's header is the one text the DOM holds. */
const NARROW_CAPTION_SX = {
    display: { xs: "block", [WIDE]: "none" },
    color: ADMIN_TEXT_MUTED,
    fontSize: "0.75rem",
    "&::before": { content: "attr(data-caption)" },
} satisfies SxProps<Theme>;

const AMOUNT_WIDTH = 64;
const AMOUNT_INPUT_SX = { "& input": { textAlign: "right" } } satisfies SxProps<Theme>;
// DecimalCellInput spreads its `sx` into an object, so this is one plain object and not a list of styles.
const INVALID_AMOUNT_INPUT_SX = {
    "& input": { textAlign: "right", color: "error.main" },
    "& .MuiInput-underline:before": { borderBottomColor: "error.main" },
    "& .MuiInput-underline:after": { borderBottomColor: "error.main" },
} satisfies SxProps<Theme>;

function sameKeys(first: readonly SizeKey[], second: readonly SizeKey[]): boolean {
    return first.length === second.length && first.every((key, index) => key === second[index]);
}

function sameError(first: RecipeRowError | undefined, second: RecipeRowError | undefined): boolean {
    if (first === second) return true;
    if (first === undefined || second === undefined) return false;
    return first.empty === second.empty && sameKeys(first.invalid, second.invalid);
}

interface RecipeRowViewProps {
    row: RecipeRow;
    sizeKeys: readonly SizeKey[];
    showFlags: boolean;
    /** Set only while the row's problem is to be shown. */
    error: RecipeRowError | undefined;
    disabled: boolean;
    onCommitAmount: (componentId: number, key: SizeKey, raw: string) => void;
    onShown: (componentId: number, shown: boolean) => void;
    onRemovable: (componentId: number, removable: boolean) => void;
    onRemove: (componentId: number) => void;
}

// A row's error is a fresh object every time the draft is checked, so it is compared by what it says. Together with the
// stable callbacks, this is what keeps an edit to one row from rendering the others.
function sameRowProps(previous: RecipeRowViewProps, next: RecipeRowViewProps): boolean {
    return (
        previous.row === next.row &&
        previous.showFlags === next.showFlags &&
        previous.disabled === next.disabled &&
        sameKeys(previous.sizeKeys, next.sizeKeys) &&
        sameError(previous.error, next.error) &&
        previous.onCommitAmount === next.onCommitAmount &&
        previous.onShown === next.onShown &&
        previous.onRemovable === next.onRemovable &&
        previous.onRemove === next.onRemove
    );
}

function RecipeRowViewInner({ row, sizeKeys, showFlags, error, disabled, onCommitAmount, onShown, onRemovable, onRemove }: RecipeRowViewProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const unitKey = unitLabelKey(row.unit);
    const unitText = unitKey === null ? row.unit : t(unitKey);

    // The row's problem in words: nothing entered at all, or what is wrong with the figures that were.
    const problems = new Set<string>();
    if (error !== undefined) {
        if (error.empty) problems.add(t("recipe.rowEmpty"));
        for (const key of error.invalid) {
            const problem = amountProblem(row.amounts[key] ?? "");
            if (problem !== null) problems.add(t(`validation.${problem}`, { decimals: RECIPE_AMOUNT_DECIMALS }));
        }
    }

    // A variable, not an inline literal: the typed slot has no index signature, so a literal would refuse data-testid.
    const removableInput = {
        role: "switch",
        "aria-label": t("recipe.mayRemoveLabel", { name: row.name }),
        "data-testid": `menu-recipe-removable-${row.componentId}`,
    };
    const shownInput = {
        role: "switch",
        "aria-label": t("recipe.shownLabel", { name: row.name }),
        "data-testid": `menu-recipe-shown-${row.componentId}`,
    };

    return (
        <Box
            data-testid={`menu-recipe-row-${row.componentId}`}
            sx={{
                display: "grid",
                gridTemplateColumns: { xs: "minmax(0, 1fr) auto", [WIDE]: columnsFor(sizeKeys.length, showFlags) },
                columnGap: 1,
                rowGap: 1,
                alignItems: "center",
                border: { xs: `1px solid ${ADMIN_HAIRLINE}`, [WIDE]: "none" },
                borderBottom: { [WIDE]: `1px solid ${ADMIN_HAIRLINE}` },
                borderRadius: { xs: 3, [WIDE]: 0 },
                p: { xs: 1.25, [WIDE]: 0.5 },
            }}
        >
            <Box sx={{ minWidth: 0, gridColumn: { xs: 1, [WIDE]: "auto" }, gridRow: { xs: 1, [WIDE]: "auto" } }}>
                <Typography sx={{ fontWeight: 600, color: ADMIN_TEXT, wordBreak: "break-word" }}>{row.name}</Typography>
                {row.label !== null && row.label !== row.name && (
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", wordBreak: "break-word" }}>
                        {row.label}
                    </Typography>
                )}
            </Box>

            <Box
                sx={{
                    display: { xs: "flex", [WIDE]: "contents" },
                    flexWrap: "wrap",
                    gap: 2,
                    gridColumn: { xs: "1 / -1" },
                    gridRow: { xs: 2 },
                }}
            >
                {sizeKeys.map(key => {
                    const sizeName = t(sizeLabelKey(itemSizeOf(key)));
                    const invalid = error !== undefined && (error.empty || error.invalid.includes(key));
                    return (
                        <Box key={key} sx={{ display: "flex", flexDirection: { xs: "column", [WIDE]: "row" }, alignItems: { xs: "flex-start", [WIDE]: "baseline" }, gap: 0.25 }}>
                            <Typography component="span" data-caption={sizeName} sx={NARROW_CAPTION_SX} />
                            <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.5 }}>
                                <DecimalCellInput
                                    value={row.amounts[key] ?? ""}
                                    onCommit={raw => onCommitAmount(row.componentId, key, raw)}
                                    placeholder="—"
                                    width={AMOUNT_WIDTH}
                                    sx={invalid ? INVALID_AMOUNT_INPUT_SX : AMOUNT_INPUT_SX}
                                    inputProps={{
                                        "aria-label": t("recipe.amountLabel", { name: row.name, size: sizeName }),
                                        "aria-invalid": invalid ? true : undefined,
                                        disabled,
                                        "data-testid": `menu-recipe-amount-${row.componentId}-${key}`,
                                    }}
                                />
                                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>
                                    {unitText}
                                </Typography>
                            </Box>
                        </Box>
                    );
                })}
            </Box>

            {showFlags && (
                <Box
                    sx={{
                        display: { xs: "flex", [WIDE]: "contents" },
                        flexWrap: "wrap",
                        columnGap: 3,
                        gridColumn: { xs: "1 / -1" },
                        gridRow: { xs: 3 },
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, justifySelf: { [WIDE]: "center" } }}>
                        <Typography component="span" data-caption={t("recipe.mayRemove")} sx={NARROW_CAPTION_SX} />
                        <Switch
                            size="small"
                            checked={row.deletable}
                            // The server refuses a removable line that customers cannot see.
                            disabled={disabled || !row.showToCustomer}
                            onChange={(_, checked) => onRemovable(row.componentId, checked)}
                            // Passing slotProps.input replaces MUI's own role="switch", so it is restated.
                            slotProps={{ input: removableInput }}
                            sx={BRAND_SWITCH_SX}
                        />
                    </Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, justifySelf: { [WIDE]: "center" } }}>
                        <Typography component="span" data-caption={t("recipe.shown")} sx={NARROW_CAPTION_SX} />
                        <Switch
                            size="small"
                            checked={row.showToCustomer}
                            disabled={disabled}
                            onChange={(_, checked) => onShown(row.componentId, checked)}
                            slotProps={{ input: shownInput }}
                            sx={BRAND_SWITCH_SX}
                        />
                    </Box>
                </Box>
            )}

            <IconButton
                size="small"
                onClick={() => onRemove(row.componentId)}
                disabled={disabled}
                aria-label={t("recipe.removeLabel", { name: row.name })}
                data-testid={`menu-recipe-remove-${row.componentId}`}
                sx={{ gridColumn: { xs: 2, [WIDE]: "auto" }, gridRow: { xs: 1, [WIDE]: "auto" }, justifySelf: "end" }}
            >
                <DeleteOutlineRoundedIcon fontSize="small" />
            </IconButton>

            {problems.size > 0 && (
                <Typography
                    variant="caption"
                    color="error"
                    data-testid={`menu-recipe-row-error-${row.componentId}`}
                    sx={{ gridColumn: "1 / -1", gridRow: { xs: 4, [WIDE]: "auto" } }}
                >
                    {[...problems].join(" ")}
                </Typography>
            )}
        </Box>
    );
}

const RecipeRowView = memo(RecipeRowViewInner, sameRowProps);

/** What the ingredient picker offers: an ingredient to add, or the creation of the one just typed. */
type PickerOption = { kind: "ingredient"; ingredient: IngredientTO } | { kind: "create"; name: string };

const filterPickerOptions = createFilterOptions<PickerOption>({ trim: true });

/** The ingredient's name, and its customer label after a dot when that says something else. */
function ingredientText(ingredient: IngredientTO): string {
    return ingredient.label !== null && ingredient.label !== ingredient.name ? `${ingredient.name} · ${ingredient.label}` : ingredient.name;
}

interface IngredientPickerProps {
    /** Every ingredient there is, so a typed name is only offered for creation when it is really new. */
    all: readonly IngredientTO[];
    /** The ones not in the recipe yet. */
    available: readonly IngredientTO[];
    loading: boolean;
    disabled: boolean;
    onAdd: (ingredient: IngredientTO) => void;
    onCreate: (typedName: string) => void;
}

function IngredientPicker({ all, available, loading, disabled, onAdd, onCreate }: IngredientPickerProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [input, setInput] = useState("");
    const options = useMemo(() => available.map((ingredient): PickerOption => ({ kind: "ingredient", ingredient })), [available]);

    return (
        <Autocomplete<PickerOption, false, false, false>
            options={options}
            // The picker keeps nothing: choosing adds a row, and the box is emptied for the next ingredient. Only what is
            // typed is kept; every other change of the box (choosing, leaving it, clearing it) would put a label in it.
            value={null}
            inputValue={input}
            onInputChange={(_, next, reason) => setInput(reason === "input" ? next : "")}
            openOnFocus
            autoHighlight
            disabled={disabled}
            loading={loading}
            noOptionsText={t("recipe.noOptions")}
            getOptionLabel={option => (option.kind === "create" ? t("recipe.create", { name: option.name }) : ingredientText(option.ingredient))}
            filterOptions={(candidates, state) => {
                const matching = filterPickerOptions(candidates, state);
                const typed = cleanName(state.inputValue);
                if (typed === "") return matching;
                // Offered only when no ingredient has this name at all (as the server counts a duplicate), not merely when the
                // fuzzy filter comes up empty: typing "mozzarella" must not offer a second Mozzarella.
                const typedKey = normalizeProductName(typed);
                const exists = all.some(ingredient => normalizeProductName(ingredient.name) === typedKey);
                return exists ? matching : [...matching, { kind: "create", name: typed }];
            }}
            onChange={(_, option) => {
                if (option === null) return;
                if (option.kind === "ingredient") {
                    onAdd(option.ingredient);
                    return;
                }
                // The sheet that opens returns focus to whatever held it, and with openOnFocus that would pop this list
                // open again over the sheet as it closes.
                if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                onCreate(option.name);
            }}
            // A picker inside the full-screen editor renders its list in a popper that defaults to the editor's own level.
            slotProps={{ popper: { sx: { zIndex: SHEET_Z_INDEX + 10 } } }}
            renderOption={(props, option) => {
                const { key, ...optionProps } = props;
                if (option.kind === "create") {
                    return (
                        <li key={key} {...optionProps}>
                            <Box component="span" sx={{ display: "flex", alignItems: "center", gap: 0.75, color: BRAND_RED, fontWeight: 700 }}>
                                <AddRoundedIcon fontSize="small" />
                                {t("recipe.create", { name: option.name })}
                            </Box>
                        </li>
                    );
                }
                return (
                    <li key={key} {...optionProps}>
                        {ingredientText(option.ingredient)}
                    </li>
                );
            }}
            renderInput={params => (
                <TextField
                    {...params}
                    size="small"
                    placeholder={t("recipe.add")}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ ...params.inputProps, "aria-label": t("recipe.add"), "data-testid": "menu-recipe-add" }}
                />
            )}
            sx={{ maxWidth: 420 }}
        />
    );
}

/**
 * The recipe of the item in the editor: one row per ingredient with an amount per size, and for the categories
 * whose customers can see them, the item's switches for whether customers may remove the ingredient and whether
 * they see it. An empty amount means that size does not use the ingredient. Keystrokes live in each amount cell
 * and reach the draft on blur, and the rows are memoized, so editing one never renders the others.
 */
export function RecipeGrid({
    recipe,
    sizeKeys,
    rule,
    errors,
    showErrors,
    disabled,
    onAdd,
    onCreate,
    onRemove,
    onCommitAmount,
    onShown,
    onRemovable,
}: RecipeGridProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const store = useIngredientStore();
    const { ensureLoaded, ingredients } = store;

    useEffect(() => {
        if (rule.hasRecipe) ensureLoaded();
    }, [rule.hasRecipe, ensureLoaded]);

    const available = useMemo(() => {
        const used = new Set(recipe.rows.map(row => row.componentId));
        return ingredients.filter(ingredient => !used.has(ingredient.id));
    }, [ingredients, recipe.rows]);

    if (!rule.hasRecipe) {
        return (
            <FoldableCard title={t("recipe.title")} testId="menu-recipe">
                <Alert severity="info" data-testid="menu-recipe-combo-note">
                    {t("recipe.comboNote")}
                </Alert>
            </FoldableCard>
        );
    }

    const showFlags = rule.removableShown;
    return (
        <FoldableCard title={t("recipe.title")} testId="menu-recipe">
            {!showFlags && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mb: 1 }} data-testid="menu-recipe-flags-hint">
                    {/* The built-in wording explains Sides, Sauces and Beverages (one-tap adds); a custom category is the owner's choice. */}
                    {rule.builtIn ? t("recipe.flagsHidden") : t("recipe.flagsHiddenCustom")}
                </Typography>
            )}

            <Box
                data-testid="menu-recipe-header"
                sx={{
                    display: { xs: "none", [WIDE]: "grid" },
                    gridTemplateColumns: columnsFor(sizeKeys.length, showFlags),
                    columnGap: 1,
                    alignItems: "end",
                    p: 0.5,
                    borderBottom: `1px solid ${ADMIN_HAIRLINE}`,
                }}
            >
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("recipe.ingredient")}</Typography>
                {sizeKeys.map(key => (
                    // As wide as the amount cell under it, so the label ends where the figures do.
                    <Typography key={key} variant="caption" sx={{ color: ADMIN_TEXT_MUTED, width: AMOUNT_WIDTH, textAlign: "right" }}>
                        {t(sizeLabelKey(itemSizeOf(key)))}
                    </Typography>
                ))}
                {showFlags && (
                    <>
                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "center" }}>{t("recipe.mayRemove")}</Typography>
                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "center" }}>{t("recipe.shown")}</Typography>
                    </>
                )}
                <span />
            </Box>

            <Box sx={{ display: "grid", gap: { xs: 1, [WIDE]: 0 }, mt: { xs: 0, [WIDE]: 0.5 }, mb: 1.5 }}>
                {recipe.rows.map(row => (
                    <RecipeRowView
                        key={row.componentId}
                        row={row}
                        sizeKeys={sizeKeys}
                        showFlags={showFlags}
                        error={showErrors ? errors.get(row.componentId) : undefined}
                        disabled={disabled}
                        onCommitAmount={onCommitAmount}
                        onShown={onShown}
                        onRemovable={onRemovable}
                        onRemove={onRemove}
                    />
                ))}
            </Box>

            {store.status === "error" && store.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-recipe-ingredients-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void store.reload()} data-testid="menu-recipe-ingredients-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("ingredients.loadFailed", { error: store.error })}
                </Alert>
            )}
            <IngredientPicker
                all={ingredients}
                available={available}
                loading={store.status === "loading" && ingredients.length === 0}
                disabled={disabled}
                onAdd={onAdd}
                onCreate={onCreate}
            />
        </FoldableCard>
    );
}
