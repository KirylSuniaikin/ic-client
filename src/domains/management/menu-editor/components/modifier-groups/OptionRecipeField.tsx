import * as React from "react";
import { Alert, Autocomplete, Box, Button, IconButton, TextField, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { useTranslation } from "react-i18next";
import { formatUnit } from "../../../../../shared/utils/unitFormat";
import { SHEET_MENU_PROPS } from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import type { UseModifierTargetsResult } from "../../hooks/useModifierTargets";
import type { ModifierPricing, ModifierTargetIngredientTO } from "../../modifierGroupTypes";
import type { ItemSize } from "../../types";
import { shownError } from "../../utils/addonDraft";
import { sizeLabelKey } from "../../utils/menuLabels";
import { RECIPE_AMOUNT_DECIMALS, sizeKey } from "../../utils/menuRules";
import { recipeSizes } from "../../utils/modifierOptionDraft";
import type { OptionRecipeLineDraft, RecipeAmountError, RecipeLineErrors } from "../../utils/modifierOptionDraft";
import { ROUNDED_SMALL_FIELD_SX } from "../menuFieldSx";

interface OptionRecipeFieldProps {
    recipe: readonly OptionRecipeLineDraft[];
    /** In the order of `recipe`. */
    errors: readonly RecipeLineErrors[];
    pricing: ModifierPricing;
    /** The ingredients to pick from (`GET /targets`); read when the picker is first opened. */
    targets: UseModifierTargetsResult;
    /** Save was pressed: from then on a missing amount shows too. */
    attempted: boolean;
    disabled: boolean;
    onAdd: (ingredient: ModifierTargetIngredientTO) => void;
    onAmount: (componentId: number, size: ItemSize, value: string) => void;
    onRemove: (componentId: number) => void;
}

/** What an option consumes: one line per ingredient with an amount per size of the group's pricing mode. */
export function OptionRecipeField({ recipe, errors, pricing, targets, attempted, disabled, onAdd, onAmount, onRemove }: OptionRecipeFieldProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const sizes = recipeSizes(pricing);
    const taken = new Set(recipe.map(line => line.componentId));
    const ingredients = (targets.targets?.ingredients ?? []).filter(ingredient => !taken.has(ingredient.id));

    const lineText = (lineErrors: RecipeLineErrors | undefined): string | undefined => {
        if (lineErrors === undefined) return undefined;
        if (lineErrors.duplicate) return t("modifierGroups.option.validation.recipeDuplicate");
        const shown = lineErrors.amounts.map((error: RecipeAmountError | null) => shownError(error, attempted)).filter(error => error !== null);
        if (shown.length === 0) return undefined;
        return shown.includes("required")
            ? t("modifierGroups.option.validation.recipeSizeNeeded")
            : t("modifierGroups.option.validation.recipeAmount", { decimals: RECIPE_AMOUNT_DECIMALS });
    };

    return (
        <Box data-testid="menu-modifier-option-recipe" sx={{ minWidth: 0 }}>
            {recipe.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mb: 1 }} data-testid="menu-modifier-option-recipe-empty">
                    {t("modifierGroups.option.recipeEmpty")}
                </Typography>
            )}
            <Box sx={{ display: "grid", gap: 0.75, mb: 1 }}>
                {recipe.map((line, index) => {
                    const lineErrors = errors[index];
                    const message = lineText(lineErrors);
                    return (
                        <Box
                            // The index too: a recipe read from the server can in principle repeat an ingredient.
                            key={`${line.componentId}-${index}`}
                            data-testid={`menu-modifier-option-recipe-line-${line.componentId}`}
                            sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.25, minWidth: 0 }}
                        >
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
                                <Typography sx={{ flexGrow: 1, minWidth: 0, fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>
                                    {line.componentName}
                                    <Typography component="span" variant="body2" sx={{ color: ADMIN_TEXT_MUTED, ml: 0.75 }}>
                                        {formatUnit(line.unit)}
                                    </Typography>
                                </Typography>
                                <IconButton
                                    size="small"
                                    disabled={disabled}
                                    aria-label={t("modifierGroups.option.recipeRemove", { name: line.componentName })}
                                    onClick={() => onRemove(line.componentId)}
                                    data-testid={`menu-modifier-option-recipe-remove-${line.componentId}`}
                                >
                                    <CloseRoundedIcon fontSize="small" />
                                </IconButton>
                            </Box>
                            <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${sizes.length}, minmax(0, 1fr))`, gap: 1, mt: 0.75 }}>
                                {sizes.map((size, sizeIndex) => {
                                    const key = sizeKey(size);
                                    const sizeName = size === null ? t("modifierGroups.option.priceSingle") : t(sizeLabelKey(size));
                                    const invalid = shownError(lineErrors?.amounts[sizeIndex] ?? null, attempted) !== null;
                                    return (
                                        <TextField
                                            key={key}
                                            size="small"
                                            label={sizeName}
                                            value={line.amounts.find(amount => amount.size === size)?.amount ?? ""}
                                            onChange={event => onAmount(line.componentId, size, event.target.value)}
                                            error={invalid}
                                            disabled={disabled}
                                            InputLabelProps={{ shrink: true }}
                                            sx={ROUNDED_SMALL_FIELD_SX}
                                            inputProps={{
                                                inputMode: "decimal",
                                                "aria-label": t("modifierGroups.option.recipeAmountLabel", { name: line.componentName, size: sizeName }),
                                                "data-testid": `menu-modifier-option-recipe-amount-${line.componentId}-${key}`,
                                            }}
                                        />
                                    );
                                })}
                            </Box>
                            {message !== undefined && (
                                <Typography variant="caption" color="error" sx={{ display: "block", mt: 0.5 }} data-testid={`menu-modifier-option-recipe-error-${line.componentId}`}>
                                    {message}
                                </Typography>
                            )}
                        </Box>
                    );
                })}
            </Box>

            {targets.status === "error" && (
                <Alert
                    severity="error"
                    sx={{ mb: 1 }}
                    action={
                        <Button color="inherit" size="small" onClick={() => void targets.reload()}>
                            {t("common.retry")}
                        </Button>
                    }
                    data-testid="menu-modifier-option-recipe-load-error"
                >
                    {targets.error}
                </Alert>
            )}
            <Autocomplete<ModifierTargetIngredientTO, false, false, false>
                options={ingredients}
                value={null}
                blurOnSelect
                autoHighlight
                disabled={disabled}
                loading={targets.status === "loading"}
                onOpen={targets.ensureLoaded}
                getOptionLabel={ingredient => ingredient.name}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                onChange={(_, ingredient) => {
                    if (ingredient !== null) onAdd(ingredient);
                }}
                // A picker opened inside a sheet renders its list in a popper that defaults to BEHIND the sheet.
                slotProps={{ popper: { sx: SHEET_MENU_PROPS.sx } }}
                renderInput={params => (
                    <TextField
                        {...params}
                        label={t("modifierGroups.option.recipeAdd")}
                        InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
                        sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                        inputProps={{ ...params.inputProps, "data-testid": "menu-modifier-option-recipe-add" }}
                    />
                )}
            />
        </Box>
    );
}
