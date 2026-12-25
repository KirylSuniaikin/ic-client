import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Box, Button } from "@mui/material";
import ErrorSnackbar from "../../../../shared/components/ErrorSnackbar";
import {
    advanceStationUnit,
    allDoneStationOrder,
    dismissStationUnit,
    remakeStationUnit,
    StationConflictError,
    undoStationUnit,
} from "../../../../shared/api/stations";
import { logger } from "../../../../shared/utils/logger";
import { useStationView } from "../hooks/useStationView";
import { ticketsForStation } from "../utils/stationSelectors";
import ProductionStation from "./ProductionStation";
import HandoffStation from "./HandoffStation";
import type { Order } from "../../../order/types";
import type { ProductionStage, StationKey, StationOrder, StationUnit } from "../types";

type Props = {
    branchId: string;
    station: StationKey;
    /** The board orders the hand-over station joins by id (flag F1). */
    orders: Order[];
    /** The existing dough element, built by the page; shown only when the branch switch is on. */
    doughSection: ReactNode;
    onPay: (order: Order) => void;
    onPickedUp: (order: Order) => void;
    /** A station call was refused with 403: the page re-reads the branch flag and may fall back to the board. */
    onStationsForbidden: () => void;
};

/** The workstation's card area: exactly one station at a time. The dropdown lives in the top bar. */
export default function StationScreen({ branchId, station, orders, doughSection, onPay, onPickedUp, onStationsForbidden }: Props): JSX.Element {
    const { orders: stationOrders, settings, error: loadError, applyOrder, reload } = useStationView(branchId, true, onStationsForbidden);
    const [actionError, setActionError] = useState<string>("");

    const tickets = useMemo(() => ticketsForStation(stationOrders, station), [stationOrders, station]);

    // A 409 carries the fresh order: applying it silently is the whole recovery (the screen was stale).
    const run = useCallback(async (call: () => Promise<StationOrder>): Promise<void> => {
        try {
            applyOrder(await call());
        } catch (e) {
            if (e instanceof StationConflictError) {
                if (e.order !== null) applyOrder(e.order);
                else await reload();
                return;
            }
            logger.error("Station action failed:", e);
            setActionError(e instanceof Error ? e.message : "Station action failed");
            // After S3 clears a flipped-off branch's rows an action 404s; the view reload then 403s into onStationsForbidden.
            await reload();
        }
    }, [applyOrder, reload]);

    const advance = useCallback((u: StationUnit): Promise<void> => run(() => advanceStationUnit(u.unitId, u.stage)), [run]);
    const undo = useCallback((u: StationUnit): Promise<void> => run(() => undoStationUnit(u.unitId, u.stage)), [run]);
    const remake = useCallback((u: StationUnit): Promise<void> => run(() => remakeStationUnit(u.unitId, u.stage)), [run]);
    const dismiss = useCallback((u: StationUnit): Promise<void> => run(() => dismissStationUnit(u.unitId)), [run]);
    const allDone = useCallback((o: StationOrder, stage: ProductionStage): Promise<void> => run(() => allDoneStationOrder(o.orderId, stage)), [run]);

    return (
        <Box data-testid="station-screen" sx={{ boxSizing: "border-box", backgroundColor: "#fbfaf6", minHeight: "100vh", width: "100%", p: 1 }}>
            {loadError !== null && (
                <Alert
                    severity="error"
                    data-testid="station-load-error"
                    action={<Button color="inherit" size="small" onClick={(): void => { void reload(); }}>Retry</Button>}
                    sx={{ mb: 1 }}
                >
                    {loadError}
                </Alert>
            )}
            {station === "HANDOFF" ? (
                <HandoffStation tickets={tickets} orders={orders} onPay={onPay} onPickedUp={onPickedUp} />
            ) : (
                <ProductionStation
                    station={station}
                    tickets={tickets}
                    advance={advance}
                    undo={undo}
                    remake={remake}
                    allDone={allDone}
                    dismiss={dismiss}
                    doughWidget={settings.doughWidgetEnabled ? doughSection : null}
                />
            )}
            <ErrorSnackbar open={actionError !== ""} message={actionError} severity="error" handleClose={() => setActionError("")} />
        </Box>
    );
}
