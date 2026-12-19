import * as React from "react";
import { Box, ButtonBase, Chip, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { ModifierGroupSummaryTO } from "../../modifierGroupTypes";
import { describeAppliesTo, describePerOption, describeRule, modifierGroupChips } from "../../utils/modifierGroupText";

interface ModifierGroupRowProps {
    group: ModifierGroupSummaryTO;
    rowRef: (element: HTMLElement | null) => void;
    /** The drag handle; null while a reorder is not possible. */
    handle: React.ReactNode;
    onOpen: () => void;
}

export function ModifierGroupRow({ group, rowRef, handle, onOpen }: ModifierGroupRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const rule = describeRule(group);
    const perOption = describePerOption(group.maxPerOption);
    const appliesTo = describeAppliesTo(group.attachments);
    const chips = modifierGroupChips(group);
    const ruleText = [t(rule.key, rule.values), perOption === null ? null : t(perOption.key, perOption.values)]
        .filter((sentence): sentence is string => sentence !== null)
        .join(". ");

    return (
        <Box
            ref={rowRef}
            data-testid={`modifier-group-row-${group.id}`}
            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, pr: 0.5, minWidth: 0 }}
        >
            <ButtonBase
                onClick={onOpen}
                data-testid={`modifier-group-open-${group.id}`}
                sx={{ flexGrow: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "flex-start", textAlign: "left", p: 1.25, borderRadius: 3 }}
            >
                <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{group.name}</Typography>
                    {group.nameAr && (
                        <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left", wordBreak: "break-word" }}>
                            {group.nameAr}
                        </Typography>
                    )}
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT, mt: 0.25, wordBreak: "break-word" }} data-testid={`modifier-group-rule-${group.id}`}>
                        {ruleText}
                    </Typography>
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, wordBreak: "break-word" }} data-testid={`modifier-group-applies-${group.id}`}>
                        {t(appliesTo.key, appliesTo.values)}
                    </Typography>
                    {(chips.keetaOnly || chips.off || chips.archived) && (
                        <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                            {chips.keetaOnly && (
                                <Chip size="small" label={t("modifierGroups.chip.keetaOnly")} data-testid={`modifier-group-keeta-only-${group.id}`} />
                            )}
                            {chips.off && (
                                <Chip size="small" variant="outlined" label={t("modifierGroups.chip.off")} data-testid={`modifier-group-off-${group.id}`} />
                            )}
                            {chips.archived && (
                                <Chip size="small" variant="outlined" label={t("common.archived")} data-testid={`modifier-group-archived-${group.id}`} />
                            )}
                        </Box>
                    )}
                </Box>
            </ButtonBase>
            {handle}
        </Box>
    );
}
