// Assumed: "until categories are ready" means until they are first read; a later re-read (after an item write) keeps the chips and rows on screen.
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Box, Button, Chip, CircularProgress, Switch, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { useTranslation } from "react-i18next";
import { DragHandle } from "../../../_shared/components/DragHandle";
import { ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { BRAND_SWITCH_SX, ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { useManagementBranchScope } from "../../../_shared/context/ManagementBranchScope";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import { describeError } from "../../../_shared/utils/requestText";
import { useIngredientStore } from "../../context/IngredientStoreContext";
import type { UseMenuCategoriesResult } from "../../hooks/useMenuCategories";
import type { ItemWriteKind } from "../../hooks/useItemForm";
import type { UseMenuItemsResult } from "../../hooks/useMenuItems";
import type { CategoryTO, MenuItemGroupSummaryTO, MenuItemGroupTO } from "../../types";
import { ruleFromCategory } from "../../utils/menuRules";
import type { CategoryRule } from "../../utils/menuRules";
import { categoryLabel } from "./categoryLabel";
import { ItemEditor } from "./ItemEditor";
import { ItemRow } from "./ItemRow";

/** "all", or the id of the category whose items are listed: an id, so the chip stays chosen through a rename. */
type ChipChoice = "all" | number;

/** The editor's state. The group and the category outlive `open`, so the editor keeps its content while it fades out. */
interface EditorState {
    open: boolean;
    /** The group to edit; null for a new item. */
    groupId: number | null;
    /** The category a new item starts in, by its exact string. */
    category: string;
}

interface CategoryChip {
    category: CategoryTO;
    rule: CategoryRule;
    testId: string;
}

// A built-in chip's test id ends in its label key (categories.brickPizzas → menu-items-chip-brickPizzas); a custom
// chip's in its id.
function toChip(category: CategoryTO): CategoryChip {
    const rule = ruleFromCategory(category);
    const suffix = rule.labelKey === null ? `custom-${category.id}` : rule.labelKey.replace(/^categories\./, "");
    return { category, rule, testId: `menu-items-chip-${suffix}` };
}

/** S5: Pizzas when it is live and creatable, as before; otherwise the first creatable category in the owner's order. */
function defaultNewCategory(chips: readonly CategoryChip[]): CategoryTO | null {
    const creatable = chips.filter(chip => chip.rule.creatable).map(chip => chip.category);
    return creatable.find(category => category.category === "Pizzas") ?? creatable[0] ?? null;
}

// Outside the component so the sortable list gets the same function on every render.
const getGroupId = (group: MenuItemGroupSummaryTO): number => group.groupId;

function matchesSearch(group: MenuItemGroupSummaryTO, query: string): boolean {
    if (query === "") return true;
    return group.name.toLowerCase().includes(query) || (group.nameAr ?? "").toLowerCase().includes(query);
}

interface ItemsSectionProps {
    items: UseMenuItemsResult;
    /** The live categories: the chips, the editor's picker and every category rule come from them. */
    categories: UseMenuCategoriesResult;
}

/**
 * The owner's items: a chip per category, a search, and one row per item, each opening the editor. Reads the list
 * and the categories when it mounts, and shows no chip or row until the categories have been read.
 */
export function ItemsSection({ items, categories }: ItemsSectionProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { ensureLoaded, reload, status, includeArchived } = items;
    const ensureCategoriesLoaded = categories.ensureLoaded;
    const scope = useManagementBranchScope();
    const ingredients = useIngredientStore();
    const [chip, setChip] = useState<ChipChoice>("all");
    const [search, setSearch] = useState("");
    const [editor, setEditor] = useState<EditorState>({ open: false, groupId: null, category: "Pizzas" });
    const [actionError, setActionError] = useState<string | null>(null);

    const chips = useMemo(() => categories.categories.map(toChip), [categories.categories]);
    // A chip whose category has since been deleted lists nothing it could filter by, so it reads as All.
    const chosen = chip === "all" ? null : chips.find(candidate => candidate.category.id === chip) ?? null;
    const chosenCategory = chosen === null ? null : chosen.category.category;
    const query = search.trim().toLowerCase();
    const rows = useMemo(
        () => items.groups.filter(group => (chosenCategory === null || group.category === chosenCategory) && matchesSearch(group, query)),
        [items.groups, chosenCategory, query]
    );
    // D4: the handles show only where a reorder is possible, which is within one whole category: no search, no archived rows.
    const reorderable = chosenCategory !== null && query === "" && !includeArchived;
    const sortable = useSortableList({
        items: rows,
        getId: getGroupId,
        onReorder: ids => {
            setActionError(null);
            return chosenCategory === null ? Promise.resolve() : items.reorder(chosenCategory, ids);
        },
        onError: failure => setActionError(describeError(failure, t("common.requestFailed"))),
        disabled: !reorderable,
    });

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    useEffect(() => {
        ensureCategoriesLoaded();
    }, [ensureCategoriesLoaded]);

    // D8: an ingredient written elsewhere changes the food cost of the rows, so a list that has been read is read again.
    const ingredientsVersion = ingredients.version;
    const seenIngredientsVersion = useRef(ingredientsVersion);
    useEffect(() => {
        if (seenIngredientsVersion.current === ingredientsVersion) return;
        seenIngredientsVersion.current = ingredientsVersion;
        if (status !== "idle") void reload();
    }, [ingredientsVersion, status, reload]);

    const chooseChip = (next: ChipChoice): void => {
        setChip(next);
        setActionError(null);
    };
    const newCategory = chosen !== null && chosen.rule.creatable ? chosen.category : defaultNewCategory(chips);
    const openNew = (): void => {
        // Add is disabled when there is no category to start in, so this never opens without one.
        if (newCategory === null) return;
        setEditor({ open: true, groupId: null, category: newCategory.category });
    };
    const openGroup = (group: MenuItemGroupSummaryTO): void => {
        setEditor({ open: true, groupId: group.groupId, category: group.category });
    };
    const handleSaved = (group: MenuItemGroupTO, kind: ItemWriteKind): void => {
        items.applySaved(group);
        setEditor(prev => ({ ...prev, open: false }));
        // A create, an archive or a restore changes a category's item count, which the Categories section shows.
        if (kind !== "updated" && categories.status !== "idle") void categories.reload();
    };

    // A variable, not an inline literal: the typed slot has no index signature, so a literal would refuse data-testid.
    const archivedInput = { role: "switch", "aria-label": t("common.showArchived"), "data-testid": "menu-items-show-archived" };
    const addDisabled = chosen !== null ? !chosen.rule.creatable : newCategory === null;

    // Until the categories are read there is no chip to show and no rule to open a row with. Once read they stay on
    // screen while they are read again.
    const categoriesShown = categories.status === "ready" || (categories.status === "loading" && categories.categories.length > 0);
    if (categories.status === "error" && categories.error !== null) {
        return (
            <Box data-testid="menu-items">
                <Alert
                    severity="error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void categories.reload()}>
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("categoryList.loadFailed", { error: categories.error })}
                </Alert>
            </Box>
        );
    }
    if (!categoriesShown) {
        return (
            <Box data-testid="menu-items">
                <CircularProgress size={22} data-testid="menu-items-loading" />
            </Box>
        );
    }

    return (
        <Box data-testid="menu-items">
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1.5 }}>
                <Chip
                    label={t("categories.all")}
                    color={chosen === null ? "primary" : "default"}
                    variant={chosen === null ? "filled" : "outlined"}
                    onClick={() => chooseChip("all")}
                    aria-pressed={chosen === null}
                    data-testid="menu-items-chip-all"
                />
                {chips.map(({ category, testId }) => (
                    <Chip
                        key={category.id}
                        label={categoryLabel(category.category, key => t(key))}
                        color={chip === category.id ? "primary" : "default"}
                        variant={chip === category.id ? "filled" : "outlined"}
                        onClick={() => chooseChip(category.id)}
                        aria-pressed={chip === category.id}
                        data-testid={testId}
                    />
                ))}
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mb: 1.5 }}>
                <TextField
                    size="small"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder={t("items.search")}
                    sx={{ flexGrow: 1, minWidth: 180, ...ROUNDED_FIELD_SX }}
                    inputProps={{ "aria-label": t("items.search"), "data-testid": "menu-items-search" }}
                />
                <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 0.5, cursor: "pointer" }}>
                    <Switch
                        size="small"
                        checked={includeArchived}
                        onChange={(_, on) => items.setIncludeArchived(on)}
                        // Passing slotProps.input replaces MUI's own role="switch", so it is restated.
                        slotProps={{ input: archivedInput }}
                        sx={BRAND_SWITCH_SX}
                    />
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT }}>{t("common.showArchived")}</Typography>
                </Box>
                <Button
                    variant="contained"
                    disableElevation
                    startIcon={<AddRoundedIcon />}
                    onClick={openNew}
                    disabled={addDisabled}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="menu-items-add"
                >
                    {t("items.add")}
                </Button>
            </Box>

            {status === "error" && items.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-items-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void items.reload()} data-testid="menu-items-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("items.loadFailed", { error: items.error })}
                </Alert>
            )}
            {actionError !== null && (
                <Alert severity="error" sx={{ mb: 1.5 }} data-testid="menu-items-action-error">
                    {actionError}
                </Alert>
            )}
            {rows.length === 0 && (status === "idle" || status === "loading") && (
                <CircularProgress size={22} data-testid="menu-items-loading" />
            )}
            {rows.length === 0 && status === "ready" && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-items-empty">
                    {t("items.empty")}
                </Typography>
            )}

            <Box sx={{ display: "grid", gap: 1 }}>
                {sortable.items.map(group => (
                    <ItemRow
                        key={group.groupId}
                        group={group}
                        showCategory={chosenCategory === null}
                        scopeBranchCount={scope.branches.length}
                        rowRef={sortable.rowRef(group.groupId)}
                        handle={
                            reorderable ? (
                                <DragHandle
                                    {...sortable.handleProps(group.groupId)}
                                    ariaLabel={t("common.dragHandle", { name: group.name })}
                                    testId={`menu-item-${group.groupId}-handle`}
                                />
                            ) : null
                        }
                        onOpen={() => openGroup(group)}
                    />
                ))}
            </Box>

            <ItemEditor
                open={editor.open}
                groupId={editor.groupId}
                initialCategory={editor.category}
                categories={categories.categories}
                onSaved={handleSaved}
                onClose={() => setEditor(prev => ({ ...prev, open: false }))}
            />
        </Box>
    );
}
