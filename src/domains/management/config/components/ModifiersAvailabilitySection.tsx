import * as React from "react";
import { Alert, Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../_shared/components/AdminSwitch";
import { ADMIN_TEXT_MUTED } from "../../_shared/components/adminStyles";
import type { KeetaOptionGroupRows, OptionGroupRows } from "../hooks/useModifierAvailability";
import type { ModifierRow } from "../modifierAvailabilityTypes";

export interface ModifiersAvailabilitySectionProps {
    optionGroups: OptionGroupRows[];
    keetaGroups: KeetaOptionGroupRows[];
    branchName: string;
    allBranches: boolean;
    loadError: string | null;
    disabled: boolean;
    onAllBranchesChange(on: boolean): void;
    onToggleOption(id: number): void;
    onToggleKeetaOption(id: number): void;
}

type RowKind = "option" | "keeta";

interface RowProps {
    kind: RowKind;
    row: ModifierRow;
    disabled: boolean;
    onToggle(id: number): void;
}

function ModifierRowView({ kind, row, disabled, onToggle }: RowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <Box
            data-testid={`modifier-row-${kind}-${row.id}`}
            sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1.5, borderBottom: "1px solid #eee", py: 1 }}
        >
            <Typography variant="body1" sx={{ fontWeight: 500, flex: 1, minWidth: 0, overflowWrap: "anywhere", textAlign: "start" }}>
                {row.name}
            </Typography>
            <AdminSwitch
                checked={row.enabled}
                disabled={disabled}
                onChange={() => onToggle(row.id)}
                ariaLabel={t("modifierAvailability.switchLabel", { name: row.name })}
                testId={`modifier-switch-${kind}-${row.id}`}
            />
        </Box>
    );
}

function SubHeading({ testId, children }: { testId: string; children: React.ReactNode }): React.JSX.Element {
    return (
        <Typography
            variant="subtitle1"
            data-testid={testId}
            sx={{ mt: 2, fontWeight: "bold", color: ADMIN_TEXT_MUTED, overflowWrap: "anywhere" }}
        >
            {children}
        </Typography>
    );
}

/** The number of switch rows the section draws: group options and Keeta-only options, never headings. */
export function countModifierRows({ optionGroups, keetaGroups }: Pick<ModifiersAvailabilitySectionProps, "optionGroups" | "keetaGroups">): number {
    const count = (groups: { options: ModifierRow[] }[]): number => groups.reduce((total, group) => total + group.options.length, 0);
    return count(optionGroups) + count(keetaGroups);
}

/** The staff Modifiers block under the item groups, drawn inside the "Modifiers" foldable card (which owns the title). It draws nothing until there is something to show. */
export function ModifiersAvailabilitySection({
    optionGroups, keetaGroups, branchName, allBranches, loadError, disabled, onAllBranchesChange, onToggleOption, onToggleKeetaOption,
}: ModifiersAvailabilitySectionProps): React.JSX.Element | null {
    const { t } = useTranslation("menuAdmin");
    const hasKeeta = keetaGroups.some(group => group.options.length > 0);
    const shownGroups = optionGroups.filter(group => group.options.length > 0);
    if (shownGroups.length === 0 && !hasKeeta && loadError === null) return null;

    return (
        <Box data-testid="modifier-availability-section">
            <Box
                data-testid="modifier-all-branches-row"
                sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1.5, borderBottom: "1px solid #eee", py: 1 }}
            >
                <Typography variant="body1" sx={{ fontWeight: 500, flex: 1, minWidth: 0, overflowWrap: "anywhere", textAlign: "start" }}>
                    {t("modifierAvailability.allBranchesSwitch")}
                </Typography>
                <AdminSwitch
                    checked={allBranches}
                    disabled={disabled}
                    onChange={() => onAllBranchesChange(!allBranches)}
                    ariaLabel={t("modifierAvailability.allBranchesSwitch")}
                    testId="modifier-all-branches-switch"
                />
            </Box>
            <Typography variant="body2" data-testid="modifier-availability-note" sx={{ color: ADMIN_TEXT_MUTED, my: 1, overflowWrap: "anywhere" }}>
                {allBranches ? t("modifierAvailability.allBranches") : t("modifierAvailability.appliesToBranch", { branch: branchName })}
            </Typography>
            {loadError !== null && (
                <Alert severity="error" data-testid="modifier-availability-error" sx={{ overflowWrap: "anywhere" }}>
                    {loadError}
                </Alert>
            )}
            {shownGroups.map(group => (
                <Box key={group.groupId}>
                    <SubHeading testId={`modifier-option-group-${group.groupId}`}>{group.groupName}</SubHeading>
                    {group.options.map(row => (
                        <ModifierRowView key={row.key} kind="option" row={row} disabled={disabled} onToggle={onToggleOption} />
                    ))}
                </Box>
            ))}
            {hasKeeta && (
                <>
                    <SubHeading testId="modifier-subheading-keeta">{t("modifierAvailability.keetaOnly")}</SubHeading>
                    {keetaGroups.filter(group => group.options.length > 0).map(group => (
                        <Box key={group.groupId} data-testid={`modifier-keeta-group-${group.groupId}`}>
                            <Typography variant="body2" sx={{ mt: 1, fontWeight: 600, overflowWrap: "anywhere", textAlign: "start" }}>
                                {group.groupName}
                            </Typography>
                            {group.options.map(row => (
                                <ModifierRowView key={row.key} kind="keeta" row={row} disabled={disabled} onToggle={onToggleKeetaOption} />
                            ))}
                        </Box>
                    ))}
                </>
            )}
        </Box>
    );
}
