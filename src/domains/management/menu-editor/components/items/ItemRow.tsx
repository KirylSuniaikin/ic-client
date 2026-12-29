import * as React from "react";
import { Box, ButtonBase, Chip, Typography } from "@mui/material";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";
import { useTranslation } from "react-i18next";
import { menuPhotoFor } from "../../../../../shared/utils/imageMap";
import { ADMIN_HAIRLINE, ADMIN_PAGE_BG, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import type { MenuItemGroupSummaryTO, SizeTO } from "../../types";
import { isFoodCostAboveLimit } from "../../../../../shared/utils/costFlags";
import { formatPercent } from "../../utils/costFormat";
import { sizeLabelKey } from "../../utils/menuLabels";
import { sizeKey, sortBySize } from "../../utils/menuRules";
import { categoryLabel } from "./categoryLabel";
import { SORTABLE_ROW_SX } from "../../../_shared/components/DragHandle";
import type { SortableRowProps } from "../../../_shared/hooks/useSortableList";

interface ItemRowProps {
    group: MenuItemGroupSummaryTO;
    /** The All chip is chosen, so the row names its category. */
    showCategory: boolean;
    /** How many branches the owner can see, which "On n of m branches" counts against. */
    scopeBranchCount: number;
    rowRef: (element: HTMLElement | null) => void;
    /** Makes the whole row carry it, like the handle. */
    rowProps: SortableRowProps;
    /** The drag handle; null while a reorder is not possible. */
    handle: React.ReactNode;
    onOpen: () => void;
}

/** The food cost of a size, only when every ingredient of it has a cost: a partial total would read as a low one. */
function completeFoodCost(size: SizeTO): number | null {
    return size.cost !== null && size.cost.complete ? size.cost.foodCostPercent : null;
}

/** One row of the items list: the photo, both names, a chip per size, where the item is on the menu and its flags. */
export function ItemRow({ group, showCategory, scopeBranchCount, rowRef, rowProps, handle, onOpen }: ItemRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const thumbnail = menuPhotoFor(group.name, group.photo ?? undefined);
    const visible = group.visibleBranchIds.length;
    const total = Math.max(scopeBranchCount, visible);
    let visibility: string;
    if (visible === 0) visibility = t("items.hiddenEverywhere");
    else if (visible >= total) visibility = t("items.onAllBranches");
    else visibility = t("items.onSomeBranches", { visible, total });
    const costIncomplete = group.sizes.some(size => size.cost === null || !size.cost.complete);

    return (
        <Box
            ref={rowRef}
            {...rowProps}
            data-testid={`menu-item-row-${group.groupId}`}
            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, pr: 0.5, ...(handle === null ? {} : SORTABLE_ROW_SX) }}
        >
            <ButtonBase
                onClick={onOpen}
                data-testid={`menu-item-open-${group.groupId}`}
                sx={{ flexGrow: 1, minWidth: 0, display: "flex", gap: 1.5, alignItems: "center", justifyContent: "flex-start", textAlign: "left", p: 1, borderRadius: 3 }}
            >
                {thumbnail ? (
                    <Box
                        component="img"
                        src={thumbnail}
                        alt=""
                        data-testid={`menu-item-thumb-${group.groupId}`}
                        sx={{ width: 56, height: 56, objectFit: "cover", borderRadius: 2, flexShrink: 0 }}
                    />
                ) : (
                    <Box
                        data-testid={`menu-item-no-thumb-${group.groupId}`}
                        sx={{ width: 56, height: 56, borderRadius: 2, flexShrink: 0, bgcolor: ADMIN_PAGE_BG, display: "grid", placeItems: "center", color: ADMIN_TEXT_MUTED }}
                    >
                        <ImageRoundedIcon />
                    </Box>
                )}
                <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{group.name}</Typography>
                    {group.nameAr && (
                        <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left" }}>
                            {group.nameAr}
                        </Typography>
                    )}
                    {showCategory && (
                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block" }} data-testid={`menu-item-category-${group.groupId}`}>
                            {categoryLabel(group.category, key => t(key))}
                        </Typography>
                    )}
                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                        {sortBySize(group.sizes).map(size => {
                            const key = sizeKey(size.size);
                            const foodCost = completeFoodCost(size);
                            const parts = [`${t(sizeLabelKey(size.size))} ${formatBd(size.price)}`];
                            if (size.keetaPrice !== null) parts.push(t("items.keetaPrice", { price: formatBd(size.keetaPrice) }));
                            const overLimit = isFoodCostAboveLimit(foodCost);
                            return (
                                <React.Fragment key={key}>
                                    <Chip
                                        size="small"
                                        label={
                                            foodCost === null ? (
                                                parts.join(" · ")
                                            ) : (
                                                <>
                                                    {`${parts.join(" · ")} · `}
                                                    <Box component="span" sx={overLimit ? { color: "error.main", fontWeight: 700 } : undefined}>
                                                        {t("items.foodCost", { percent: formatPercent(foodCost) })}
                                                    </Box>
                                                </>
                                            )
                                        }
                                        data-testid={`menu-item-size-${group.groupId}-${key}`}
                                        data-over-limit={overLimit ? "true" : undefined}
                                    />
                                    {size.keetaPrice === null && (
                                        <Chip
                                            size="small"
                                            color="warning"
                                            label={t("items.noKeetaPrice")}
                                            data-testid={`menu-item-no-keeta-${group.groupId}-${key}`}
                                        />
                                    )}
                                </React.Fragment>
                            );
                        })}
                        <Chip size="small" variant="outlined" label={visibility} data-testid={`menu-item-visibility-${group.groupId}`} />
                        {!group.onKeeta && (
                            <Chip size="small" variant="outlined" label={t("items.notOnKeeta")} data-testid={`menu-item-not-on-keeta-${group.groupId}`} />
                        )}
                        {group.bestSeller && (
                            <Chip size="small" color="primary" label={t("items.bestSeller")} data-testid={`menu-item-bestseller-${group.groupId}`} />
                        )}
                        {group.isNew && (
                            <Chip size="small" color="primary" label={t("items.isNew")} data-testid={`menu-item-new-${group.groupId}`} />
                        )}
                        {group.archived && (
                            <Chip size="small" variant="outlined" label={t("common.archived")} data-testid={`menu-item-archived-${group.groupId}`} />
                        )}
                        {costIncomplete && (
                            <Chip size="small" color="warning" label={t("items.costIncomplete")} data-testid={`menu-item-cost-incomplete-${group.groupId}`} />
                        )}
                    </Box>
                </Box>
            </ButtonBase>
            {handle}
        </Box>
    );
}
