import * as React from "react";
import { memo, useEffect, useMemo, useState } from "react";
import { Alert, Autocomplete, Box, Button, ButtonBase, IconButton, Popover, TextField, Typography, createFilterOptions } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import { useTranslation } from "react-i18next";
import { DecimalCellInput } from "../../../../../shared/components/DecimalCellInput";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import { AdminSwitchRow } from "../../../_shared/components/AdminSwitch";
import { DragHandle, SORTABLE_ROW_SX } from "../../../_shared/components/DragHandle";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import {
    ADMIN_CARD_SX,
    ADMIN_CONTROL_HOVER,
    ADMIN_CONTROL_OFF,
    ADMIN_HAIRLINE,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import { normalizeProductName } from "../../../_shared/utils/productName";
import { useIngredientStore } from "../../context/IngredientStoreContext";
import type { IngredientTO, ItemSize } from "../../types";
import { sizeLabelKey, unitLabelKey } from "../../utils/menuLabels";
import { RECIPE_AMOUNT_DECIMALS, cleanName } from "../../utils/menuRules";
import type { CategoryRule, SizeKey } from "../../utils/menuRules";
import { amountProblem } from "../../utils/recipeDraft";
import type { RecipeDraft, RecipeRow, RecipeRowError } from "../../utils/recipeDraft";
import { SMALL_STANDARD_INPUT_CENTRED_SX } from "../menuFieldSx";

/** `card`: titled, one card among the item editor's others. `page`: the recipe screen, whose top bar is the title. */
type RecipeGridVariant = "card" | "page";

interface RecipeGridProps {
    /** Default `card`. */
    variant?: RecipeGridVariant;
    recipe: RecipeDraft;
    /** The size columns, in the order of the item's size rows. */
    sizeKeys: readonly SizeKey[];
    rule: Pick<CategoryRule, "hasRecipe" | "removableShown" | "builtIn">;
    errors: ReadonlyMap<number, RecipeRowError>;
    /** Save was pressed: from then on a row's problem shows. */
    showErrors: boolean;
    disabled: boolean;
    onAdd: (ingredient: IngredientTO) => void;
    /** A name no ingredient has was typed and its creation asked for. Absent: the picker offers no creation. */
    onCreate?: (typedName: string) => void;
    onRemove: (componentId: number) => void;
    /** Every row's id in the wanted order, once per finished move. */
    onReorder: (componentIds: number[]) => void;
    onCommitAmount: (componentId: number, key: SizeKey, raw: string) => void;
    onShown: (componentId: number, shown: boolean) => void;
    onRemovable: (componentId: number, removable: boolean) => void;
}

function itemSizeOf(key: SizeKey): ItemSize {
    return key === "single" ? null : key;
}

// Where the rows become table rows under one header. The editor's left column is only 444-644 px wide from `md` up, so
// its card waits for `lg`; the recipe screen has the whole width.
type WideFrom = "md" | "lg";
const WIDE_FROM = { card: "lg", page: "md" } satisfies Record<RecipeGridVariant, WideFrom>;

const MORE_COLUMN = "40px";
const SIDE_PADDING = 1.75;
/** The drag grip before each row; the header keeps the same width free so its columns stay over the figures. */
const GRIP_WIDTH = 34;

// Outside the component so the sortable list gets the same function on every render.
const getComponentId = (row: RecipeRow): number => row.componentId;

/** One amount fits beside the name at any width; several go under it until the layout is wide. */
function isInline(sizeCount: number): boolean {
    return sizeCount === 1;
}

function inlineColumns(): string {
    return `minmax(0, 1fr) 120px ${MORE_COLUMN}`;
}

/** The name, an amount per size, the marks (where the category has them) and the "more" button. */
function wideColumns(sizeCount: number, showFlags: boolean): string {
    return `minmax(110px, 1fr) repeat(${sizeCount}, minmax(88px, 112px))${showFlags ? " 112px" : ""} ${MORE_COLUMN}`;
}

const AMOUNT_BOX_SX = {
    display: "flex",
    alignItems: "center",
    gap: 0.5,
    minWidth: 0,
    height: 44,
    px: 1.25,
    boxSizing: "border-box",
    border: `1px solid ${ADMIN_CONTROL_OFF}`,
    borderRadius: 3,
    bgcolor: "#fff",
    cursor: "text",
    "&:focus-within": { borderColor: BRAND_RED },
} satisfies SxProps<Theme>;

// The box around the cell draws the outline, so the cell's own underline goes. DecimalCellInput spreads its `sx` into
// an object, so this is one plain object and not a list of styles.
const AMOUNT_INPUT_SX = {
    ...SMALL_STANDARD_INPUT_CENTRED_SX,
    flex: 1,
    minWidth: 0,
    "& input": { textAlign: "end", fontWeight: 700, fontVariantNumeric: "tabular-nums" },
    "& .MuiInput-underline:before, & .MuiInput-underline:after": { display: "none" },
} satisfies SxProps<Theme>;
const INVALID_AMOUNT_INPUT_SX = {
    ...AMOUNT_INPUT_SX,
    "& input": { ...AMOUNT_INPUT_SX["& input"], color: "error.main" },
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
    wideFrom: WideFrom;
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
        previous.wideFrom === next.wideFrom &&
        previous.disabled === next.disabled &&
        sameKeys(previous.sizeKeys, next.sizeKeys) &&
        sameError(previous.error, next.error) &&
        previous.onCommitAmount === next.onCommitAmount &&
        previous.onShown === next.onShown &&
        previous.onRemovable === next.onRemovable &&
        previous.onRemove === next.onRemove
    );
}

interface RecipeRowMenuProps extends Pick<RecipeRowViewProps, "row" | "showFlags" | "disabled" | "onShown" | "onRemovable" | "onRemove"> {
    wideFrom: WideFrom;
    /** The row's column of the wide layout. */
    column: number;
}

/** The row's "⋯": what customers may do with the ingredient, and its removal. Holds its own state, so opening it renders no cell. */
function RecipeRowMenu({ row, showFlags, disabled, wideFrom, column, onShown, onRemovable, onRemove }: RecipeRowMenuProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const label = t("recipe.moreLabel", { name: row.name });
    return (
        <>
            <IconButton
                onClick={event => setAnchor(event.currentTarget)}
                aria-label={label}
                aria-haspopup="dialog"
                aria-expanded={anchor !== null}
                data-testid={`menu-recipe-more-${row.componentId}`}
                sx={{ width: 40, height: 40, gridColumn: { xs: "-2 / -1", [wideFrom]: column }, gridRow: 1, color: ADMIN_TEXT_MUTED }}
            >
                <MoreHorizRoundedIcon />
            </IconButton>
            <Popover
                open={anchor !== null}
                anchorEl={anchor}
                onClose={() => setAnchor(null)}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                transformOrigin={{ vertical: "top", horizontal: "right" }}
                sx={{ zIndex: SHEET_Z_INDEX + 10 }}
                slotProps={{
                    paper: {
                        role: "dialog",
                        "aria-label": label,
                        sx: { width: 280, borderRadius: 4, border: `1px solid ${ADMIN_HAIRLINE}`, py: 0.5, "& label": { border: 0 } },
                    },
                }}
                data-testid={`menu-recipe-menu-${row.componentId}`}
            >
                {showFlags && (
                    <>
                        <AdminSwitchRow
                            label={t("recipe.mayRemove")}
                            ariaLabel={t("recipe.mayRemoveLabel", { name: row.name })}
                            checked={row.deletable}
                            // The server refuses a removable line that customers cannot see.
                            disabled={disabled || !row.showToCustomer}
                            onChange={checked => onRemovable(row.componentId, checked)}
                            testId={`menu-recipe-removable-${row.componentId}`}
                        />
                        <AdminSwitchRow
                            label={t("recipe.shown")}
                            ariaLabel={t("recipe.shownLabel", { name: row.name })}
                            checked={row.showToCustomer}
                            disabled={disabled}
                            onChange={checked => onShown(row.componentId, checked)}
                            testId={`menu-recipe-shown-${row.componentId}`}
                        />
                    </>
                )}
                <ButtonBase
                    onClick={() => onRemove(row.componentId)}
                    disabled={disabled}
                    data-testid={`menu-recipe-remove-${row.componentId}`}
                    sx={{
                        width: "100%",
                        minHeight: 48,
                        px: 2,
                        justifyContent: "flex-start",
                        fontWeight: 600,
                        fontSize: "0.95rem",
                        color: "error.main",
                        "&.Mui-disabled": { opacity: 0.45 },
                    }}
                >
                    {t("recipe.remove")}
                </ButtonBase>
            </Popover>
        </>
    );
}

function RecipeRowViewInner({ row, sizeKeys, showFlags, wideFrom, error, disabled, onCommitAmount, onShown, onRemovable, onRemove }: RecipeRowViewProps): React.JSX.Element {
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

    // A hidden ingredient is never removable, so a row carries one mark at most.
    let mark: string | null = null;
    if (showFlags && !row.showToCustomer) mark = t("recipe.markHidden");
    else if (showFlags && row.deletable) mark = t("recipe.markRemovable");
    const inline = isInline(sizeKeys.length);

    return (
        <Box
            data-testid={`menu-recipe-row-${row.componentId}`}
            sx={{
                display: "grid",
                gridTemplateColumns: inline
                    ? inlineColumns()
                    : { xs: `minmax(0, 1fr) ${MORE_COLUMN}`, [wideFrom]: wideColumns(sizeKeys.length, showFlags) },
                columnGap: 1,
                rowGap: 0.5,
                alignItems: "center",
                px: SIDE_PADDING,
                pl: 0.25,
                py: 1,
                flexGrow: 1,
                minWidth: 0,
            }}
        >
            <Box
                sx={{
                    display: inline ? "flex" : { xs: "flex", [wideFrom]: "contents" },
                    flexWrap: "wrap",
                    alignItems: "baseline",
                    columnGap: 0.75,
                    minWidth: 0,
                    gridColumn: 1,
                    gridRow: 1,
                }}
            >
                <Box sx={{ minWidth: 0, gridColumn: 1, gridRow: 1 }}>
                    <Typography sx={{ fontWeight: 700, lineHeight: 1.25, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>{row.name}</Typography>
                    {row.label !== null && row.label !== row.name && (
                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", overflowWrap: "anywhere" }}>
                            {row.label}
                        </Typography>
                    )}
                </Box>
                {mark !== null && (
                    <Typography
                        component="span"
                        data-testid={`menu-recipe-mark-${row.componentId}`}
                        sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED, gridColumn: sizeKeys.length + 2, gridRow: 1 }}
                    >
                        {mark}
                    </Typography>
                )}
            </Box>

            <Box
                sx={{
                    display: inline ? "contents" : { xs: "grid", [wideFrom]: "contents" },
                    gridTemplateColumns: `repeat(${sizeKeys.length}, minmax(0, 1fr))`,
                    gap: 1,
                    gridColumn: "1 / -1",
                    gridRow: 2,
                }}
            >
                {sizeKeys.map((key, index) => {
                    const sizeName = t(sizeLabelKey(itemSizeOf(key)));
                    const invalid = error !== undefined && (error.empty || error.invalid.includes(key));
                    return (
                        <Box
                            key={key}
                            // A label, so a tap on the unit or the box's edge lands in the figure.
                            component="label"
                            sx={{
                                ...AMOUNT_BOX_SX,
                                ...(invalid ? { borderColor: "error.main" } : {}),
                                gridColumn: inline ? 2 : { xs: "auto", [wideFrom]: index + 2 },
                                gridRow: inline ? 1 : { xs: "auto", [wideFrom]: 1 },
                            }}
                        >
                            <DecimalCellInput
                                value={row.amounts[key] ?? ""}
                                onCommit={raw => onCommitAmount(row.componentId, key, raw)}
                                placeholder="—"
                                sx={invalid ? INVALID_AMOUNT_INPUT_SX : AMOUNT_INPUT_SX}
                                inputProps={{
                                    "aria-label": t("recipe.amountLabel", { name: row.name, size: sizeName }),
                                    "aria-invalid": invalid ? true : undefined,
                                    disabled,
                                    "data-testid": `menu-recipe-amount-${row.componentId}-${key}`,
                                }}
                            />
                            <Typography component="span" sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED }}>
                                {unitText}
                            </Typography>
                        </Box>
                    );
                })}
            </Box>

            <RecipeRowMenu
                row={row}
                showFlags={showFlags}
                disabled={disabled}
                wideFrom={wideFrom}
                column={inline ? 3 : sizeKeys.length + (showFlags ? 3 : 2)}
                onShown={onShown}
                onRemovable={onRemovable}
                onRemove={onRemove}
            />

            {problems.size > 0 && (
                <Typography
                    variant="caption"
                    color="error"
                    data-testid={`menu-recipe-row-error-${row.componentId}`}
                    sx={{ gridColumn: "1 / -1" }}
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

// The list's last row: it reads as "+ Add ingredient" and becomes the search box where it stands.
const PICKER_FIELD_SX = {
    p: 1,
    "& .MuiInputBase-root": { minHeight: 48, px: 1.5, border: "1px solid transparent", borderRadius: 999 },
    "& .MuiInputBase-root.Mui-focused": { borderColor: ADMIN_HAIRLINE, bgcolor: ADMIN_CONTROL_HOVER },
    "& .MuiInput-underline:before, & .MuiInput-underline:after": { display: "none" },
    "& input::placeholder": { color: BRAND_RED, fontWeight: 700, opacity: 1 },
    "& input:disabled::placeholder": { color: ADMIN_TEXT_MUTED },
} satisfies SxProps<Theme>;

const PICKER_LIST_SX = {
    borderRadius: 4,
    my: 0.75,
    border: `1px solid ${ADMIN_HAIRLINE}`,
    boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
    "& .MuiAutocomplete-listbox": { p: 1 },
    "& .MuiAutocomplete-option": { borderRadius: 3 },
} satisfies SxProps<Theme>;

interface IngredientPickerProps {
    /** Every ingredient there is, so a typed name is only offered for creation when it is really new. */
    all: readonly IngredientTO[];
    /** The ones not in the recipe yet. */
    available: readonly IngredientTO[];
    loading: boolean;
    disabled: boolean;
    onAdd: (ingredient: IngredientTO) => void;
    onCreate?: (typedName: string) => void;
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
            forcePopupIcon={false}
            autoHighlight
            disabled={disabled}
            loading={loading}
            noOptionsText={cleanName(input) === "" ? t("recipe.noOptions") : t("recipe.noMatch")}
            getOptionLabel={option => (option.kind === "create" ? t("recipe.create", { name: option.name }) : ingredientText(option.ingredient))}
            filterOptions={(candidates, state) => {
                const matching = filterPickerOptions(candidates, state);
                const typed = cleanName(state.inputValue);
                if (onCreate === undefined || typed === "") return matching;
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
                onCreate?.(option.name);
            }}
            // A picker inside the full-screen editor renders its list in a popper that defaults to the editor's own level.
            slotProps={{ popper: { sx: { zIndex: SHEET_Z_INDEX + 10 } }, paper: { sx: PICKER_LIST_SX } }}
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
                    variant="standard"
                    placeholder={`+ ${t("recipe.add")}`}
                    sx={PICKER_FIELD_SX}
                    inputProps={{ ...params.inputProps, "aria-label": t("recipe.add"), "data-testid": "menu-recipe-add" }}
                />
            )}
        />
    );
}

/** Why the rows of a category without removal have no customer switches; undefined for one that has them. */
export function useRecipeFlagsInfo(rule: RecipeGridProps["rule"]): string | undefined {
    const { t } = useTranslation("menuAdmin");
    if (!rule.hasRecipe || rule.removableShown) return undefined;
    // The built-in wording explains Sides, Sauces and Beverages (one-tap adds); a custom category is the owner's choice.
    return rule.builtIn ? t("recipe.flagsHidden") : t("recipe.flagsHiddenCustom");
}

/**
 * The recipe of an item: one block per ingredient with an amount per size, and behind its "⋯" the item's switches for
 * whether customers may remove the ingredient and whether they see it (for the categories whose customers can), and its
 * removal. An empty amount means that size does not use the ingredient. Keystrokes live in each amount cell and reach
 * the draft on blur, and the rows are memoized, so editing one never renders the others.
 */
export function RecipeGrid({
    variant = "card",
    recipe,
    sizeKeys,
    rule,
    errors,
    showErrors,
    disabled,
    onAdd,
    onCreate,
    onRemove,
    onReorder,
    onCommitAmount,
    onShown,
    onRemovable,
}: RecipeGridProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const store = useIngredientStore();
    const { ensureLoaded, ingredients } = store;
    const flagsInfo = useRecipeFlagsInfo(rule);
    const order = useSortableList({ items: recipe.rows, getId: getComponentId, onReorder, disabled });

    useEffect(() => {
        if (rule.hasRecipe) ensureLoaded();
    }, [rule.hasRecipe, ensureLoaded]);

    const available = useMemo(() => {
        const used = new Set(recipe.rows.map(row => row.componentId));
        return ingredients.filter(ingredient => !used.has(ingredient.id));
    }, [ingredients, recipe.rows]);

    if (!rule.hasRecipe) {
        return (
            <FoldableCard title={t("recipe.title")} info={t("recipe.comboNote")} testId="menu-recipe">
                {null}
            </FoldableCard>
        );
    }

    const showFlags = rule.removableShown;
    const wideFrom = WIDE_FROM[variant];
    const inline = isInline(sizeKeys.length);
    const list = (
        <>
            <Box
                data-testid="menu-recipe-header"
                sx={{
                    position: "sticky",
                    // Under ManagementTopBar, which is sticky in the same scroller.
                    top: { xs: 56, sm: 64 },
                    zIndex: 1,
                    display: "grid",
                    gridTemplateColumns: inline
                        ? inlineColumns()
                        : { xs: `repeat(${sizeKeys.length}, minmax(0, 1fr))`, [wideFrom]: wideColumns(sizeKeys.length, showFlags) },
                    columnGap: 1,
                    alignItems: "center",
                    minHeight: 38,
                    pr: SIDE_PADDING,
                    pl: `${GRIP_WIDTH + 2}px`,
                    bgcolor: ADMIN_CONTROL_HOVER,
                    borderBottom: `1px solid ${ADMIN_HAIRLINE}`,
                    ...(variant === "page" ? { borderRadius: "16px 16px 0 0" } : { borderTop: `1px solid ${ADMIN_HAIRLINE}` }),
                }}
            >
                <Typography
                    sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED, display: inline ? "block" : { xs: "none", [wideFrom]: "block" } }}
                >
                    {t("recipe.ingredient")}
                </Typography>
                {sizeKeys.map(key => (
                    <Typography key={key} sx={{ fontWeight: 700, color: ADMIN_TEXT, textAlign: "center" }}>
                        {t(sizeLabelKey(itemSizeOf(key)))}
                    </Typography>
                ))}
            </Box>

            {order.items.map(row => (
                <Box
                    key={row.componentId}
                    ref={order.rowRef(row.componentId)}
                    {...order.rowProps(row.componentId)}
                    sx={{ display: "flex", alignItems: "center", bgcolor: "#fff", borderBottom: `1px solid ${ADMIN_HAIRLINE}`, ...SORTABLE_ROW_SX }}
                >
                    <Box sx={{ width: GRIP_WIDTH, flex: "none", display: "grid", placeItems: "center" }}>
                        <DragHandle
                            {...order.handleProps(row.componentId)}
                            ariaLabel={t("common.dragHandle", { name: row.name })}
                            testId={`menu-recipe-handle-${row.componentId}`}
                        />
                    </Box>
                    <RecipeRowView
                        row={row}
                        sizeKeys={sizeKeys}
                        showFlags={showFlags}
                        wideFrom={wideFrom}
                        error={showErrors ? errors.get(row.componentId) : undefined}
                        disabled={disabled}
                        onCommitAmount={onCommitAmount}
                        onShown={onShown}
                        onRemovable={onRemovable}
                        onRemove={onRemove}
                    />
                </Box>
            ))}

            {store.status === "error" && store.error !== null && (
                <Alert
                    severity="error"
                    sx={{ m: 1.5, mb: 0 }}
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
        </>
    );

    if (variant === "page") {
        return (
            <Box data-testid="menu-recipe" sx={{ ...ADMIN_CARD_SX, p: 0 }}>
                {list}
            </Box>
        );
    }
    return (
        <FoldableCard title={t("recipe.title")} info={flagsInfo} testId="menu-recipe">
            {/* Edge to edge, so the card is the list's one container. */}
            <Box sx={{ mx: -2, mb: -2 }}>{list}</Box>
        </FoldableCard>
    );
}
