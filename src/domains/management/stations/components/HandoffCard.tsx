import { useEffect, useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import { logger } from "../../../../shared/utils/logger";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { toEpochMsBahrain } from "../../../../shared/utils/timeUtils";
import { updateOrderStatus } from "../../../../shared/api/public";
import { dismissStationUnit } from "../../../../shared/api/stations";
import { markHandedOverToCourier, markPartHandedOverToCourier } from "../../../../shared/api/dispatcher";
import { DeliveryApiError } from "../../../delivery/types";
import ErrorSnackbar from "../../../../shared/components/ErrorSnackbar";
import { HandedToCourierDialog } from "../../orders/components/HandedToCourierDialog";
import {
    ALL_PARTS_NEED_A_COURIER_NOTICE,
    handOverErrorMessage,
    handOverLabel,
    isGenuinelySplit,
    isOrderStillLiveForSplitHandOver,
    splitPartButtonLabel,
} from "../../orders/components/OrderCard";
import { orderedUnits } from "../utils/stationSelectors";
import type { Order, KitchenPartStatus } from "../../../order/types";
import type { StationOrder } from "../types";

const LINE_BORDER = "#e4dfd9";
const MUTED = "#7a746d";
// Same green as P8's "All done" button (mockup --ok).
const OK_GREEN = "#2e7d4f";
// No refresh callback reaches this card, so the copy must not promise a refresh (unlike OrderCard's).
const PART_CONFLICT_MESSAGE = "This part changed on another device. Reload the page, check the courier name and try again.";
const DISABLED_BG = "#d8d3cc";
const DISABLED_FG = "#8b857e";

type Props = {
    ticket: StationOrder;
    /** The board order joined by id (flag F1); `undefined` renders every control disabled. */
    order: Order | undefined;
    onPay: (order: Order) => void;
    onPickedUp: (order: Order) => void;
};

function isAggregator(orderType: string | null): boolean {
    return orderType === "Jahez" || orderType === "Keeta" || orderType === "Talabat" || orderType === "TalabaT";
}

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
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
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

const actionSx = {
    color: "#fff",
    borderRadius: 2,
    fontWeight: 700,
    py: 1.25,
    "&.Mui-disabled": { backgroundColor: DISABLED_BG, color: DISABLED_FG },
} as const;

/**
 * One order waiting at the pass. Hand-over rules mirror `OrderCard` (same helpers, same API calls);
 * the card is never removed locally — the station frame / status frame does that in `useStationView`.
 */
export default function HandoffCard({ ticket, order, onPay, onPickedUp }: Props): JSX.Element {
    const elapsed = useElapsedMs(ticket.createdAt);
    const source = sourceStyle(ticket.orderType);
    const lines = orderedUnits(ticket.units, "HANDOFF");

    const [confirmOpen, setConfirmOpen] = useState(false);
    const [handingOver, setHandingOver] = useState(false);
    const [splitTarget, setSplitTarget] = useState<KitchenPartStatus | null>(null);
    const [handingOverPartIds, setHandingOverPartIds] = useState<ReadonlySet<number>>(new Set());
    // `parts[k].handedOver` only arrives with the REST snapshot, so a part handed over here must stay
    // disabled meanwhile (same reasoning as OrderCard).
    const [locallyHandedOver, setLocallyHandedOver] = useState<ReadonlySet<number>>(new Set());
    const [pickingUp, setPickingUp] = useState(false);
    const [dismissingIds, setDismissingIds] = useState<ReadonlySet<number>>(new Set());
    const [error, setError] = useState<string | null>(null);

    // A ticket also lands on Handoff for a line removed from DONE, whatever the order status, so the
    // hand-over controls only arm when every live unit is packed and the order is Ready.
    const allUnitsPacked = ticket.units.every(u => u.stage === "REMOVED" || u.stage === "DONE");
    const packed = ticket.status === "Ready" && allUnitsPacked;
    // Split parts also arm at "Out for delivery": the first part has already left, and the backend keeps
    // the order in view while another part still awaits hand-over. Single delivery / "Picked up" stay Ready-only.
    const splitPartsPacked = (ticket.status === "Ready" || ticket.status === "Out for delivery") && allUnitsPacked;
    const isDelivery = ticket.orderType === "Delivery";
    const aggregator = isAggregator(ticket.orderType);

    async function dismissLine(unitId: number): Promise<void> {
        setDismissingIds(prev => new Set(prev).add(unitId));
        try {
            // No local optimism: the backend's station frame removes the line.
            await dismissStationUnit(unitId);
        } catch (err) {
            logger.error("Dismiss removed line failed:", err);
            setError(`Could not clear the line. ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setDismissingIds(prev => {
                const next = new Set(prev);
                next.delete(unitId);
                return next;
            });
        }
    }

    async function pickedUp(target: Order): Promise<void> {
        setPickingUp(true);
        try {
            await updateOrderStatus({
                orderId: target.id,
                jahezOrderId: target.external_id ? target.external_id : null,
                orderStatus: "Picked Up",
                reason: null,
            });
            onPickedUp(target);
        } catch (err) {
            logger.error("Picked up failed:", err);
            setError(`Could not mark as picked up. ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setPickingUp(false);
        }
    }

    async function confirmHandOver(target: Order): Promise<void> {
        setConfirmOpen(false);
        setHandingOver(true);
        try {
            await markHandedOverToCourier(Number(target.id));
        } catch (err) {
            logger.error("Courier hand-over confirmation failed:", err);
            setError(handOverErrorMessage(err));
        } finally {
            setHandingOver(false);
        }
    }

    async function confirmSplitHandOver(): Promise<void> {
        const part = splitTarget;
        setSplitTarget(null);
        if (!part) return;
        setHandingOverPartIds(prev => new Set(prev).add(part.partId));
        try {
            await (part.courierName
                ? markPartHandedOverToCourier(part.partId, part.courierName)
                : markPartHandedOverToCourier(part.partId));
            setLocallyHandedOver(prev => new Set(prev).add(part.partId));
        } catch (err) {
            logger.error("Courier hand-over confirmation failed for part:", part.partId, err);
            setError(err instanceof DeliveryApiError && err.status === 409 ? PART_CONFLICT_MESSAGE : handOverErrorMessage(err));
        } finally {
            setHandingOverPartIds(prev => {
                const next = new Set(prev);
                next.delete(part.partId);
                return next;
            });
        }
    }

    const split = order !== undefined && isDelivery && isGenuinelySplit(order);
    const showPay = !aggregator;

    return (
        <Box
            data-testid={`handoff-card-${ticket.orderId}`}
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
                <Box component="span" data-testid="handoff-card-no" sx={{ fontWeight: 800, fontSize: 18 }}>
                    #{ticket.orderNo ?? ticket.orderId}
                </Box>
                {elapsed !== null && (
                    <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 600, color: MUTED }}>
                        {formatElapsed(elapsed)}
                    </Box>
                )}
            </Box>
            {source.label !== "" && (
                <Box component="span" sx={{ alignSelf: "flex-start", fontSize: 10, fontWeight: 800, borderRadius: 1, px: 0.75, py: 0.25, backgroundColor: source.bg }}>
                    {source.label}
                </Box>
            )}

            {lines.map(u => (
                <Box
                    key={u.unitId}
                    data-testid={`handoff-line-${u.unitId}`}
                    data-finished={String(u.stage === "DONE")}
                    sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 0.75,
                        border: "1px solid",
                        borderRadius: 2,
                        px: 1.25,
                        py: 1,
                        fontWeight: 600,
                        ...(u.stage === "REMOVED"
                            ? { color: BRAND_RED, textDecoration: "line-through", borderColor: BRAND_RED, backgroundColor: "#fff3f1" }
                            : u.stage === "DONE"
                                ? { color: "#bdb7b0", textDecoration: "line-through", borderColor: LINE_BORDER, backgroundColor: "#f3f7f4" }
                                : { color: "#1d1b19", borderColor: LINE_BORDER, backgroundColor: "#fff" }),
                    }}
                >
                    <span>{u.name}</span>
                    <Box component="span" sx={{ display: "flex", alignItems: "center", gap: 0.75, textDecoration: "none" }}>
                        {u.doughLabel !== null && <span>{u.doughLabel}</span>}
                        {u.stage === "REMOVED" && (
                            <Button
                                size="small"
                                variant="outlined"
                                data-testid={`handoff-line-dismiss-${u.unitId}`}
                                disabled={dismissingIds.has(u.unitId)}
                                onClick={(): void => { void dismissLine(u.unitId); }}
                                sx={{ minWidth: 0, px: 1, py: 0.2, fontSize: 11, fontWeight: 800, textTransform: "none", color: BRAND_RED, borderColor: BRAND_RED, backgroundColor: "#fff" }}
                            >
                                Clear
                            </Button>
                        )}
                    </Box>
                </Box>
            ))}

            {order === undefined && (
                <Typography variant="caption" data-testid="handoff-no-board-match" sx={{ color: MUTED }}>
                    Waiting for order details…
                </Typography>
            )}

            {split && order !== undefined && isOrderStillLiveForSplitHandOver(order)
                && order.parts?.some(p => !p.handedOver && !locallyHandedOver.has(p.partId)) && (
                <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                    {order.courier_assigned !== true && (
                        <Typography variant="body2" sx={{ color: BRAND_RED }}>{ALL_PARTS_NEED_A_COURIER_NOTICE}</Typography>
                    )}
                    {order.parts?.map(part => {
                        const handedOver = part.handedOver || locallyHandedOver.has(part.partId);
                        return (
                            <Button
                                key={part.partId}
                                variant="contained"
                                disabled={!splitPartsPacked || handedOver || order.courier_assigned !== true || handingOverPartIds.has(part.partId)}
                                sx={{ ...actionSx, backgroundColor: "#1f1d1a" }}
                                onClick={(): void => setSplitTarget(part)}
                            >
                                {splitPartButtonLabel({ ...part, handedOver }, order.partsTotal ?? part.partIndex)}
                            </Button>
                        );
                    })}
                </Box>
            )}

            {isDelivery && !split && (
                <Button
                    variant="contained"
                    disabled={!packed || order === undefined || order.courier_assigned !== true || handingOver}
                    sx={{ ...actionSx, backgroundColor: "#1f1d1a" }}
                    onClick={(): void => setConfirmOpen(true)}
                >
                    {order === undefined ? "NO COURIER YET" : handOverLabel(order)}
                </Button>
            )}

            {showPay && (
                <Button
                    variant="contained"
                    disabled={order === undefined || order.isPaid}
                    sx={{ ...actionSx, backgroundColor: BRAND_RED }}
                    onClick={(): void => { if (order !== undefined) onPay(order); }}
                >
                    Pay
                </Button>
            )}

            {!isDelivery && (
                <Button
                    variant="contained"
                    disabled={!packed || pickingUp || order === undefined || (!aggregator && !order.isPaid)}
                    sx={{ ...actionSx, backgroundColor: OK_GREEN }}
                    onClick={(): void => { if (order !== undefined) void pickedUp(order); }}
                >
                    Picked up
                </Button>
            )}

            {order !== undefined && (
                <>
                    <HandedToCourierDialog
                        open={confirmOpen}
                        order={order}
                        onConfirm={(): void => { void confirmHandOver(order); }}
                        onCancel={(): void => setConfirmOpen(false)}
                    />
                    <HandedToCourierDialog
                        open={splitTarget !== null}
                        order={order}
                        onConfirm={(): void => { void confirmSplitHandOver(); }}
                        onCancel={(): void => setSplitTarget(null)}
                        part={splitTarget
                            ? { partIndex: splitTarget.partIndex, partsTotal: order.partsTotal ?? splitTarget.partIndex, courierName: splitTarget.courierName }
                            : undefined}
                    />
                </>
            )}
            <ErrorSnackbar open={error !== null} message={error ?? ""} severity="error" handleClose={(): void => setError(null)} />
        </Box>
    );
}
