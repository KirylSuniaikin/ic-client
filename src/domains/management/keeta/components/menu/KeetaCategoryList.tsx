import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, IconButton, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import { useTranslation } from "react-i18next";
import type { KeetaMenuImportResult, UseKeetaCatalogResult } from "../../hooks/useKeetaCatalog";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import type { KeetaCategoryTO } from "../../types";
import { describeError, knownCount } from "../../utils/keetaFormat";
import { KeetaCard } from "../KeetaCard";
import { KeetaDragHandle } from "../KeetaDragHandle";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import { KEETA_HAIRLINE, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaCategorySheet } from "./KeetaCategorySheet";
import { KeetaConfirmSheet } from "../KeetaConfirmSheet";

/** The sheet's state. The category outlives `open`, so the sheet keeps its title while it fades out. */
interface SheetState {
    open: boolean;
    /** The category to edit; null for a new one. */
    category: KeetaCategoryTO | null;
}

// Outside the component so the sortable list gets the same function on every render.
const getCategoryId = (category: KeetaCategoryTO): number => category.id;

/** What an import added. A warning, not a success, when something still needs the owner: a price or a row left out. */
function KeetaImportSummary({ result, onClose }: { result: KeetaMenuImportResult; onClose: () => void }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { seed, prices } = result;
    const added = seed.categoriesCreated + seed.productsCreated + seed.groupsCreated + seed.optionsCreated
        + seed.productLinksCreated + seed.optionLinksCreated;
    const filled = prices.productsFilled + prices.optionsFilled;
    const missingPrices = prices.productsWithoutWebPrice + prices.optionsWithoutWebPrice > 0;
    const needsOwner = missingPrices || seed.warnings.length > 0;
    return (
        <Alert severity={needsOwner ? "warning" : "success"} onClose={onClose} sx={{ mb: 1.5 }} data-testid="keeta-import-done">
            <Typography variant="body2">
                {added === 0
                    ? t("catalog.import.nothingNew")
                    : t("catalog.import.done", {
                        categories: seed.categoriesCreated,
                        products: seed.productsCreated,
                        groups: seed.groupsCreated,
                    })}
            </Typography>
            {filled > 0 && <Typography variant="body2">{t("catalog.import.pricesFilled", { total: filled })}</Typography>}
            {missingPrices && (
                <Typography variant="body2" data-testid="keeta-import-missing-prices">
                    {t("catalog.import.pricesMissing", {
                        products: prices.productsWithoutWebPrice,
                        options: prices.optionsWithoutWebPrice,
                    })}
                </Typography>
            )}
            {seed.warnings.length > 0 && (
                <Box sx={{ mt: 0.5 }} data-testid="keeta-import-skipped">
                    <Typography variant="body2">{t("catalog.import.skipped", { total: seed.warnings.length })}</Typography>
                    {seed.warnings.map((warning, index) => (
                        <Typography key={index} variant="caption" component="div">
                            {warning}
                        </Typography>
                    ))}
                </Box>
            )}
        </Alert>
    );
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
    const [error, setError] = useState<string | null>(null);
    const [importing, setImporting] = useState(false);
    const [importError, setImportError] = useState<string | null>(null);
    const [imported, setImported] = useState<KeetaMenuImportResult | null>(null);
    const sortable = useSortableList({
        items: categories,
        getId: getCategoryId,
        onReorder: ids => {
            setError(null);
            return catalog.reorderCategories(ids);
        },
        onError: failure => setError(describeError(failure, t("common.requestFailed"))),
    });

    const runImport = async (): Promise<void> => {
        setImporting(true);
        setImportError(null);
        setImported(null);
        try {
            setImported(await catalog.importMenu());
        } catch (failure) {
            setImportError(describeError(failure, t("common.requestFailed")));
        } finally {
            setImporting(false);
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
                sectionKey="categories"
                count={knownCount(categories.length, catalog.categoriesLoading, catalog.categoriesError !== null)}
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
                {/* Outside the empty state on purpose: a failure after the seed leaves categories, and the retry must stay reachable. */}
                {importError && (
                    <Alert
                        severity="error"
                        sx={{ mb: 1.5 }}
                        data-testid="keeta-import-error"
                        action={
                            <Button color="inherit" size="small" onClick={() => void runImport()} disabled={importing}>
                                {t("common.retry")}
                            </Button>
                        }
                    >
                        {t("catalog.import.failed", { error: importError })}
                    </Alert>
                )}
                {imported && <KeetaImportSummary result={imported} onClose={() => setImported(null)} />}
                {catalog.categoriesLoading && categories.length === 0 && <CircularProgress size={22} />}
                {!catalog.categoriesLoading && !catalog.categoriesError && categories.length === 0 && (
                    <>
                        <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }} data-testid="keeta-categories-empty">
                            {t("catalog.categories.empty")}
                        </Typography>
                        <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mt: 1 }}>
                            {t("catalog.import.hint")}
                        </Typography>
                        <Button
                            variant="contained"
                            disableElevation
                            startIcon={importing ? <CircularProgress size={16} color="inherit" /> : <DownloadRoundedIcon />}
                            onClick={() => void runImport()}
                            disabled={importing}
                            sx={{ ...KEETA_PRIMARY_BUTTON_SX, mt: 1.5 }}
                            data-testid="keeta-import-menu"
                        >
                            {importing ? t("catalog.import.busy") : t("catalog.import.button")}
                        </Button>
                    </>
                )}

                <Box sx={{ display: "grid", gap: 1 }}>
                    {sortable.items.map(category => {
                        const selected = selectedCategory?.id === category.id;
                        return (
                            <Box
                                key={category.id}
                                ref={sortable.rowRef(category.id)}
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
                                <KeetaDragHandle
                                    {...sortable.handleProps(category.id)}
                                    label={category.displayName ?? ""}
                                    testId={`keeta-category-${category.id}-handle`}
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
