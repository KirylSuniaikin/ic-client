import * as React from "react";
import { Box, Button, Chip, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { KeetaGroupSummaryTO, KeetaProductTO } from "../../../keeta/types";
import { isCustomGroup } from "../../../keeta/utils/groupDraft";
import type { UseItemKeetaProductsResult } from "../../hooks/useItemKeetaProducts";
import type { MenuItemGroupTO } from "../../types";
import { ROW_LIST_SX } from "../modifier-groups/itemRowStyles";
import { keetaProductSizeName } from "./ItemChannelsCard";

interface ItemModifiersCardProps {
    group: MenuItemGroupTO | null;
    keetaProducts: UseItemKeetaProductsResult;
    /** Every choice group, to tell the owner's own (Keeta only) from the menu-built ones; may still be loading. */
    groups: readonly KeetaGroupSummaryTO[];
    disabled: boolean;
    /** Opens the Keeta product's sheet, where its groups are linked, unlinked and ordered. */
    onEdit: (product: KeetaProductTO) => void;
    /** Opens the item's modifier-group sheet (our channels). Absent while modifier groups are switched off: no row for it then. */
    onEditGroups?: () => void;
    /** False for an item not saved yet: there is no group to override. */
    canEditGroups: boolean;
}

/**
 * The choice groups this item offers, per size, in the order customers see them. Edit opens the same sheet as
 * Menu → Modifiers → Items; a group's own options are edited in Menu → Modifiers → Choice groups.
 */
export function ItemModifiersCard({
    group,
    keetaProducts,
    groups,
    disabled,
    onEdit,
    onEditGroups,
    canEditGroups,
}: ItemModifiersCardProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { status, products } = keetaProducts;
    const byId = new Map(groups.map(known => [known.id, known]));

    return (
        <FoldableCard title={t("item.modifiers.title")} info={t("item.modifiers.hint")} testId="menu-item-modifiers">
            {(onEditGroups !== undefined || products.length > 0) && (
                <Box sx={{ ...ROW_LIST_SX, "&:not(:last-child)": { mb: 1.5 } }}>
                    {onEditGroups && (
                        <Box
                            data-testid="menu-item-modifiers-ours"
                            sx={{ px: 1.75, py: 1.25, display: "flex", gap: 1.5, alignItems: "center", flexWrap: "wrap" }}
                        >
                            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, flexGrow: 1, minWidth: 0 }}>{t("item.modifiers.ourChannels")}</Typography>
                            {canEditGroups ? (
                                <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={onEditGroups}
                                    disabled={disabled}
                                    sx={ADMIN_PILL_BUTTON_SX}
                                    data-testid="menu-item-modifiers-edit-groups"
                                >
                                    {t("item.modifiers.editGroups")}
                                </Button>
                            ) : (
                                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, width: "100%" }} data-testid="menu-item-modifiers-save-first">
                                    {t("item.modifiers.saveFirst")}
                                </Typography>
                            )}
                        </Box>
                    )}
                    {products.map(product => {
                        const size = keetaProductSizeName(product, group, t);
                        const linked = [...product.groups].sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
                        return (
                            <Box
                                key={product.id}
                                data-testid={`menu-item-modifiers-size-${product.id}`}
                                sx={{ px: 1.75, py: 1.25, display: "flex", gap: 1.5, alignItems: "flex-start" }}
                            >
                                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, mb: 0.75 }}>{size}</Typography>
                                    {linked.length === 0 ? (
                                        <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>{t("item.modifiers.none")}</Typography>
                                    ) : (
                                        <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap" }}>
                                            {linked.map(link => {
                                                const known = byId.get(link.groupId);
                                                const keetaOnly = known !== undefined && isCustomGroup(known);
                                                const name = link.displayName ?? link.code;
                                                return (
                                                    <Chip
                                                        key={link.groupId}
                                                        size="small"
                                                        variant={keetaOnly ? "outlined" : "filled"}
                                                        color={keetaOnly ? "warning" : "default"}
                                                        label={keetaOnly ? `${name} · ${t("item.modifiers.keetaOnly")}` : name}
                                                        data-testid={`menu-item-modifiers-group-${product.id}-${link.groupId}`}
                                                    />
                                                );
                                            })}
                                        </Box>
                                    )}
                                </Box>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={() => onEdit(product)}
                                    disabled={disabled}
                                    aria-label={t("item.modifiers.edit", { size })}
                                    sx={ADMIN_PILL_BUTTON_SX}
                                    data-testid={`menu-item-modifiers-edit-${product.id}`}
                                >
                                    {t("common.edit")}
                                </Button>
                            </Box>
                        );
                    })}
                </Box>
            )}
            {status === "idle" && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-item-modifiers-no-product">
                    {t("item.modifiers.noProduct")}
                </Typography>
            )}
            {status === "loading" && products.length === 0 && <CircularProgress size={22} data-testid="menu-item-modifiers-loading" />}
            {status === "error" && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-item-modifiers-error">
                    {t("item.channels.productsLoadFailed", { error: keetaProducts.error ?? t("common.requestFailed") })}
                </Typography>
            )}
        </FoldableCard>
    );
}
