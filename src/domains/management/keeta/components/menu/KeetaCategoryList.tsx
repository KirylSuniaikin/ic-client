import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, IconButton, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import { useTranslation } from "react-i18next";
import type { UseKeetaCatalogResult } from "../../hooks/useKeetaCatalog";
import type { KeetaCategoryTO } from "../../types";
import { describeError } from "../../utils/keetaFormat";
import { moveItem } from "../../utils/listOrder";
import { KeetaCard } from "../KeetaCard";
import { KeetaMoveButtons } from "../KeetaMoveButtons";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import { KEETA_HAIRLINE, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaCategorySheet } from "./KeetaCategorySheet";
import { KeetaConfirmSheet } from "./KeetaConfirmSheet";

/** The sheet's state. The category outlives `open`, so the sheet keeps its title while it fades out. */
interface SheetState {
    open: boolean;
    /** The category to edit; null for a new one. */
    category: KeetaCategoryTO | null;
}

/** The ordered categories Keeta shows; picking one lists its products below. */
export function KeetaCategoryList({ catalog }: { catalog: UseKeetaCatalogResult }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { categories, selectedCategory } = catalog;
    const [sheet, setSheet] = useState<SheetState>({ open: false, category: null });
    // `doomed` outlives `confirmingDelete` for the same reason: the question keeps its name while it fades out.
    const [doomed, setDoomed] = useState<KeetaCategoryTO | null>(null);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [reordering, setReordering] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const move = async (index: number, delta: -1 | 1): Promise<void> => {
        setReordering(true);
        setError(null);
        try {
            await catalog.reorderCategories(moveItem(categories.map(category => category.id), index, delta));
        } catch (failure) {
            setError(describeError(failure, t("common.requestFailed")));
        } finally {
            setReordering(false);
        }
    };

    const confirmDelete = async (): Promise<void> => {
        if (doomed === null || !confirmingDelete) return;
        setDeleting(true);
        setDeleteError(null);
        try {
            await catalog.deleteCategory(doomed.id);
            setConfirmingDelete(false);
        } catch (failure) {
            setDeleteError(describeError(failure, t("common.requestFailed")));
        } finally {
            setDeleting(false);
        }
    };

    const askDelete = (category: KeetaCategoryTO): void => {
        setDoomed(category);
        setDeleteError(null);
        setConfirmingDelete(true);
    };

    return (
        <>
            <KeetaCard
                title={t("catalog.categories.title")}
                subtitle={t("catalog.categories.hint")}
                testId="keeta-category-list"
                actions={
                    <Button
                        variant="contained"
                        disableElevation
                        startIcon={<AddRoundedIcon />}
                        onClick={() => setSheet({ open: true, category: null })}
                        sx={KEETA_PRIMARY_BUTTON_SX}
                        data-testid="keeta-category-add"
                    >
                        {t("catalog.categories.add")}
                    </Button>
                }
            >
                {catalog.categoriesError && (
                    <Alert
                        severity="error"
                        sx={{ mb: 1.5 }}
                        data-testid="keeta-categories-error"
                        action={
                            <Button color="inherit" size="small" onClick={() => void catalog.reloadCategories()} disabled={catalog.categoriesLoading}>
                                {t("common.retry")}
                            </Button>
                        }
                    >
                        {t("catalog.categories.loadFailed", { error: catalog.categoriesError })}
                    </Alert>
                )}
                {error && (
                    <Alert severity="error" sx={{ mb: 1.5 }} data-testid="keeta-categories-action-error">
                        {error}
                    </Alert>
                )}
                {catalog.categoriesLoading && categories.length === 0 && <CircularProgress size={22} />}
                {!catalog.categoriesLoading && !catalog.categoriesError && categories.length === 0 && (
                    <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }} data-testid="keeta-categories-empty">
                        {t("catalog.categories.empty")}
                    </Typography>
                )}

                <Box sx={{ display: "grid", gap: 1 }}>
                    {categories.map((category, index) => {
                        const selected = selectedCategory?.id === category.id;
                        return (
                            <Box
                                key={category.id}
                                data-testid={`keeta-category-row-${category.id}`}
                                data-selected={selected}
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 0.5,
                                    border: `1px solid ${selected ? BRAND_RED : KEETA_HAIRLINE}`,
                                    borderRadius: 3,
                                    pr: 0.5,
                                }}
                            >
                                <ButtonBase
                                    onClick={() => catalog.selectCategory(category.id)}
                                    aria-pressed={selected}
                                    data-testid={`keeta-category-select-${category.id}`}
                                    sx={{ flexGrow: 1, minWidth: 0, display: "block", textAlign: "left", p: 1.5, borderRadius: 3 }}
                                >
                                    <Typography sx={{ fontWeight: 700, color: KEETA_TEXT }}>
                                        {category.displayName ?? t("common.none")}
                                    </Typography>
                                    {category.displayNameAr && (
                                        <Typography variant="body2" dir="rtl" sx={{ color: KEETA_TEXT_MUTED, textAlign: "left" }}>
                                            {category.displayNameAr}
                                        </Typography>
                                    )}
                                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                                        <Chip size="small" label={t("catalog.categories.productTotal", { total: category.productCount })} />
                                        {category.availableTime !== null && (
                                            <Chip
                                                size="small"
                                                color="info"
                                                icon={<ScheduleRoundedIcon />}
                                                label={t("catalog.categories.timed")}
                                                data-testid={`keeta-category-timed-${category.id}`}
                                            />
                                        )}
                                    </Box>
                                </ButtonBase>
                                <KeetaMoveButtons
                                    index={index}
                                    count={categories.length}
                                    label={category.displayName ?? ""}
                                    disabled={reordering}
                                    onMove={delta => void move(index, delta)}
                                    testIdPrefix={`keeta-category-${category.id}`}
                                />
                                <IconButton
                                    size="small"
                                    aria-label={t("catalog.categories.edit", { name: category.displayName ?? "" })}
                                    onClick={() => setSheet({ open: true, category })}
                                    data-testid={`keeta-category-edit-${category.id}`}
                                >
                                    <EditRoundedIcon fontSize="small" />
                                </IconButton>
                                <IconButton
                                    size="small"
                                    aria-label={t("catalog.categories.delete", { name: category.displayName ?? "" })}
                                    onClick={() => askDelete(category)}
                                    data-testid={`keeta-category-delete-${category.id}`}
                                >
                                    <DeleteOutlineRoundedIcon fontSize="small" />
                                </IconButton>
                            </Box>
                        );
                    })}
                </Box>
            </KeetaCard>

            <KeetaCategorySheet
                open={sheet.open}
                category={sheet.category}
                onSave={request =>
                    sheet.category ? catalog.updateCategory(sheet.category.id, request) : catalog.createCategory(request)
                }
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
            />
            <KeetaConfirmSheet
                open={confirmingDelete}
                title={t("catalog.categories.deleteTitle")}
                message={t("catalog.categories.deleteMessage", { name: doomed?.displayName ?? "" })}
                confirmLabel={t("common.delete")}
                busy={deleting}
                error={deleteError}
                onConfirm={() => void confirmDelete()}
                onCancel={() => setConfirmingDelete(false)}
                testId="keeta-category-delete-sheet"
            />
        </>
    );
}
