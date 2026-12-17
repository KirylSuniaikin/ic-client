import * as React from "react";
import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { useManagementBranchScope } from "../../../_shared/context/ManagementBranchScope";
import type { UseKeetaStatusResult } from "../../hooks/useKeetaStatus";
import { KeetaStoreStatusCard } from "../../store/KeetaStoreStatusCard";
import type { KeetaStatusTO } from "../../types";
import { KeetaConnectionTestCard } from "./KeetaConnectionTestCard";
import { KeetaHoursCard } from "./KeetaHoursCard";
import { KeetaIntegrationCard } from "./KeetaIntegrationCard";
import { KeetaShopsCard } from "./KeetaShopsCard";
import { KeetaSyncHistory } from "./KeetaSyncHistory";
import { KeetaWebhooksCard } from "./KeetaWebhooksCard";

interface KeetaStatusTabProps {
    status: KeetaStatusTO;
    keeta: UseKeetaStatusResult;
    /** The menu sync card, shown right below the stores' open/pause cards. */
    menu?: React.ReactNode;
}

/**
 * Everything about the Keeta connection, in the order the owner needs it: the stores' open/pause, the menu sync,
 * the store ↔ branch mapping, the opening hours, the sync history, and the rarely used technical settings folded
 * at the bottom. Renders the shared status read and wires its actions; it owns no state of its own.
 */
export function KeetaStatusTab({ status, keeta, menu }: KeetaStatusTabProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { branches } = useManagementBranchScope();
    const { reload } = keeta;
    const reloadStatus = React.useCallback((): void => {
        void reload();
    }, [reload]);

    return (
        <Box data-testid="keeta-status-tab" sx={{ display: "grid", gap: 2 }}>
            {status.stores.map(store => (
                <KeetaStoreStatusCard
                    key={store.state.shopId}
                    shop={store.state}
                    showShopName={status.stores.length > 1}
                    onChanged={() => reloadStatus()}
                />
            ))}
            {menu}
            <KeetaShopsCard
                shops={status.shops}
                branches={branches}
                mappingShopId={keeta.mappingShopId}
                mappingFailure={keeta.mappingFailure}
                onMap={(shopId, branchId) => void keeta.mapShopToBranch(shopId, branchId)}
            />
            {status.stores.map(store => (
                <KeetaHoursCard key={store.state.shopId} store={store} onPushed={reloadStatus} />
            ))}
            <KeetaSyncHistory shops={status.shops} />
            <FoldableCard
                title={t("channel.technical")}
                subtitle={t("channel.technicalHint")}
                memoryKey="keetaAdmin.section.technical"
                defaultExpanded={false}
                lazy
                testId="keeta-technical"
            >
                <Box sx={{ display: "grid", gap: 2 }}>
                    <KeetaIntegrationCard status={status} tokenRefresh={keeta.tokenRefresh} />
                    <KeetaConnectionTestCard test={keeta.connectionTest} onRun={() => void keeta.runConnectionTest()} />
                    <KeetaWebhooksCard lastReceivedByEvent={status.lastReceivedByEvent} inboxCounts={status.inboxCounts} />
                </Box>
            </FoldableCard>
        </Box>
    );
}
