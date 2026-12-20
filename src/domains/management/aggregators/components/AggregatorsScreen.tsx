import * as React from "react";
import { useState } from "react";
import { Box, Dialog, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_PAGE_BG, ADMIN_TABS_SX } from "../../_shared/components/adminStyles";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { KeetaAggregatorTab } from "../../keeta/components/KeetaAggregatorTab";

type AggregatorKey = "keeta";

interface AggregatorTab {
    key: AggregatorKey;
    /** A key of the keetaAdmin namespace, the aggregator's own vocabulary. */
    labelKey: string;
}

// One entry and one panel per channel: adding another is a line here and a case in the panel below.
const AGGREGATOR_TABS: ReadonlyArray<AggregatorTab> = [{ key: "keeta", labelKey: "title" }];

interface AggregatorsScreenProps {
    open: boolean;
    onClose: () => void;
}

/**
 * The owner's Channels screen: how we connect to each delivery channel, one tab per channel. Today that is Keeta:
 * its stores, hours, menu sync state and history, and the technical settings. What we sell (the menu, its
 * modifiers and the Sync to channels button) lives on the Menu screen. OWNER-only is decided by whoever mounts this.
 */
export function AggregatorsScreen({ open, onClose }: AggregatorsScreenProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { t: tKeeta } = useTranslation("keetaAdmin");
    const [selected, setSelected] = useState<AggregatorKey>("keeta");

    return (
        <Dialog
            fullScreen
            open={open}
            onClose={onClose}
            PaperProps={{ sx: { backgroundColor: ADMIN_PAGE_BG } }}
            data-testid="aggregators-screen"
        >
            <ManagementTopBar title={t("screens.aggregators")} onBack={onClose} />
            <Box sx={{ maxWidth: 1000, width: "100%", mx: "auto", px: { xs: 1.5, sm: 3 }, py: { xs: 1.5, sm: 2.5 }, boxSizing: "border-box" }}>
                <Box sx={{ pb: 1.5, overflowX: "auto", whiteSpace: "nowrap" }}>
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={selected}
                        // MUI types the emitted value as `any`; the buttons only emit an AggregatorKey, and a
                        // click on the selected one emits null, which keeps the tab where it is.
                        onChange={(_, next: AggregatorKey | null) => {
                            if (next !== null) setSelected(next);
                        }}
                        sx={ADMIN_TABS_SX}
                    >
                        {AGGREGATOR_TABS.map(tab => (
                            <ToggleButton key={tab.key} value={tab.key} data-testid={`aggregators-tab-${tab.key}`}>
                                {tKeeta(tab.labelKey)}
                            </ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                </Box>
                {selected === "keeta" && <KeetaAggregatorTab />}
            </Box>
        </Dialog>
    );
}
