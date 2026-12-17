import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { useTranslation } from "react-i18next";
import { LoadingIndicator } from "../../../../shared/components/LoadingIndicator";
import { ADMIN_TABS_SX } from "../../_shared/components/adminStyles";
import { AggregatorsSection } from "../../menu-editor/components/aggregators/AggregatorsSection";
import { useKeetaStatus } from "../hooks/useKeetaStatus";
import { KeetaModifiersTab } from "./modifiers/KeetaModifiersTab";
import { KeetaStatusTab } from "./status/KeetaStatusTab";
import { KeetaSyncHistory } from "./status/KeetaSyncHistory";

type KeetaSubTab = "status" | "menu" | "modifiers" | "history";

const SUB_TABS: ReadonlyArray<KeetaSubTab> = ["status", "menu", "modifiers", "history"];

/**
 * The Keeta tab of the Aggregators screen: Status, Menu (check, send), Modifiers (choice groups) and Sync
 * history. The status is read once here for Status and Sync history; Menu and Modifiers read their own data. A panel mounts at its first visit and
 * stays mounted while hidden, so a check or a review survives a switch of sub-tab. OWNER-only is decided by
 * whoever mounts this.
 */
export function KeetaAggregatorTab(): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const keeta = useKeetaStatus();
    const { status } = keeta;
    const [tab, setTab] = useState<KeetaSubTab>("status");
    const [visited, setVisited] = useState<ReadonlySet<KeetaSubTab>>(() => new Set<KeetaSubTab>(["status"]));

    const select = (next: KeetaSubTab): void => {
        setTab(next);
        setVisited(previous => (previous.has(next) ? previous : new Set(previous).add(next)));
    };

    const statusGate = (content: (loaded: NonNullable<typeof status>) => React.ReactNode): React.ReactNode => (
        <>
            {keeta.error && (
                <Alert
                    severity="error"
                    sx={{ mb: 2 }}
                    data-testid="keeta-status-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void keeta.reload()} disabled={keeta.loading}>
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("status.loadFailed", { error: keeta.error })}
                </Alert>
            )}
            {status === null ? !keeta.error && <LoadingIndicator minHeight={240} /> : content(status)}
        </>
    );

    return (
        <Box data-testid="keeta-aggregator-tab">
            <Box sx={{ pb: 1.5, overflowX: "auto", whiteSpace: "nowrap" }}>
                <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={tab}
                    // MUI types the emitted value as `any`; the buttons only emit a KeetaSubTab, and a
                    // click on the selected one emits null, which keeps the tab where it is.
                    onChange={(_, next: KeetaSubTab | null) => {
                        if (next !== null) select(next);
                    }}
                    sx={ADMIN_TABS_SX}
                >
                    {SUB_TABS.map(key => (
                        <ToggleButton key={key} value={key} data-testid={`keeta-tab-${key}`}>{t(`tabs.${key}`)}</ToggleButton>
                    ))}
                </ToggleButtonGroup>
            </Box>

            {status && !status.enabled && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="keeta-disabled-banner">
                    {t("disabledBanner")}
                </Alert>
            )}

            {visited.has("status") && (
                <Box hidden={tab !== "status"} data-testid="keeta-panel-status">
                    {statusGate(loaded => <KeetaStatusTab status={loaded} keeta={keeta} />)}
                </Box>
            )}
            {visited.has("menu") && (
                <Box hidden={tab !== "menu"} data-testid="keeta-panel-menu">
                    <AggregatorsSection />
                </Box>
            )}
            {visited.has("modifiers") && (
                <Box hidden={tab !== "modifiers"} data-testid="keeta-panel-modifiers">
                    <KeetaModifiersTab />
                </Box>
            )}
            {visited.has("history") && (
                <Box hidden={tab !== "history"} data-testid="keeta-panel-history">
                    {statusGate(loaded => <KeetaSyncHistory shops={loaded.shops} />)}
                </Box>
            )}
        </Box>
    );
}
