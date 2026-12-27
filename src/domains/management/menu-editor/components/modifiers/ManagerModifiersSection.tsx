import * as React from "react";
import { Box } from "@mui/material";
import { useModifierGroups } from "../../hooks/useModifierGroups";
import { ModifierGroupsPanel } from "../modifier-groups/ModifierGroupsPanel";

/**
 * Menu → Modifiers for a manager: the modifier groups panel alone. The Keeta choice groups and items panels
 * (and their providers) read /api/keeta/admin/**, which a manager cannot call, so none of them mount.
 */
export function ManagerModifiersSection(): React.JSX.Element {
    const modifierGroups = useModifierGroups();
    return (
        <Box data-testid="menu-modifiers" sx={{ minWidth: 0 }}>
            <ModifierGroupsPanel list={modifierGroups} />
        </Box>
    );
}
