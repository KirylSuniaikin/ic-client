import * as React from "react";
import { Box, Chip } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { ModifierGroupSummaryTO } from "../../modifierGroupTypes";
import { describePerOption, describeRule, modifierGroupChips, soldWithText } from "../../utils/modifierGroupText";
import { SheetRow } from "./SheetRow";

interface ModifierGroupRowProps {
    group: ModifierGroupSummaryTO;
    rowRef: (element: HTMLElement | null) => void;
    /** The drag handle while the list is being reordered; null otherwise. */
    handle: React.ReactNode;
    onOpen: () => void;
}

/** One group of the list: its name, then its rule and where it is sold. */
export function ModifierGroupRow({ group, rowRef, handle, onOpen }: ModifierGroupRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const rule = describeRule(group);
    const perOption = describePerOption(group.maxPerOption);
    const chips = modifierGroupChips(group);
    const summary = [
        t(rule.key, rule.values),
        ...(perOption === null ? [] : [t(perOption.key, perOption.values)]),
        soldWithText(group.attachments, (key, values) => t(key, values)),
    ].join(" · ");

    return (
        <Box ref={rowRef} data-testid={`modifier-group-row-${group.id}`} sx={{ display: "flex", alignItems: "center", minWidth: 0 }}>
            <SheetRow
                title={group.name}
                chips={
                    <>
                        {chips.keetaOnly && (
                            <Chip component="span" size="small" label={t("modifierGroups.chip.keetaOnly")} data-testid={`modifier-group-keeta-only-${group.id}`} />
                        )}
                        {chips.off && (
                            <Chip component="span" size="small" variant="outlined" label={t("modifierGroups.chip.off")} data-testid={`modifier-group-off-${group.id}`} />
                        )}
                        {chips.archived && (
                            <Chip component="span" size="small" variant="outlined" label={t("common.archived")} data-testid={`modifier-group-archived-${group.id}`} />
                        )}
                    </>
                }
                summary={summary}
                muted={chips.off || chips.archived}
                onOpen={handle === null ? onOpen : undefined}
                testId={`modifier-group-open-${group.id}`}
                summaryTestId={`modifier-group-summary-${group.id}`}
            />
            {handle !== null && <Box sx={{ pr: 1, "& .MuiIconButton-root": { width: 40, height: 40 } }}>{handle}</Box>}
        </Box>
    );
}
