import * as React from "react";
import { useCallback } from "react";
import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { MenuHint } from "../../../menu-editor/components/MenuHint";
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
                <Box sx={{ mb: 1 }}>
                    <MenuHint text={t("modifiers.option.nestedBlocked")} label={t("modifiers.option.nestedTitle")} testId="keeta-option-groups-blocked" />
                </Box>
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
        </Box>
    );
}
