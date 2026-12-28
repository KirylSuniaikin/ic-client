import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import { useTranslation } from "react-i18next";
import { DragHandle, SORTABLE_ROW_SX } from "../../../_shared/components/DragHandle";
import { ADMIN_HAIRLINE, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { CardHeaderAction } from "../../../_shared/components/FoldableCard";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import type { SortableRowProps } from "../../../_shared/hooks/useSortableList";
import { describeError } from "../../../_shared/utils/requestText";
import type { UseMenuCategoriesResult } from "../../hooks/useMenuCategories";
import type { CategoryTO } from "../../types";
import { CategorySheet } from "./CategorySheet";

/** The sheet's state. The category outlives `open`, so the sheet keeps its title and content while it fades out. */
interface SheetState {
    open: boolean;
    /** The custom category to rename; null for a new one. */
    category: CategoryTO | null;
}

// Outside the component so the sortable list gets the same function on every render.
const getCategoryId = (category: CategoryTO): number => category.id;

/**
 * The owner's menu categories in their order: every row can be moved, built-in and custom together; only a
 * custom row opens its sheet (rename, delete). Reads the list when it mounts.
 */
export function CategoriesSection({ categories }: { categories: UseMenuCategoriesResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { ensureLoaded, status } = categories;
    const [sheet, setSheet] = useState<SheetState>({ open: false, category: null });
    const [actionError, setActionError] = useState<string | null>(null);
    const order = useSortableList({
        items: categories.categories,
        getId: getCategoryId,
        onReorder: ids => {
            setActionError(null);
            return categories.reorder(ids);
        },
        onError: failure => setActionError(describeError(failure, t("common.requestFailed"))),
    });

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const noRows = categories.categories.length === 0;

    return (
        <Box data-testid="menu-categories">
            {status === "error" && categories.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-categories-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void categories.reload()} data-testid="menu-categories-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("categoryList.loadFailed", { error: categories.error })}
                </Alert>
            )}
            {actionError !== null && (
                <Alert severity="error" sx={{ mb: 1.5 }} data-testid="menu-categories-action-error">
                    {actionError}
                </Alert>
            )}
            {noRows && (status === "idle" || status === "loading") && (
                <CircularProgress size={22} data-testid="menu-categories-loading" />
            )}

            <CardHeaderAction>
                <Button
                    variant="contained"
                    disableElevation
                    startIcon={<AddRoundedIcon />}
                    onClick={() => setSheet({ open: true, category: null })}
                    disabled={status !== "ready"}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="menu-categories-add"
                >
                    {t("categoryList.add")}
                </Button>
            </CardHeaderAction>

            <Box sx={{ display: "grid", gap: 1 }}>
                {order.items.map(category => (
                    <CategoryRow
                        key={category.id}
                        category={category}
                        rowRef={order.rowRef(category.id)}
                        rowProps={order.rowProps(category.id)}
                        handle={
                            <DragHandle
                                {...order.handleProps(category.id)}
                                ariaLabel={t("common.dragHandle", { name: category.category })}
                                testId={`menu-category-${category.id}-handle`}
                            />
                        }
                        onOpen={() => setSheet({ open: true, category })}
                    />
                ))}
            </Box>

            <CategorySheet
                open={sheet.open}
                category={sheet.category}
                categories={categories}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
            />
        </Box>
    );
}

interface CategoryRowProps {
    category: CategoryTO;
    rowRef: (element: HTMLElement | null) => void;
    /** Makes the whole row carry it, like the handle. */
    rowProps: SortableRowProps;
    handle: React.ReactNode;
    /** Opens the rename sheet; never offered on a built-in row. */
    onOpen: () => void;
}

const ROW_BODY_SX = { flexGrow: 1, minWidth: 0, display: "flex", alignItems: "center", textAlign: "left", p: 1, borderRadius: 3 } as const;

function CategoryRow({ category, rowRef, rowProps, handle, onOpen }: CategoryRowProps): React.JSX.Element {
    const { id } = category;
    const body = <CategoryRowBody category={category} />;
    return (
        <Box
            ref={rowRef}
            {...rowProps}
            data-testid={`menu-category-row-${id}`}
            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, pr: 0.5, ...SORTABLE_ROW_SX }}
        >
            {category.builtIn ? (
                <Box sx={ROW_BODY_SX}>{body}</Box>
            ) : (
                <ButtonBase onClick={onOpen} data-testid={`menu-category-open-${id}`} sx={{ ...ROW_BODY_SX, justifyContent: "flex-start" }}>
                    {body}
                </ButtonBase>
            )}
            {handle}
        </Box>
    );
}

function CategoryRowBody({ category }: { category: CategoryTO }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { id } = category;
    return (
        <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }} data-testid={`menu-category-name-${id}`}>
                {category.category}
            </Typography>
            {category.nameAr && (
                <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left" }} data-testid={`menu-category-name-ar-${id}`}>
                    {category.nameAr}
                </Typography>
            )}
            <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                {category.builtIn ? (
                    <Chip
                        size="small"
                        icon={<LockRoundedIcon />}
                        label={t("categoryList.builtIn")}
                        data-testid={`menu-category-locked-${id}`}
                    />
                ) : (
                    <>
                        <Chip
                            size="small"
                            label={category.sizes === "SML" ? t("category.sizesSml") : t("sizes.single")}
                            data-testid={`menu-category-sizes-${id}`}
                        />
                        <Chip
                            size="small"
                            label={category.removableShown ? t("category.removableOn") : t("category.removableOff")}
                            data-testid={`menu-category-removable-${id}`}
                        />
                    </>
                )}
                <Chip
                    size="small"
                    label={t("categoryList.items", { items: category.itemCount })}
                    data-testid={`menu-category-items-${id}`}
                />
            </Box>
        </Box>
    );
}
