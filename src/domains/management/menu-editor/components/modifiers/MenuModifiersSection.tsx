import * as React from "react";
import { useState } from "react";
import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { AdminSegmentedControl } from "../../../_shared/components/AdminSegmentedControl";
import type { AdminSegmentOption } from "../../../_shared/components/AdminSegmentedControl";
import InfoHint from "../../../statistics/components/business/InfoHint";
import { GroupList } from "../../../keeta/components/modifiers/GroupList";
import { ProductList } from "../../../keeta/components/modifiers/ProductList";
import { KeetaStatusProvider } from "../../../keeta/context/KeetaStatusContext";
import { useKeetaGroupList } from "../../../keeta/hooks/useKeetaGroups";
import { useKeetaProductList } from "../../../keeta/hooks/useKeetaProductList";
import { useModifierGroups } from "../../hooks/useModifierGroups";
import { ModifierGroupsPanel } from "../modifier-groups/ModifierGroupsPanel";

export type ModifierPanel = "modifierGroups" | "groups" | "products";

const PANELS: ReadonlyArray<ModifierPanel> = ["modifierGroups", "groups", "products"];

/**
 * Menu → Modifiers: everything a customer can add to or change on an item, in one place. The modifier groups
 * (extras, drizzles and the rest, with their rules and where they apply), the Keeta choice groups with their
 * options, and which groups each item offers. A panel mounts at its first visit and stays mounted while
 * hidden, so a list read once is not read again on a switch; a Keeta panel never opened reads nothing.
 */
export function MenuModifiersSection(): React.JSX.Element {
    return (
        <KeetaStatusProvider>
            <ModifiersContent />
        </KeetaStatusProvider>
    );
}

function ModifiersContent(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const modifierGroups = useModifierGroups();
    const groups = useKeetaGroupList();
    const products = useKeetaProductList();
    const [panel, setPanel] = useState<ModifierPanel>("modifierGroups");
    const [visited, setVisited] = useState<ReadonlySet<ModifierPanel>>(() => new Set<ModifierPanel>(["modifierGroups"]));

    const options: AdminSegmentOption<ModifierPanel>[] = PANELS.map(key => ({
        value: key,
        label: t(`modifiers.tabs.${key}`),
        testId: `menu-modifiers-tab-${key}`,
    }));
    const choose = (next: ModifierPanel): void => {
        setPanel(next);
        setVisited(previous => (previous.has(next) ? previous : new Set(previous).add(next)));
    };

    return (
        <Box data-testid="menu-modifiers" sx={{ display: "grid", gap: 1.5, minWidth: 0 }}>
            {/* Full width up to a cap: a phone shares its width between the three segments instead of squeezing one. */}
            {/* The explanation sits behind an ⓘ beside the tabs: as a paragraph it pushed the list down on a phone. */}
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                <Box sx={{ flex: 1, maxWidth: 520, minWidth: 0 }}>
                    <AdminSegmentedControl
                        options={options}
                        value={panel}
                        onChange={choose}
                        ariaLabel={t("modifiers.ariaLabel")}
                        fullWidth
                        testId="menu-modifiers-tabs"
                    />
                </Box>
                <Box data-testid="menu-modifiers-hint" sx={{ display: "flex", flex: "none" }}>
                    <InfoHint text={t("modifiers.hint")} label={t("sections.modifiers")} />
                </Box>
            </Box>
            <Box hidden={panel !== "modifierGroups"} data-testid="menu-modifiers-panel-modifierGroups">
                <ModifierGroupsPanel list={modifierGroups} />
            </Box>
            {visited.has("groups") && (
                <Box hidden={panel !== "groups"} data-testid="menu-modifiers-panel-groups">
                    <GroupList list={groups} products={products} />
                </Box>
            )}
            {visited.has("products") && (
                <Box hidden={panel !== "products"} data-testid="menu-modifiers-panel-products">
                    <ProductList products={products} groups={groups} />
                </Box>
            )}
        </Box>
    );
}
