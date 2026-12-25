import type { DoughLabel, ProductionStage, StationKey, StationOrder, StationStage, StationUnit } from "../types";

/** Dough labels in the order the cooks roll them. */
export const DOUGH_LABEL_ORDER: readonly DoughLabel[] = ["S", "M", "M Thin", "L", "L Thin", "Brick"];

export type LineState = "active" | "inactive" | "done" | "removed";

const STAGE_RANK: Record<ProductionStage | "DONE", number> = { DOUGH: 0, MAKELINE: 1, PACKING: 2, DONE: 3 };

function doughLabelRank(label: DoughLabel | null): number {
    if (label === null) return DOUGH_LABEL_ORDER.length;
    return DOUGH_LABEL_ORDER.indexOf(label);
}

function isProduction(station: StationKey): station is ProductionStage {
    return station !== "HANDOFF";
}

function removedFrom(unit: StationUnit, stage: StationStage): boolean {
    return unit.stage === "REMOVED" && unit.removedFromStage === stage;
}

function showsAtHandoff(order: StationOrder): boolean {
    const live = order.units.filter(u => u.stage !== "REMOVED");
    if (order.units.some(u => removedFrom(u, "DONE"))) return true;
    // "Out for delivery": the first part of a split delivery left; the backend keeps the order in the view
    // until no part awaits hand-over, so the remaining parts must stay reachable here.
    return (order.status === "Ready" || order.status === "Out for delivery") && live.every(u => u.stage === "DONE");
}

function showsAtProduction(order: StationOrder, station: ProductionStage): boolean {
    return order.units.some(u => u.stage === station || removedFrom(u, station));
}

function byCreatedAt(a: StationOrder, b: StationOrder): number {
    const ta = a.createdAt === null ? 0 : new Date(a.createdAt).getTime();
    const tb = b.createdAt === null ? 0 : new Date(b.createdAt).getTime();
    return ta - tb || a.orderId - b.orderId;
}

/**
 * The tickets one station displays, oldest first. Removed lines are listed inside every ticket
 * that is displayed, not only at the stage they were removed from (Q5).
 */
export function ticketsForStation(orders: readonly StationOrder[], station: StationKey): StationOrder[] {
    return orders
        .filter(o => (isProduction(station) ? showsAtProduction(o, station) : showsAtHandoff(o)))
        .sort(byCreatedAt);
}

/** Lines in a stable on-screen order; the Dough station groups by dough label first. */
export function orderedUnits(units: readonly StationUnit[], station: StationKey): StationUnit[] {
    return [...units].sort((a, b) => {
        if (station === "DOUGH") {
            const byLabel = doughLabelRank(a.doughLabel) - doughLabelRank(b.doughLabel);
            if (byLabel !== 0) return byLabel;
        }
        return a.unitId - b.unitId;
    });
}

/** Where a line sits relative to the station showing it: ahead of it (inactive), at it, or past it. */
export function lineState(unit: StationUnit, station: ProductionStage): LineState {
    if (unit.stage === "REMOVED") return "removed";
    const delta = STAGE_RANK[unit.stage] - STAGE_RANK[station];
    if (delta === 0) return "active";
    return delta < 0 ? "inactive" : "done";
}
