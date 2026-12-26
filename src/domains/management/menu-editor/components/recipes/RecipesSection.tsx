import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Box, Button, ButtonBase, CircularProgress, TextField, Typography } from "@mui/material";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { useTranslation } from "react-i18next";
import { ADMIN_CARD_SX, ADMIN_CONTROL_HOVER, ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { useMenuNotice } from "../../context/MenuNoticeContext";
import { useRecipeItems } from "../../hooks/useRecipeItems";
import type { RecipeItemSummaryTO, RecipeItemTO } from "../../types";
import { categoryLabel } from "../items/categoryLabel";
import { ROUNDED_SMALL_FIELD_SX, WARNING_TEXT } from "../menuFieldSx";
import { ItemRecipeEditor } from "./ItemRecipeEditor";

/** The editor's state. The item outlives `open`, so the editor keeps its content while it fades out. */
interface EditorState {
    open: boolean;
    groupId: number;
    name: string;
}

function matchesSearch(item: RecipeItemSummaryTO, query: string): boolean {
    return item.name.toLowerCase().includes(query) || (item.nameAr ?? "").toLowerCase().includes(query);
}

function lacksRecipe(item: RecipeItemSummaryTO): boolean {
    return item.hasRecipe && item.lineCount === 0;
}

/** The categories in the order they first appear, which is menu order, each with its items: those without a recipe first. */
function byCategory(items: readonly RecipeItemSummaryTO[]): [string, RecipeItemSummaryTO[]][] {
    const groups = new Map<string, RecipeItemSummaryTO[]>();
    for (const item of items) {
        const known = groups.get(item.category);
        if (known === undefined) groups.set(item.category, [item]);
        else known.push(item);
    }
    return [...groups].map(([category, rows]): [string, RecipeItemSummaryTO[]] => [
        category,
        [...rows.filter(lacksRecipe), ...rows.filter(item => !lacksRecipe(item))],
    ]);
}

interface RecipeItemRowProps {
    item: RecipeItemSummaryTO;
    onOpen: (item: RecipeItemSummaryTO) => void;
}

function RecipeItemRow({ item, onOpen }: RecipeItemRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ButtonBase
            onClick={() => onOpen(item)}
            data-testid={`menu-recipe-item-${item.groupId}`}
            sx={{
                display: "flex",
                justifyContent: "flex-start",
                gap: 1.25,
                width: "100%",
                minHeight: 56,
                textAlign: "start",
                px: 1.75,
                py: 1,
                borderTop: `1px solid ${ADMIN_HAIRLINE}`,
                "&:hover": { bgcolor: ADMIN_CONTROL_HOVER },
            }}
        >
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, lineHeight: 1.25, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>{item.name}</Typography>
                {item.nameAr && (
                    <Typography sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED }}>
                        <bdi>{item.nameAr}</bdi>
                    </Typography>
                )}
                {item.hasRecipe && !lacksRecipe(item) && (
                    <Typography sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED }}>{t("recipes.lines", { total: item.lineCount })}</Typography>
                )}
                {lacksRecipe(item) && (
                    <Typography
                        sx={{ display: "flex", alignItems: "center", gap: 0.5, fontSize: "0.8125rem", fontWeight: 700, color: WARNING_TEXT }}
                        data-testid={`menu-recipe-item-${item.groupId}-missing`}
                    >
                        <WarningAmberRoundedIcon sx={{ fontSize: 14 }} />
                        {t("recipes.noRecipe")}
                    </Typography>
                )}
            </Box>
            <ChevronRightRoundedIcon sx={{ color: ADMIN_TEXT_MUTED, transform: theme => (theme.direction === "rtl" ? "scaleX(-1)" : "none") }} />
        </ButtonBase>
    );
}

/** A manager's way to the recipes: the items by category with a search, each opening its recipe. */
export function RecipesSection(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { items, status, error, reload, applySaved } = useRecipeItems();
    const notify = useMenuNotice();
    const [search, setSearch] = useState("");
    const [editor, setEditor] = useState<EditorState>({ open: false, groupId: 0, name: "" });

    const query = search.trim().toLowerCase();
    const groups = useMemo(() => byCategory(items.filter(item => matchesSearch(item, query))), [items, query]);

    const openItem = (item: RecipeItemSummaryTO): void => setEditor({ open: true, groupId: item.groupId, name: item.name });
    const closeEditor = (): void => setEditor(prev => ({ ...prev, open: false }));
    const handleSaved = (saved: RecipeItemTO): void => {
        applySaved(saved);
        notify({ kind: "saved", name: saved.name, warnings: [] });
        closeEditor();
    };

    return (
        <Box data-testid="menu-recipes">
            <TextField
                size="small"
                fullWidth
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder={t("recipes.search")}
                sx={{ mb: 1.5, ...ROUNDED_SMALL_FIELD_SX }}
                inputProps={{ "aria-label": t("recipes.search"), "data-testid": "menu-recipes-search" }}
            />
            {error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-recipes-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void reload()} data-testid="menu-recipes-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("recipes.loadFailed", { error })}
                </Alert>
            )}
            {status === "loading" && <CircularProgress size={22} data-testid="menu-recipes-loading" />}
            {status === "ready" && groups.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-recipes-empty">
                    {items.length === 0 ? t("recipes.empty") : t("recipes.noMatch")}
                </Typography>
            )}
            {groups.length > 0 && (
                <Box sx={{ ...ADMIN_CARD_SX, p: 0, overflow: "hidden" }} data-testid="menu-recipes-list">
                    {groups.map(([category, rows], index) => (
                        <Box key={category} sx={index === 0 ? undefined : { borderTop: `1px solid ${ADMIN_HAIRLINE}` }}>
                            <Typography
                                component="h3"
                                sx={{ px: 1.75, py: 0.75, fontWeight: 700, fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED, bgcolor: ADMIN_CONTROL_HOVER }}
                            >
                                {categoryLabel(category, key => t(key))}
                            </Typography>
                            {rows.map(item => (
                                <RecipeItemRow key={item.groupId} item={item} onOpen={openItem} />
                            ))}
                        </Box>
                    ))}
                </Box>
            )}
            <ItemRecipeEditor
                open={editor.open}
                groupId={editor.groupId}
                name={editor.name}
                onSaved={handleSaved}
                onClose={closeEditor}
            />
        </Box>
    );
}
