import * as React from "react";
import { Box, Chip, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { useManagementBranchScope } from "../../../_shared/context/ManagementBranchScope";
import type { UseItemFormResult } from "../../hooks/useItemForm";
import type { BranchVisibilityTO, SizeDetailTO } from "../../types";
import { sizeLabelKey } from "../../utils/menuLabels";
import { PIZZA_SIZES, sizeKey } from "../../utils/menuRules";
import { ItemSwitchRow } from "./ItemSwitchRow";

// Outside the component so the disabled switches of a new item get the same function on every render.
const NO_CHANGE = (): void => undefined;

function sizeRank(letter: string): number {
    const index = PIZZA_SIZES.findIndex(size => size === letter);
    return index === -1 ? PIZZA_SIZES.length : index;
}

/** Where the item is on the menu, one row per branch: a switch for the owner and, beside it, what the branch's stock says. */
export function ItemBranchesCard({ form }: { form: UseItemFormResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const scope = useManagementBranchScope();
    const { group, draft } = form;
    const locked = form.readOnly || form.submitting;

    // The chip is read-only and describes the branch as stored, not the switch as the owner has it now.
    const statusOf = (branch: BranchVisibilityTO, sizes: readonly SizeDetailTO[]): { label: string; soldOut: boolean } | null => {
        if (!branch.active) return { label: t("item.branchInactive"), soldOut: false };
        if (!branch.visible) return null;
        const unavailable = branch.unavailableSizes;
        if (unavailable.length === 0) return { label: t("item.branchAvailable"), soldOut: false };
        // A single-size item is sold out as a whole, however the server names its one size.
        const allOut = sizes.every(row => row.size === null) || sizes.every(row => unavailable.includes(sizeKey(row.size)));
        if (allOut) return { label: t("item.branchSoldOut"), soldOut: true };
        const names = [...unavailable].sort((first, second) => sizeRank(first) - sizeRank(second)).map(letter => {
            const known = PIZZA_SIZES.find(size => size === letter);
            return known === undefined ? letter : t(sizeLabelKey(known));
        });
        return { label: t("item.branchSoldOutSizes", { sizes: names.join(", ") }), soldOut: true };
    };

    return (
        <FoldableCard title={t("item.branches")} testId="menu-item-branches">
            <Box sx={{ display: "grid", gap: 1 }}>
                {group === null
                    ? scope.branches.map(branch => (
                        <ItemSwitchRow
                            key={branch.id}
                            label={branch.branchName}
                            ariaLabel={t("item.onTheMenu", { branch: branch.branchName })}
                            checked={false}
                            disabled
                            onChange={NO_CHANGE}
                            testId={`menu-item-branch-${branch.id}`}
                        />
                    ))
                    : group.branches.map(branch => {
                        const status = statusOf(branch, group.sizes);
                        return (
                            <ItemSwitchRow
                                key={branch.branchId}
                                label={branch.branchName}
                                ariaLabel={t("item.onTheMenu", { branch: branch.branchName })}
                                checked={draft.visibleBranchIds.includes(branch.branchId)}
                                disabled={locked}
                                onChange={checked => form.toggleBranch(branch.branchId, checked)}
                                testId={`menu-item-branch-${branch.branchId}`}
                            >
                                {status !== null && (
                                    <Chip
                                        size="small"
                                        variant="outlined"
                                        color={status.soldOut ? "warning" : "default"}
                                        label={status.label}
                                        data-testid={`menu-item-branch-status-${branch.branchId}`}
                                    />
                                )}
                            </ItemSwitchRow>
                        );
                    })}
            </Box>
            {group === null && (
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mt: 0.75 }} data-testid="menu-item-branches-hidden">
                    {t("item.hiddenUntilOn")}
                </Typography>
            )}
        </FoldableCard>
    );
}
