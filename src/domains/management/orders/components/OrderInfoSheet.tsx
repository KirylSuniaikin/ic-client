import * as React from "react";
import { useState } from "react";
import { Box, ButtonBase, Typography } from "@mui/material";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import { InfoRow, InfoRows, InfoSectionTitle } from "../../_shared/components/InfoRows";
import { LoadingIndicator } from "../../../../shared/components/LoadingIndicator";
import { formatBahrainDateTimeSeconds } from "../../../../shared/utils/timeUtils";
import type { Order, OrderVersion } from "../../../order/types";
import { KeetaOrderFees } from "../../keeta/orders/card/KeetaOrderFees";
import { useKeetaOrderStatusLabel } from "../../keeta/orders/card/KeetaOrderStatus";
import { useOrderHistoryDetails } from "../hooks/useOrderHistoryDetails";
import { customerInfoText } from "../utils/orderCustomer";
import { visibleOrderNotes } from "../utils/orderNotes";
import { describeVersionChange, formatVersionTotal } from "../utils/orderVersions";
import { OrderCardItems } from "./OrderCardItems";

/** orders.source is OrderSource.name(); an unknown value is shown as stored. */
const SOURCE_LABELS: Readonly<Record<string, string>> = {
    WEB: "Website",
    POS: "POS",
    MOBILE: "Mobile app",
    KIOSK: "Kiosk",
    KIOSK_WEB: "Kiosk (web)",
    KEETA: "Keeta",
    JAHEZ: "Jahez",
    TALABAT: "Talabat",
};

const AGGREGATOR_TYPES: ReadonlyArray<string> = ["keeta", "jahez", "talabat"];

function externalIdLabel(order: Order): string {
    return AGGREGATOR_TYPES.includes(String(order.order_type).toLowerCase())
        ? `${order.order_type} id`
        : "External id";
}

/** The time the order was created, to the second; rows from before that field fall back to the card's own. */
export function orderCreatedAt(order: Order): string | null {
    return formatBahrainDateTimeSeconds(order.order_created_at ?? order.order_created);
}

function KeetaStatusRow({ order }: { order: Order }): React.JSX.Element {
    return <InfoRow label="Keeta status" testId="order-info-keeta-status">{useKeetaOrderStatusLabel(order)}</InfoRow>;
}

interface VersionRowProps {
    version: OrderVersion;
    /** The version before this one; absent for the oldest stored version. */
    previous: OrderVersion | undefined;
    orderType: Order["order_type"];
}

function VersionRow({ version, previous, orderType }: VersionRowProps): React.JSX.Element {
    const [open, setOpen] = useState(false);
    const isOriginal = version.version_no === 1;
    const who = isOriginal ? "Created" : version.edited_by ? `Edited by ${version.edited_by}` : "Edited";
    const change = previous ? describeVersionChange(previous, version) : "";

    return (
        <Box data-testid={`order-version-${version.version_no}`} sx={{ borderTop: 1, borderColor: "divider" }}>
            <ButtonBase
                onClick={() => setOpen(prev => !prev)}
                aria-expanded={open}
                sx={{
                    width: "100%",
                    display: "grid",
                    gridTemplateColumns: "auto minmax(0, 1fr)",
                    columnGap: 2,
                    py: 1,
                    textAlign: "left",
                    fontVariantNumeric: "tabular-nums",
                }}
            >
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                    {formatBahrainDateTimeSeconds(version.created_at)}
                </Typography>
                <Typography variant="body2" sx={{ textAlign: "right" }}>
                    {who} · {formatVersionTotal(version.total)}
                </Typography>
                {change && (
                    <Typography variant="body2" sx={{ gridColumn: "1 / -1", textAlign: "right", overflowWrap: "anywhere" }}>
                        {change}
                    </Typography>
                )}
            </ButtonBase>
            {open && (
                <Box data-testid={`order-version-items-${version.version_no}`} sx={{ pb: 0.5 }}>
                    <OrderCardItems items={version.items} orderType={orderType} />
                </Box>
            )}
        </Box>
    );
}

interface OrderInfoSheetProps {
    order: Order;
    /** The number the card prints after "#". */
    orderNumber: string;
    onClose: () => void;
}

/**
 * Everything stored about a history order, behind the card's info button. It is mounted only while
 * open, which is what keeps the Keeta fees and the versions from loading for every card in the list.
 */
export function OrderInfoSheet({ order, orderNumber, onClose }: OrderInfoSheetProps): React.JSX.Element {
    const load = useOrderHistoryDetails(order.id);
    const details = load.kind === "loaded" ? load.details : null;
    const isKeeta = order.order_type === "Keeta";
    const notes = visibleOrderNotes(order.notes);
    const customer = customerInfoText(order);
    const created = orderCreatedAt(order);

    // The server sends some of these as numbers (the order id is one) whatever the Order type says,
    // so every value is turned into text before it is trimmed or shown.
    const rows: Array<{ label: string; value: unknown; testId?: string }> = [
        { label: "Source", value: order.source ? SOURCE_LABELS[order.source] ?? order.source : null },
        { label: "Type", value: order.order_type },
        { label: "Order id", value: order.id },
        { label: externalIdLabel(order), value: order.external_id ? String(order.external_id) : null },
        { label: "Customer", value: customer },
        { label: "Notes", value: notes },
        { label: "Created", value: created },
        { label: "Ready", value: formatBahrainDateTimeSeconds(order.ready_at) },
        { label: "Payment type", value: order.payment_type },
        { label: "Paid", value: order.isPaid == null ? null : order.isPaid ? "Yes" : "No" },
        { label: "Amount", value: order.amount_paid == null ? null : String(order.amount_paid) },
        { label: "Courier", value: details?.courier_name, testId: "order-info-courier" },
        { label: "Address", value: details?.delivery_address, testId: "order-info-address" },
        { label: "Courier at kitchen", value: formatBahrainDateTimeSeconds(order.courier_at_kitchen_at) },
        { label: "Picked up", value: formatBahrainDateTimeSeconds(order.in_transit_at) },
        { label: "Delivered", value: formatBahrainDateTimeSeconds(order.delivered_at) },
    ];

    return (
        <ResponsiveSheet open onClose={onClose} title={`Order #${orderNumber}`} testId="order-info-sheet">
            <InfoRows>
                {rows
                    .map(row => ({ ...row, text: row.value == null ? "" : String(row.value).trim() }))
                    .filter(row => row.text !== "")
                    .map(row => (
                        <InfoRow key={row.label} label={row.label} testId={row.testId}>{row.text}</InfoRow>
                    ))}
                {isKeeta && <KeetaStatusRow order={order} />}
            </InfoRows>

            <InfoSectionTitle>Items</InfoSectionTitle>
            <Box data-testid="order-info-items">
                <OrderCardItems items={order.items} orderType={order.order_type} partsTotal={order.partsTotal} />
            </Box>

            {isKeeta && <KeetaOrderFees orderId={Number(order.id)} layout="rows" />}

            <InfoSectionTitle>Versions</InfoSectionTitle>
            {load.kind === "loading" && <LoadingIndicator minHeight={48} size={20} testId="order-versions-loading" />}
            {load.kind === "failed" && (
                <Typography variant="body2" color="error" data-testid="order-versions-failed">
                    Versions could not be loaded
                </Typography>
            )}
            {details && details.versions.length === 0 && (
                <InfoRows>
                    <InfoRow label={created ?? ""} testId="order-version-created-only">
                        Created · {formatVersionTotal(order.amount_paid ?? null)}
                    </InfoRow>
                </InfoRows>
            )}
            {details && details.versions.map((version, index) => (
                <VersionRow
                    key={version.id}
                    version={version}
                    previous={details.versions[index + 1]}
                    orderType={order.order_type}
                />
            ))}
        </ResponsiveSheet>
    );
}
