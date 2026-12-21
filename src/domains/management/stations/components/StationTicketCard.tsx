import { useEffect, useState } from "react";
import { Box, Button } from "@mui/material";
import { toEpochMsBahrain } from "../../../../shared/utils/timeUtils";
import { lineState, orderedUnits } from "../utils/stationSelectors";
import StationLine from "./StationLine";
import type { ProductionStage, StationOrder, StationUnit } from "../types";

const LINE_BORDER = "#e4dfd9";
const MUTED = "#7a746d";

type Props = {
    order: StationOrder;
    station: ProductionStage;
    undoableUnitIds: ReadonlySet<number>;
    onAdvance: (unit: StationUnit) => void;
    onUndo: (unit: StationUnit) => void;
    onRemake: (unit: StationUnit) => void;
    onDismiss: (unit: StationUnit) => void;
    onAllDone: (order: StationOrder, stage: ProductionStage) => void;
};

function sourceStyle(orderType: string | null): { label: string; bg: string } {
    switch (orderType) {
        case "Keeta": return { label: "KEETA", bg: "#ffd100" };
        case "Delivery": return { label: "DELIVERY", bg: "#dbe9ff" };
        case "Jahez": return { label: "JAHEZ", bg: "#fde0e0" };
        case "Talabat":
        case "TalabaT": return { label: "TALABAT", bg: "#fbd2b0" };
        case null: return { label: "", bg: "#eee" };
        default: return { label: orderType.toUpperCase(), bg: "#e3f3e8" };
    }
}

function formatElapsed(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const mm = String(Math.floor(total / 60)).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    return `${mm}:${ss}`;
}

function useElapsedMs(createdAt: string | null): number | null {
    const [now, setNow] = useState<number>(() => Date.now());
    useEffect(() => {
        if (createdAt === null) return undefined;
        const id = setInterval(() => setNow(Date.now()), 1000);
        return (): void => clearInterval(id);
    }, [createdAt]);
    return createdAt === null ? null : now - toEpochMsBahrain(createdAt);
}

/** Slim on purpose (Q8): order number, source, timer and lines. No customer number, price or Pay. */
export default function StationTicketCard({ order, station, undoableUnitIds, onAdvance, onUndo, onRemake, onDismiss, onAllDone }: Props): JSX.Element {
    const elapsed = useElapsedMs(order.createdAt);
    const source = sourceStyle(order.orderType);

    // Items without dough never travel through the Dough station, so they are not listed there.
    const lines = orderedUnits(order.units, station).filter(u => station !== "DOUGH" || u.hasDough || u.stage === "REMOVED");
    const hasActive = lines.some(u => u.stage === station);

    return (
        <Box
            data-testid={`station-ticket-${order.orderId}`}
            sx={{
                backgroundColor: "#fff",
                border: "1px solid",
                borderColor: LINE_BORDER,
                borderRadius: 3,
                p: 1.25,
                display: "flex",
                flexDirection: "column",
                gap: 1,
                alignSelf: "start",
            }}
        >
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Box component="span" data-testid="station-ticket-no" sx={{ fontWeight: 800, fontSize: 18 }}>
                    #{order.orderNo ?? order.orderId}
                </Box>
                {elapsed !== null && (
                    <Box component="span" data-testid="station-ticket-timer" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600, color: MUTED }}>
                        {formatElapsed(elapsed)}
                    </Box>
                )}
            </Box>
            {source.label !== "" && (
                <Box component="span" sx={{ alignSelf: "flex-start", fontSize: 11, fontWeight: 700, borderRadius: 1.5, px: 0.75, py: 0.25, backgroundColor: source.bg }}>
                    {source.label}
                </Box>
            )}
            {order.notes && (
                <Box data-testid="station-ticket-notes" sx={{ fontSize: 12, color: MUTED }}>{order.notes}</Box>
            )}
            {lines.map(u => (
                <StationLine
                    key={u.unitId}
                    unit={u}
                    state={lineState(u, station)}
                    undoable={undoableUnitIds.has(u.unitId)}
                    showExtras={station !== "DOUGH"}
                    onAdvance={onAdvance}
                    onUndo={onUndo}
                    onRemake={onRemake}
                    onDismiss={onDismiss}
                />
            ))}
            {hasActive && (
                <Button
                    variant="contained"
                    data-testid={`station-all-done-${order.orderId}`}
                    onClick={(): void => onAllDone(order, station)}
                    sx={{ backgroundColor: "#2e7d4f", textTransform: "none", fontWeight: 700, borderRadius: 2, py: 1.1, "&:hover": { backgroundColor: "#2e7d4f", filter: "brightness(0.94)" } }}
                >
                    All done
                </Button>
            )}
        </Box>
    );
}
