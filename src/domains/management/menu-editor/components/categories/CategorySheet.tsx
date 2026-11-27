import * as React from "react";
import { Alert, Box, Button, CircularProgress, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import {
    ADMIN_HAIRLINE,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { BRAND_SWITCH_SX, ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { useCategoryForm } from "../../hooks/useCategoryForm";
import type { UseMenuCategoriesResult } from "../../hooks/useMenuCategories";
import type { CategorySizes, CategoryTO } from "../../types";
import { shownError } from "../../utils/addonDraft";
import { NAME_MAX_LENGTH } from "../../utils/menuRules";

interface CategorySheetProps {
    open: boolean;
    /** The custom category to rename, as the list holds it; null for a new one. */
    category: CategoryTO | null;
    categories: UseMenuCategoriesResult;
    onClose: () => void;
}

/** Creates a category, or renames and deletes a custom one. Its sizes and removal are fixed once it exists. */
export function CategorySheet({ open, category, categories, onClose }: CategorySheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={category === null ? t("category.addTitle") : t("category.editTitle")}
            maxWidth={560}
            testId="menu-category-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <CategoryForm category={category} categories={categories} onDone={onClose} />
        </ResponsiveSheet>
    );
}

const CATEGORY_SIZES: readonly CategorySizes[] = ["ONE", "SML"];

function asCategorySizes(value: unknown): CategorySizes | null {
    return CATEGORY_SIZES.find(sizes => sizes === value) ?? null;
}

interface CategoryFormProps {
    category: CategoryTO | null;
    categories: UseMenuCategoriesResult;
    onDone: () => void;
}

function CategoryForm({ category, categories, onDone }: CategoryFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = useCategoryForm({ category, categories, onDone });
    const { draft, errors, attempted } = form;
    const creating = category === null;

    // "Required" waits for the first Save; a name that is too long shows as typed.
    const shownName = shownError(errors.name, attempted);
    const nameText = form.nameServerError
        ?? (shownName !== null ? t(`validation.${shownName}`, { max: NAME_MAX_LENGTH }) : undefined);
    const nameArText = errors.nameAr !== null ? t(`validation.${errors.nameAr}`, { max: NAME_MAX_LENGTH }) : undefined;
    const sizesText = (sizes: CategorySizes): string => (sizes === "SML" ? t("category.sizesSml") : t("sizes.single"));
    // A variable, not an inline literal: the typed slot has no index signature, so a literal would refuse data-testid.
    const removableInput = { role: "switch", "aria-label": t("category.removable"), "data-testid": "menu-category-removable" };

    return (
        <Box>
            {form.submitError && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="menu-category-error">
                    {form.submitError}
                </Alert>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("category.name")}
                    value={draft.name}
                    onChange={event => form.setField("name", event.target.value)}
                    error={nameText !== undefined}
                    helperText={nameText}
                    disabled={form.submitting}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "menu-category-name" }}
                />
                <TextField
                    label={t("category.nameAr")}
                    value={draft.nameAr}
                    onChange={event => form.setField("nameAr", event.target.value)}
                    error={nameArText !== undefined}
                    helperText={nameArText}
                    disabled={form.submitting}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "menu-category-name-ar" }}
                />
            </Box>

            {creating ? (
                <Box sx={{ mb: 2 }}>
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 0.5 }}>
                            {t("category.sizes")}
                        </Typography>
                        <ToggleButtonGroup
                            exclusive
                            size="small"
                            aria-label={t("category.sizes")}
                            value={draft.sizes}
                            // MUI types the emitted value as `any`; narrowed by asCategorySizes, and a click on the
                            // selected button emits null, which keeps the sizes where they are.
                            onChange={(_, next: unknown) => {
                                const sizes = asCategorySizes(next);
                                if (sizes !== null) form.setField("sizes", sizes);
                            }}
                            disabled={form.submitting}
                            sx={{ flexWrap: "wrap", "& .MuiToggleButton-root": { textTransform: "none", px: 2 } }}
                            data-testid="menu-category-sizes"
                        >
                            {CATEGORY_SIZES.map(sizes => (
                                <ToggleButton key={sizes} value={sizes} data-testid={`menu-category-sizes-${sizes}`}>
                                    {sizesText(sizes)}
                                </ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    </Box>
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 2,
                            border: `1px solid ${ADMIN_HAIRLINE}`,
                            borderRadius: 3,
                            px: 2,
                            py: 0.5,
                        }}
                    >
                        <Typography sx={{ fontWeight: 600, fontSize: "0.95rem", color: ADMIN_TEXT }}>{t("category.removable")}</Typography>
                        <Switch
                            checked={draft.removableShown}
                            disabled={form.submitting}
                            onChange={(_, next) => form.setField("removableShown", next)}
                            // Passing slotProps.input replaces MUI's own role="switch", so it is restated.
                            slotProps={{ input: removableInput }}
                            sx={BRAND_SWITCH_SX}
                        />
                    </Box>
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mt: 0.75 }}>
                        {t("category.fixedHint")}
                    </Typography>
                </Box>
            ) : (
                <Box sx={{ mb: 2 }}>
                    <Box
                        data-testid="menu-category-fixed"
                        sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5, mb: 0.75, display: "grid", gap: 0.5 }}
                    >
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT }}>
                            {t("category.sizes")}: {sizesText(category.sizes)}
                        </Typography>
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT }}>
                            {category.removableShown ? t("category.removableOn") : t("category.removableOff")}
                        </Typography>
                    </Box>
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block" }}>
                        {t("category.renameWarning")}
                    </Typography>
                </Box>
            )}

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {!creating && (
                        <Button color="error" onClick={form.askDelete} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-category-delete">
                            {t("common.delete")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-category-cancel">
                        {t("common.cancel")}
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={() => void form.submit()}
                        disabled={form.submitting}
                        startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={ADMIN_PRIMARY_BUTTON_SX}
                        data-testid="menu-category-save"
                    >
                        {creating ? t("category.create") : t("common.save")}
                    </Button>
                </Box>
            </Box>

            <ConfirmSheet
                open={form.confirmingDelete}
                title={t("category.deleteTitle")}
                message={t("category.deleteMessage", { name: category?.category ?? "" })}
                confirmLabel={t("common.delete")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.deleteError}
                onConfirm={() => void form.confirmDelete()}
                onCancel={form.cancelDelete}
                testId="menu-category-delete-sheet"
            />
        </Box>
    );
}
