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
import type { UseAddonsResult } from "../../hooks/useAddons";
import { AddonsSection } from "../addons/AddonsSection";

export type ModifierPanel = "addons" | "groups" | "products";

const PANELS: ReadonlyArray<ModifierPanel> = ["addons", "groups", "products"];

/**
 * Menu → Modifiers: everything a customer can add to or change on an item, in one place. Extras and drizzles (our
 * own, on every channel), the choice groups with their options (the menu-built ones and the owner's own, which are
 * Keeta only for now), and which groups each item offers. A panel mounts at its first visit and stays mounted while
 * hidden, so a list read once is not read again on a switch; a panel never opened reads nothing.
 */
export function MenuModifiersSection({ addons }: { addons: UseAddonsResult }): React.JSX.Element {
    return (
        <KeetaStatusProvider>
            <ModifiersContent addons={addons} />
        </KeetaStatusProvider>
    );
}

function ModifiersContent({ addons }: { addons: UseAddonsResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const groups = useKeetaGroupList();
    const products = useKeetaProductList();
    const [panel, setPanel] = useState<ModifierPanel>("addons");
    const [visited, setVisited] = useState<ReadonlySet<ModifierPanel>>(() => new Set<ModifierPanel>(["addons"]));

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
            <Box hidden={panel !== "addons"} data-testid="menu-modifiers-panel-addons">
                <AddonsSection addons={addons} />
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
