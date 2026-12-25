import * as React from "react";
import { Alert, Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../_shared/components/AdminSwitch";
import { ADMIN_TEXT_MUTED } from "../../_shared/components/adminStyles";
import type { KeetaOptionGroupRows } from "../hooks/useModifierAvailability";
import type { ModifierRow } from "../modifierAvailabilityTypes";

export interface LegacyModifiersAvailabilitySectionProps {
    extras: ModifierRow[];
    drizzles: ModifierRow[];
    keetaGroups: KeetaOptionGroupRows[];
    loadError: string | null;
    disabled: boolean;
    onToggleExtra(id: number): void;
    onToggleDrizzle(id: number): void;
    onToggleKeetaOption(id: number): void;
}

type RowKind = "extra" | "drizzle" | "keeta";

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

/** The number of switch rows the section draws: extras, drizzles and Keeta-only options, never headings. */
export function countLegacyModifierRows({ extras, drizzles, keetaGroups }: Pick<LegacyModifiersAvailabilitySectionProps, "extras" | "drizzles" | "keetaGroups">): number {
    return extras.length + drizzles.length + keetaGroups.reduce((total, group) => total + group.options.length, 0);
}

/** The staff Modifiers block shown while modifier groups are switched off, drawn inside the "Modifiers" foldable card (which owns the title). It draws nothing until there is something to show. */
export function LegacyModifiersAvailabilitySection({
    extras, drizzles, keetaGroups, loadError, disabled, onToggleExtra, onToggleDrizzle, onToggleKeetaOption,
}: LegacyModifiersAvailabilitySectionProps): React.JSX.Element | null {
    const { t } = useTranslation("menuAdmin");
    const hasKeeta = keetaGroups.some(group => group.options.length > 0);
    if (extras.length === 0 && drizzles.length === 0 && !hasKeeta && loadError === null) return null;

    return (
        <Box data-testid="modifier-availability-section">
            <Typography variant="body2" data-testid="modifier-availability-note" sx={{ color: ADMIN_TEXT_MUTED, mb: 1 }}>
                {t("modifierAvailability.allBranches")}
            </Typography>
            {loadError !== null && (
                <Alert severity="error" data-testid="modifier-availability-error" sx={{ overflowWrap: "anywhere" }}>
                    {loadError}
                </Alert>
            )}
            {extras.length > 0 && (
                <>
                    <SubHeading testId="modifier-subheading-extras">{t("modifierAvailability.extras")}</SubHeading>
                    {extras.map(row => (
                        <ModifierRowView key={row.key} kind="extra" row={row} disabled={disabled} onToggle={onToggleExtra} />
                    ))}
                </>
            )}
            {drizzles.length > 0 && (
                <>
                    <SubHeading testId="modifier-subheading-drizzles">{t("modifierAvailability.drizzles")}</SubHeading>
                    {drizzles.map(row => (
                        <ModifierRowView key={row.key} kind="drizzle" row={row} disabled={disabled} onToggle={onToggleDrizzle} />
                    ))}
                </>
            )}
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
