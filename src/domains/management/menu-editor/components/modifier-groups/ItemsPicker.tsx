import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Box, Button, ButtonBase, CircularProgress, InputAdornment, TextField, Typography } from "@mui/material";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_PAGE_BG, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { UseModifierTargetsResult } from "../../hooks/useModifierTargets";
import type { ModifierTargetItemTO } from "../../modifierGroupTypes";
import { isComboCategory } from "../../utils/modifierGroupDraft";
import { ROUNDED_SMALL_FIELD_SX } from "../menuFieldSx";
import { ChangedMark } from "./ChangedMark";
import { ROW_HAIRLINES_SX, ROW_LIST_SX } from "./itemRowStyles";

interface ItemsPickerProps {
    open: boolean;
    targets: UseModifierTargetsResult;
    onClose: () => void;
    onPick: (itemGroupId: number) => void;
}

interface CategoryBlock {
    category: string;
    items: ModifierTargetItemTO[];
}

/** The items by category in target order, those matching the search, without the Combo Deals ones. */
function blocksFor(items: readonly ModifierTargetItemTO[], search: string): CategoryBlock[] {
    const needle = search.trim().toLowerCase();
    // One block per category, in order of first appearance, even when a category's items are not contiguous.
    const byCategory = new Map<string, CategoryBlock>();
    for (const item of items) {
        if (isComboCategory(item.category)) continue;
        if (needle !== "" && !item.name.toLowerCase().includes(needle) && !(item.nameAr ?? "").toLowerCase().includes(needle)) continue;
        const block = byCategory.get(item.category);
        if (block !== undefined) block.items.push(item);
        else byCategory.set(item.category, { category: item.category, items: [item] });
    }
    return Array.from(byCategory.values());
}

/** Menu → Modifiers → Items: every item that can take modifier groups; picking one opens its sheet. */
export function ItemsPicker({ open, targets, onClose, onPick }: ItemsPickerProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ResponsiveSheet open={open} onClose={onClose} title={t("modifierGroups.itemsPicker.title")} maxWidth={600} testId="menu-modifier-items-picker">
            <ItemsPickerBody targets={targets} onPick={onPick} />
        </ResponsiveSheet>
    );
}

function ItemsPickerBody({ targets, onPick }: Pick<ItemsPickerProps, "targets" | "onPick">): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [search, setSearch] = useState("");
    const loaded = targets.targets;
    const blocks = useMemo(() => (loaded === null ? [] : blocksFor(loaded.items, search)), [loaded, search]);

    return (
        <Box>
            <TextField
                fullWidth
                value={search}
                onChange={event => setSearch(event.target.value)}
                size="small"
                placeholder={t("modifierGroups.itemsPicker.search")}
                sx={{ ...ROUNDED_SMALL_FIELD_SX, mb: 1.5 }}
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <SearchRoundedIcon fontSize="small" />
                        </InputAdornment>
                    ),
                }}
                inputProps={{ "aria-label": t("modifierGroups.itemsPicker.search"), "data-testid": "menu-modifier-items-search" }}
            />
            {targets.status === "error" && targets.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-modifier-items-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void targets.reload()} data-testid="menu-modifier-items-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("modifierGroups.itemsPicker.loadFailed", { error: targets.error })}
                </Alert>
            )}
            {loaded === null && targets.status !== "error" && <CircularProgress size={22} data-testid="menu-modifier-items-loading" />}
            {loaded !== null && blocks.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-modifier-items-empty">
                    {t("modifierGroups.itemsPicker.empty")}
                </Typography>
            )}
            {blocks.length > 0 && (
                <Box sx={ROW_LIST_SX}>
                    {blocks.map(block => (
                        <Box key={block.category} data-testid={`menu-modifier-items-category-${block.category}`} sx={ROW_HAIRLINES_SX}>
                            <Typography
                                variant="caption"
                                component="h3"
                                sx={{ fontWeight: 700, color: ADMIN_TEXT_MUTED, bgcolor: ADMIN_PAGE_BG, px: 1.75, py: 0.75, overflowWrap: "anywhere" }}
                            >
                                {block.category}
                            </Typography>
                            {block.items.map(item => (
                                <ButtonBase
                                    key={item.itemGroupId}
                                    onClick={() => onPick(item.itemGroupId)}
                                    data-testid={`menu-modifier-items-row-${item.itemGroupId}`}
                                    sx={{ display: "flex", justifyContent: "flex-start", textAlign: "start", gap: 1, minHeight: 56, pl: 1.75, pr: 1.25, py: 1, minWidth: 0, width: "100%" }}
                                >
                                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 1, rowGap: 0.25 }}>
                                            <Typography component="span" sx={{ fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>
                                                {item.name}
                                            </Typography>
                                            {item.overridden && <ChangedMark testId={`menu-modifier-items-customised-${item.itemGroupId}`} />}
                                        </Box>
                                        <Typography component="span" variant="body2" sx={{ display: "block", color: ADMIN_TEXT_MUTED }}>
                                            {t("modifierGroups.itemsPicker.groupCount", { n: item.groupCount })}
                                        </Typography>
                                    </Box>
                                    <ChevronRightRoundedIcon fontSize="small" sx={theme => ({ color: ADMIN_TEXT_MUTED, flexShrink: 0, ...(theme.direction === "rtl" ? { transform: "scaleX(-1)" } : {}) })} />
                                </ButtonBase>
                            ))}
                        </Box>
                    ))}
                </Box>
            )}
        </Box>
    );
}
