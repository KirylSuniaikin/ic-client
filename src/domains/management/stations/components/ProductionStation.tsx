import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box } from "@mui/material";
import { logger } from "../../../../shared/utils/logger";
import { toEpochMsBahrain } from "../../../../shared/utils/timeUtils";
import StationTicketCard from "./StationTicketCard";
import type { ProductionStage, ProductionStationProps, StationOrder, StationStage, StationUnit } from "../types";

export const UNDO_WINDOW_MS = 5000;

const NEXT_STAGE: Record<StationStage, StationStage> = {
    DOUGH: "MAKELINE",
    MAKELINE: "PACKING",
    PACKING: "DONE",
    DONE: "DONE",
    REMOVED: "REMOVED",
};

type Recent = { orderId: number; nextStage: StationStage; ticket: StationOrder };

function byCreatedAt(a: StationOrder, b: StationOrder): number {
    const ta = a.createdAt === null ? 0 : toEpochMsBahrain(a.createdAt);
    const tb = b.createdAt === null ? 0 : toEpochMsBahrain(b.createdAt);
    return ta - tb || a.orderId - b.orderId;
}

/** Dough, Makeline and Packing share one screen; only `station` differs. */
export default function ProductionStation({ station, tickets, advance, undo, remake, allDone, dismiss, doughWidget }: ProductionStationProps): JSX.Element {
    const [recent, setRecent] = useState<ReadonlyMap<number, Recent>>(new Map());
    const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

    useEffect(() => {
        const pending = timers.current;
        return (): void => {
            pending.forEach(t => clearTimeout(t));
            pending.clear();
        };
    }, []);

    const forget = useCallback((unitId: number): void => {
        const t = timers.current.get(unitId);
        if (t !== undefined) clearTimeout(t);
        timers.current.delete(unitId);
        setRecent(prev => {
            if (!prev.has(unitId)) return prev;
            const next = new Map(prev);
            next.delete(unitId);
            return next;
        });
    }, []);

    const handleAdvance = useCallback((unit: StationUnit): void => {
        const ticket = tickets.find(t => t.units.some(u => u.unitId === unit.unitId));
        if (ticket !== undefined) {
            setRecent(prev => new Map(prev).set(unit.unitId, { orderId: ticket.orderId, nextStage: NEXT_STAGE[unit.stage], ticket }));
            const existing = timers.current.get(unit.unitId);
            if (existing !== undefined) clearTimeout(existing);
            timers.current.set(unit.unitId, setTimeout(() => forget(unit.unitId), UNDO_WINDOW_MS));
        }
        // A failed advance leaves the line "active", so it cannot be undone and the window is harmless.
        advance(unit).catch((e: unknown) => logger.error("Station advance failed:", e));
    }, [tickets, advance, forget]);

    const handleUndo = useCallback((unit: StationUnit): void => {
        forget(unit.unitId);
        undo(unit).catch((e: unknown) => logger.error("Station undo failed:", e));
    }, [undo, forget]);

    const handleRemake = useCallback((unit: StationUnit): void => {
        forget(unit.unitId);
        remake(unit).catch((e: unknown) => logger.error("Station remake failed:", e));
    }, [remake, forget]);

    const handleDismiss = useCallback((unit: StationUnit): void => {
        dismiss(unit).catch((e: unknown) => logger.error("Station dismiss failed:", e));
    }, [dismiss]);

    const handleAllDone = useCallback((order: StationOrder, stage: ProductionStage): void => {
        allDone(order, stage).catch((e: unknown) => logger.error("Station all-done failed:", e));
    }, [allDone]);

    // A ticket whose last line here was just advanced leaves `tickets` at once; keep its
    // pre-tap snapshot on screen (with the new stage patched in) until the undo window closes.
    // Accepted: if the order is cancelled during the 5 s window the ghost lingers; a stale Undo gets a swallowed 409.
    const shown = useMemo((): StationOrder[] => {
        const live = new Set(tickets.map(t => t.orderId));
        const ghosts = new Map<number, StationOrder>();
        recent.forEach((r, unitId) => {
            if (live.has(r.orderId)) return;
            const base = ghosts.get(r.orderId) ?? r.ticket;
            ghosts.set(r.orderId, {
                ...base,
                units: base.units.map(u => (u.unitId === unitId ? { ...u, stage: r.nextStage } : u)),
            });
        });
        return [...tickets, ...ghosts.values()].sort(byCreatedAt);
    }, [tickets, recent]);

    const undoableUnitIds = useMemo((): ReadonlySet<number> => new Set(recent.keys()), [recent]);

    return (
        <Box data-testid="production-station" data-station={station}>
            {station === "DOUGH" && doughWidget !== null && (
                <Box data-testid="station-dough-widget" sx={{ mb: 1.5 }}>{doughWidget}</Box>
            )}
            {shown.length === 0 ? (
                <Box data-testid="production-station-empty" sx={{ textAlign: "center", color: "#7a746d", py: 6 }}>
                    Nothing to do at this station.
                </Box>
            ) : (
                <Box
                    sx={{
                        display: "grid",
                        gap: 1.25,
                        gridTemplateColumns: { xs: "repeat(auto-fill, minmax(190px, 1fr))", md: "repeat(4, 1fr)" },
                    }}
                >
                    {shown.map(order => (
                        <StationTicketCard
                            key={order.orderId}
                            order={order}
                            station={station}
                            undoableUnitIds={undoableUnitIds}
                            onAdvance={handleAdvance}
                            onUndo={handleUndo}
                            onRemake={handleRemake}
                            onDismiss={handleDismiss}
                            onAllDone={handleAllDone}
                        />
                    ))}
                </Box>
            )}
        </Box>
    );
}
