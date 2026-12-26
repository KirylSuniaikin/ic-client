import * as React from "react";
import { Alert, Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ADMIN_HAIRLINE, ADMIN_TEXT } from "../../../_shared/components/adminStyles";
import type { BranchSwitchDraft } from "../../utils/optionBranchPlan";

interface OptionBranchSwitchesProps {
    branches: readonly BranchSwitchDraft[];
    /** On when every branch is. */
    allBranches: boolean;
    /** Saving: the switches stay as they are until the writes answer. */
    disabled: boolean;
    /** The option was saved but a branch write was refused. */
    error: string | null;
    onBranch: (branchId: string, available: boolean) => void;
    onAll: (available: boolean) => void;
}

interface SwitchLineProps {
    label: string;
    checked: boolean;
    disabled: boolean;
    onChange: (next: boolean) => void;
    testId: string;
    bold?: boolean;
}

function SwitchLine({ label, checked, disabled, onChange, testId, bold = false }: SwitchLineProps): React.JSX.Element {
    return (
        <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 1, minHeight: 40, minWidth: 0, cursor: disabled ? "default" : "pointer" }}>
            <AdminSwitch size="small" checked={checked} disabled={disabled} onChange={onChange} ariaLabel={label} testId={testId} />
            <Typography variant="body2" sx={{ color: ADMIN_TEXT, fontWeight: bold ? 700 : 400, wordBreak: "break-word", minWidth: 0 }}>
                {label}
            </Typography>
        </Box>
    );
}

/** Where the option is on sale: one switch per branch and an "All branches" master. Written when the option is saved. */
export function OptionBranchSwitches({ branches, allBranches, disabled, error, onBranch, onAll }: OptionBranchSwitchesProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <Box data-testid="menu-modifier-option-branches" sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, mb: 0.75 }}>{t("modifierGroups.option.branches")}</Typography>
            {error !== null && (
                <Alert severity="error" sx={{ mb: 1 }} data-testid="menu-modifier-option-branch-error">
                    {error}
                </Alert>
            )}
            <Box sx={{ display: "grid", border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, px: 1.5, py: 0.5, minWidth: 0 }}>
                <SwitchLine
                    bold
                    label={t("modifierGroups.option.branchesAll")}
                    checked={allBranches}
                    disabled={disabled}
                    onChange={onAll}
                    testId="menu-modifier-option-branches-all"
                />
                {branches.map(branch => (
                    <SwitchLine
                        key={branch.branchId}
                        label={branch.branchName}
                        checked={branch.available}
                        disabled={disabled}
                        onChange={next => onBranch(branch.branchId, next)}
                        testId={`menu-modifier-option-branch-${branch.branchId}`}
                    />
                ))}
            </Box>
        </Box>
    );
}
