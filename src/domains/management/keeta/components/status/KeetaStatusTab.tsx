import * as React from "react";
import { Box } from "@mui/material";
import { useManagementBranchScope } from "../../../_shared/context/ManagementBranchScope";
import type { UseKeetaStatusResult } from "../../hooks/useKeetaStatus";
import { KeetaStoreStatusCard } from "../../store/KeetaStoreStatusCard";
import type { KeetaStatusTO } from "../../types";
import { KeetaConnectionTestCard } from "./KeetaConnectionTestCard";
import { KeetaHoursCard } from "./KeetaHoursCard";
import { KeetaIntegrationCard } from "./KeetaIntegrationCard";
import { KeetaShopsCard } from "./KeetaShopsCard";
import { KeetaWebhooksCard } from "./KeetaWebhooksCard";

interface KeetaStatusTabProps {
    status: KeetaStatusTO;
    keeta: UseKeetaStatusResult;
}

/**
 * The Status tab: renders the shared status read and wires its actions; it owns no state of its own.
 */
export function KeetaStatusTab({ status, keeta }: KeetaStatusTabProps): React.JSX.Element {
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
            <KeetaIntegrationCard status={status} tokenRefresh={keeta.tokenRefresh} />
            <KeetaShopsCard
                shops={status.shops}
                branches={branches}
                mappingShopId={keeta.mappingShopId}
                mappingFailure={keeta.mappingFailure}
                onMap={(shopId, branchId) => void keeta.mapShopToBranch(shopId, branchId)}
            />
            <KeetaConnectionTestCard test={keeta.connectionTest} onRun={() => void keeta.runConnectionTest()} />
            <KeetaWebhooksCard lastReceivedByEvent={status.lastReceivedByEvent} inboxCounts={status.inboxCounts} />
            {status.stores.map(store => (
                <KeetaHoursCard key={store.state.shopId} store={store} onPushed={reloadStatus} />
            ))}
        </Box>
    );
}
