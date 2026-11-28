import * as React from "react";
import { useCallback } from "react";
import { Alert, Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { KeetaGroupSummaryTO } from "../../types";
import { isNestedLinkLocked } from "../../utils/modifierLinks";
import { GroupLinkPicker } from "./GroupLinkPicker";

interface NestedGroupsFieldProps {
    /** Every choice group there is, to name the opened ones and to offer the rest. */
    groups: KeetaGroupSummaryTO[];
    /** The group the option is in: never offered, since an option cannot open its own group. */
    optionGroup: KeetaGroupSummaryTO;
    /** The opened groups' ids, in the order the customer sees them. */
    linkedIds: number[];
    onChange: (ids: number[]) => void;
    /** The option is bound to a product, which Keeta does not allow together with nested groups. */
    blocked: boolean;
    disabled: boolean;
}

/** The groups an option opens once it is chosen (Keeta's second layer). Seeded links under a seeded option are locked (K2). */
export function NestedGroupsField({ groups, optionGroup, linkedIds, onChange, blocked, disabled }: NestedGroupsFieldProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const isLocked = useCallback((nested: KeetaGroupSummaryTO): boolean => isNestedLinkLocked(optionGroup, nested), [optionGroup]);

    return (
        <Box>
            {blocked && (
                <Alert severity="info" sx={{ mb: 1.5 }} data-testid="keeta-option-groups-blocked">
                    {t("modifiers.option.nestedBlocked")}
                </Alert>
            )}
            <GroupLinkPicker
                groups={groups}
                linkedIds={linkedIds}
                onChange={onChange}
                isLocked={isLocked}
                excludeIds={[optionGroup.id]}
                disabled={disabled || blocked}
                testId="keeta-option-groups"
            />
            {/* Below the picker, as CategorySheet places its hints, so it never reads as part of the section title. */}
            <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mt: 0.75 }}>
                {t("modifiers.option.nestedHint")}
            </Typography>
        </Box>
    );
}
