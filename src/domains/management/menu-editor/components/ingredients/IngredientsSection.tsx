import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { useTranslation } from "react-i18next";
import { ADMIN_HAIRLINE, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { CardHeaderAction } from "../../../_shared/components/FoldableCard";
import { useIngredientStore } from "../../context/IngredientStoreContext";
import type { IngredientTO } from "../../types";
import { formatUnitCost } from "../../utils/costFormat";
import { unitLabelKey } from "../../utils/menuLabels";
import { CostSourceChip, IngredientSheet } from "./IngredientSheet";

/** The sheet's state. The ingredient outlives `open`, so the sheet keeps its title and content while it fades out. */
interface SheetState {
    open: boolean;
    /** The ingredient to edit; null for a new one. */
    ingredient: IngredientTO | null;
}

/** The owner's ingredients: what recipes are made of, with the cost each one resolves to. Reads the shared store. */
export function IngredientsSection(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const store = useIngredientStore();
    const { ensureLoaded, ingredients, status, error } = store;
    const [sheet, setSheet] = useState<SheetState>({ open: false, ingredient: null });

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const unitText = (ingredient: IngredientTO): string => {
        const key = unitLabelKey(ingredient.unit);
        return key === null ? ingredient.unit : t(key);
    };

    return (
        <Box data-testid="menu-ingredients">
            <CardHeaderAction>
                <Button
                    variant="contained"
                    disableElevation
                    startIcon={<AddRoundedIcon />}
                    onClick={() => setSheet({ open: true, ingredient: null })}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="menu-ingredients-add"
                >
                    {t("ingredients.add")}
                </Button>
            </CardHeaderAction>

            {status === "error" && error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-ingredients-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void store.reload()} data-testid="menu-ingredients-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("ingredients.loadFailed", { error })}
                </Alert>
            )}
            {ingredients.length === 0 && (status === "idle" || status === "loading") && (
                <CircularProgress size={22} data-testid="menu-ingredients-loading" />
            )}
            {status === "ready" && ingredients.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-ingredients-empty">
                    {t("ingredients.empty")}
                </Typography>
            )}

            <Box sx={{ display: "grid", gap: 1 }}>
                {ingredients.map(ingredient => (
                    <Box
                        key={ingredient.id}
                        data-testid={`menu-ingredient-row-${ingredient.id}`}
                        sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3 }}
                    >
                        <ButtonBase
                            onClick={() => setSheet({ open: true, ingredient })}
                            data-testid={`menu-ingredient-open-${ingredient.id}`}
                            sx={{ width: "100%", display: "flex", justifyContent: "flex-start", textAlign: "left", p: 1.25, borderRadius: 3 }}
                        >
                            <Box sx={{ minWidth: 0 }}>
                                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>
                                    {ingredient.name}
                                </Typography>
                                {ingredient.label && (
                                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid={`menu-ingredient-label-${ingredient.id}`}>
                                        {ingredient.label}
                                    </Typography>
                                )}
                                {ingredient.labelAr && (
                                    <Typography
                                        variant="body2"
                                        dir="rtl"
                                        sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left" }}
                                        data-testid={`menu-ingredient-label-ar-${ingredient.id}`}
                                    >
                                        {ingredient.labelAr}
                                    </Typography>
                                )}
                                <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap", alignItems: "center" }}>
                                    <Chip size="small" label={unitText(ingredient)} data-testid={`menu-ingredient-unit-${ingredient.id}`} />
                                    <CostSourceChip source={ingredient.costSource} testId={`menu-ingredient-source-${ingredient.id}`} />
                                    <Typography variant="caption" sx={{ color: ADMIN_TEXT }} data-testid={`menu-ingredient-cost-${ingredient.id}`}>
                                        {t("ingredients.unitCost", { cost: formatUnitCost(ingredient.unitCost), unit: unitText(ingredient) })}
                                    </Typography>
                                </Box>
                                <Box sx={{ display: "flex", gap: 1.5, mt: 0.5, flexWrap: "wrap" }}>
                                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }} data-testid={`menu-ingredient-product-${ingredient.id}`}>
                                        {ingredient.productName ?? t("ingredients.noProduct")}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }} data-testid={`menu-ingredient-used-${ingredient.id}`}>
                                        {t("ingredients.usedIn", { total: ingredient.usedByLines })}
                                    </Typography>
                                </Box>
                            </Box>
                        </ButtonBase>
                    </Box>
                ))}
            </Box>

            <IngredientSheet
                open={sheet.open}
                ingredient={sheet.ingredient}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
            />
        </Box>
    );
}
