import * as React from "react";
import { Alert, Box, Button } from "@mui/material";
import { useTranslation } from "react-i18next";
import { LoadingIndicator } from "../../../../shared/components/LoadingIndicator";
import { AggregatorsSection } from "../../menu-editor/components/aggregators/AggregatorsSection";
import { useKeetaStatus } from "../hooks/useKeetaStatus";
import { KeetaCard } from "./KeetaCard";
import { KeetaStatusTab } from "./status/KeetaStatusTab";

/**
 * Keeta's card of the Channels screen: one page with the stores' open/pause, the menu sync state per store (with
 * "what's live on Keeta"), the store ↔ branch mapping, the hours, the sync history and the technical settings.
 * The modifiers moved to Menu → Modifiers, and the one Sync to channels button to the Menu screen. OWNER-only is
 * decided by whoever mounts this.
 */
export function KeetaAggregatorTab(): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { t: tMenu } = useTranslation("menuAdmin");
    const keeta = useKeetaStatus();
    const { status } = keeta;

    const menu = (
        <KeetaCard title={t("channel.menuTitle")} subtitle={`${t("channel.menuHint")} ${tMenu("aggregators.caption")}`} testId="keeta-channel-menu">
            <AggregatorsSection />
        </KeetaCard>
    );

    return (
        <Box data-testid="keeta-aggregator-tab">
            {status && !status.enabled && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="keeta-disabled-banner">
                    {t("disabledBanner")}
                </Alert>
            )}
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
            {status === null ? (
                // The menu sync reads its own stores, so it still works while the status cannot be read.
                <Box sx={{ display: "grid", gap: 2 }}>
                    {!keeta.error && <LoadingIndicator minHeight={240} />}
                    {keeta.error && menu}
                </Box>
            ) : (
                <KeetaStatusTab status={status} keeta={keeta} menu={menu} />
            )}
        </Box>
    );
}
