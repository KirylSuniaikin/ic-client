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
import type { UseMenuItemsResult } from "../../hooks/useMenuItems";
import type { MenuItemGroupSummaryTO, MenuItemGroupTO } from "../../types";
import { CATEGORY_RULES, CREATABLE_CATEGORIES, MENU_CATEGORIES, isMenuCategory } from "../../utils/menuRules";
import type { MenuCategory } from "../../utils/menuRules";
import { ItemEditor } from "./ItemEditor";
import { ItemRow } from "./ItemRow";

/** "all", or the category whose items are listed. */
type ChipChoice = "all" | MenuCategory;

/** The editor's state. The group and the category outlive `open`, so the editor keeps its content while it fades out. */
interface EditorState {
    open: boolean;
    /** The group to edit; null for a new item. */
    groupId: number | null;
    /** The category a new item starts in. */
    category: MenuCategory;
}

// The chip's test id ends in its label key: categories.brickPizzas → menu-items-chip-brickPizzas.
const CATEGORY_CHIPS = MENU_CATEGORIES.map(category => {
    const { labelKey } = CATEGORY_RULES[category];
    return { category, labelKey, suffix: labelKey === null ? category : labelKey.replace(/^categories\./, "") };
});

// Outside the component so the sortable list gets the same function on every render.
const getGroupId = (group: MenuItemGroupSummaryTO): number => group.groupId;

function matchesSearch(group: MenuItemGroupSummaryTO, query: string): boolean {
    if (query === "") return true;
    return group.name.toLowerCase().includes(query) || (group.nameAr ?? "").toLowerCase().includes(query);
}

interface ItemsSectionProps {
    items: UseMenuItemsResult;
    /** Called after every successful item write (not a reorder). */
    onMenuChanged: () => void;
}

/** The owner's items: a chip per category, a search, and one row per item, each opening the editor. Reads the list when it mounts. */
export function ItemsSection({ items, onMenuChanged }: ItemsSectionProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { ensureLoaded, reload, status, includeArchived } = items;
    const scope = useManagementBranchScope();
    const ingredients = useIngredientStore();
    const [chip, setChip] = useState<ChipChoice>("all");
    const [search, setSearch] = useState("");
    const [editor, setEditor] = useState<EditorState>({ open: false, groupId: null, category: CREATABLE_CATEGORIES[0] });
    const [actionError, setActionError] = useState<string | null>(null);

    const query = search.trim().toLowerCase();
    const rows = useMemo(
        () => items.groups.filter(group => (chip === "all" || group.category === chip) && matchesSearch(group, query)),
        [items.groups, chip, query]
    );
    // D4: the handles show only where a reorder is possible, which is within one whole category: no search, no archived rows.
    const reorderable = chip !== "all" && query === "" && !includeArchived;
    const sortable = useSortableList({
        items: rows,
        getId: getGroupId,
        onReorder: ids => {
            setActionError(null);
            return chip === "all" ? Promise.resolve() : items.reorder(chip, ids);
        },
        onError: failure => setActionError(describeError(failure, t("common.requestFailed"))),
        disabled: !reorderable,
    });

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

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
    const openNew = (): void => {
        // The first creatable category stands in when All is chosen; Combo Deals never gets here (Add is disabled on it).
        const category = chip !== "all" && CATEGORY_RULES[chip].creatable ? chip : CREATABLE_CATEGORIES[0];
        setEditor({ open: true, groupId: null, category });
    };
    const openGroup = (group: MenuItemGroupSummaryTO): void => {
        setEditor({ open: true, groupId: group.groupId, category: isMenuCategory(group.category) ? group.category : CREATABLE_CATEGORIES[0] });
    };
    const handleSaved = (group: MenuItemGroupTO): void => {
        items.applySaved(group);
        onMenuChanged();
    };

    // A variable, not an inline literal: the typed slot has no index signature, so a literal would refuse data-testid.
    const archivedInput = { role: "switch", "aria-label": t("common.showArchived"), "data-testid": "menu-items-show-archived" };
    const addDisabled = chip !== "all" && !CATEGORY_RULES[chip].creatable;

    return (
        <Box data-testid="menu-items">
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1.5 }}>
                <Chip
                    label={t("categories.all")}
                    color={chip === "all" ? "primary" : "default"}
                    variant={chip === "all" ? "filled" : "outlined"}
                    onClick={() => chooseChip("all")}
                    aria-pressed={chip === "all"}
                    data-testid="menu-items-chip-all"
                />
                {CATEGORY_CHIPS.map(({ category, labelKey, suffix }) => (
                    <Chip
                        key={category}
                        label={labelKey === null ? category : t(labelKey)}
                        color={chip === category ? "primary" : "default"}
                        variant={chip === category ? "filled" : "outlined"}
                        onClick={() => chooseChip(category)}
                        aria-pressed={chip === category}
                        data-testid={`menu-items-chip-${suffix}`}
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
                        showCategory={chip === "all"}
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
                onSaved={handleSaved}
                onClose={() => setEditor(prev => ({ ...prev, open: false }))}
            />
        </Box>
    );
}
