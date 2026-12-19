import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import type { UseModifierTargetsResult } from "../../hooks/useModifierTargets";
import type { ModifierTargetItemTO } from "../../modifierGroupTypes";
import { isComboCategory } from "../../utils/modifierGroupDraft";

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
                label={t("modifierGroups.itemsPicker.search")}
                sx={{ ...ROUNDED_FIELD_SX, mb: 1.5 }}
                inputProps={{ "data-testid": "menu-modifier-items-search" }}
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
            <Box sx={{ display: "grid", gap: 1.5 }}>
                {blocks.map(block => (
                    <Box key={block.category} data-testid={`menu-modifier-items-category-${block.category}`}>
                        <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, mb: 0.75, wordBreak: "break-word" }}>{block.category}</Typography>
                        <Box sx={{ display: "grid", gap: 0.75 }}>
                            {block.items.map(item => (
                                <ButtonBase
                                    key={item.itemGroupId}
                                    onClick={() => onPick(item.itemGroupId)}
                                    data-testid={`menu-modifier-items-row-${item.itemGroupId}`}
                                    sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "flex-start",
                                        textAlign: "start",
                                        gap: 1,
                                        border: `1px solid ${ADMIN_HAIRLINE}`,
                                        borderRadius: 3,
                                        px: 1.25,
                                        py: 0.75,
                                        minWidth: 0,
                                        width: "100%",
                                    }}
                                >
                                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                        <Typography sx={{ color: ADMIN_TEXT, wordBreak: "break-word" }}>{item.name}</Typography>
                                        {item.nameAr !== null && (
                                            <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, wordBreak: "break-word", textAlign: "start" }}>
                                                {item.nameAr}
                                            </Typography>
                                        )}
                                    </Box>
                                    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.5, flexShrink: 0 }}>
                                        {item.overridden && (
                                            <Chip
                                                size="small"
                                                color="warning"
                                                variant="outlined"
                                                label={t("modifierGroups.itemsPicker.customised")}
                                                data-testid={`menu-modifier-items-customised-${item.itemGroupId}`}
                                            />
                                        )}
                                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>
                                            {t("modifierGroups.itemsPicker.groupCount", { n: item.groupCount })}
                                        </Typography>
                                    </Box>
                                </ButtonBase>
                            ))}
                        </Box>
                    </Box>
                ))}
            </Box>
        </Box>
    );
}
