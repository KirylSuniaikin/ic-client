import React from "react";
import {Box, Grid, Table, TableBody, TableCell, TableHead, TableRow, Typography} from "@mui/material";
import {CHANNEL_LABELS, CHANNEL_SWATCHES} from "../../../_shared/channelColors";
import {formatBd} from "../business/businessFormat";
import {formatPrepTime} from "../performance/statsFormat";
import {
    averagePerOrder,
    buildNoCourierGrid,
    channelReading,
    formatShare,
    visibleChannelKeys,
} from "../../utils/dashboardMath";
import {heatmapColor} from "../../utils/deliveryHourGrid";
import type {DashboardMetrics, DeliveryAvailabilityStats} from "../../types";
import {ChannelSwatch} from "./ChannelMixBar";
import {
    DASHBOARD_CARD_SX,
    DashboardTile,
    MetricTrend,
    MissingValue,
    TEXT_PRIMARY,
    TEXT_SECONDARY,
    type TileMetric,
} from "./DashboardTile";

const formatCount = (value: number): string => value.toLocaleString("en-US");
const formatMoney = (value: number): string => `${formatBd(value)} BD`;
// Prep is stored in seconds; the tile reads like the rest of the screen ("12m 5s").
const formatPrep = (value: number): string => formatPrepTime(value);

export type NoCourierReading = {
    current: number | null;
    previous: number | null;
    /** Why `current` is missing, when it is. */
    reason: string;
};

/** The six figures at the top, total against previousTotal. */
export function HeadlineTiles({total, previous, noCourier}: {
    total: DashboardMetrics;
    previous: DashboardMetrics;
    noCourier: NoCourierReading;
}): JSX.Element {
    const tiles: TileMetric[] = [
        {
            key: "revenue", label: "Revenue · all channels", current: total.revenue, previous: previous.revenue,
            format: formatMoney, unit: "percent", nullReason: "",
            info: "Pick up, Delivery, Talabat, Keeta and any Jahez orders together. Delivery is included, so this is higher "
                + "than the old platform totals, which left it out.",
        },
        {
            key: "orders", label: "Orders", current: total.orders, previous: previous.orders,
            format: formatCount, unit: "percent", nullReason: "",
        },
        {
            key: "aov", label: "Avg order value", current: total.averageOrderValue, previous: previous.averageOrderValue,
            format: formatMoney, unit: "percent", nullReason: "No orders in this period",
        },
        {
            key: "returning", label: "Returning customers", current: total.returningOrderShare,
            previous: previous.returningOrderShare, format: formatShare, unit: "points",
            nullReason: "No orders in this period",
        },
        {
            key: "noCourier", label: "No courier", current: noCourier.current, previous: noCourier.previous,
            format: formatShare, unit: "points", higherIsBetter: false, nullReason: noCourier.reason,
        },
        {
            key: "prep", label: "Avg prep time", current: total.averagePrepSeconds, previous: previous.averagePrepSeconds,
            format: formatPrep, unit: "minutes", higherIsBetter: false,
            nullReason: "No prep times were recorded in this period",
        },
    ];

    return (
        <Grid container spacing={1.5}>
            {tiles.map(tile => (
                <Grid key={tile.key} size={{xs: 6, sm: 4, md: 2}}>
                    <DashboardTile metric={tile}/>
                </Grid>
            ))}
        </Grid>
    );
}

/** One card per sales channel: revenue, orders and average, and the change in revenue. */
export function ChannelCards({total, previous}: {total: DashboardMetrics; previous: DashboardMetrics}): JSX.Element {
    // Either period: a channel that stopped still explains part of the change in the totals.
    const keys = visibleChannelKeys([total.channels, previous.channels]);
    return (
        <Grid container spacing={1.5}>
            {keys.map(key => {
                const current = channelReading(total.channels, key);
                const before = channelReading(previous.channels, key);
                const average = averagePerOrder(current.revenue, current.orders);
                return (
                    <Grid key={key} size={{xs: 12, sm: 6, md: 12 / keys.length}}>
                        <Box
                            data-testid={`channel-card-${key}`}
                            sx={{
                                ...DASHBOARD_CARD_SX,
                                borderLeft: `4px solid ${CHANNEL_SWATCHES[key].accent}`,
                                p: 1.5,
                                height: "100%",
                            }}
                        >
                            <Box sx={{display: "flex", alignItems: "center", gap: 0.75}}>
                                <ChannelSwatch channel={key}/>
                                <Typography variant="caption" sx={{color: TEXT_SECONDARY}}>{CHANNEL_LABELS[key]}</Typography>
                            </Box>
                            <Typography variant="h6" fontWeight="bold" sx={{color: TEXT_PRIMARY, lineHeight: 1.3}}>
                                {formatMoney(current.revenue)}
                            </Typography>
                            <Typography variant="body2" sx={{color: TEXT_SECONDARY}}>
                                {formatCount(current.orders)} {current.orders === 1 ? "order" : "orders"} ·{" "}
                                {average === null
                                    ? <><MissingValue reason="No orders in this period"/> avg</>
                                    : `${formatBd(average)} BD avg`}
                            </Typography>
                            <Box sx={{minHeight: 18}}>
                                <MetricTrend metric={{current: current.revenue, previous: before.revenue, unit: "percent"}}/>
                            </Box>
                        </Box>
                    </Grid>
                );
            })}
        </Grid>
    );
}

export function CustomerTiles({total, previous}: {total: DashboardMetrics; previous: DashboardMetrics}): JSX.Element {
    const tiles: TileMetric[] = [
        {
            key: "newCustomers", label: "New customers", current: total.newCustomers, previous: previous.newCustomers,
            format: formatCount, unit: "percent", nullReason: "",
            info: "Customers whose first-ever order at the selected branches falls in this period.",
        },
        {
            key: "returningCustomers", label: "Returning customers", current: total.returningCustomers,
            previous: previous.returningCustomers, format: formatCount, unit: "percent", nullReason: "",
        },
        {
            key: "cameBack", label: "Came back within 30 days", current: total.cameBackWithin30DaysShare,
            previous: previous.cameBackWithin30DaysShare, format: formatShare, unit: "points",
            nullReason: "No customers in this period to follow up",
        },
        {
            key: "ordersPerCustomer", label: "Orders per customer", current: total.ordersPerCustomer,
            previous: previous.ordersPerCustomer, format: value => value.toFixed(2), unit: "percent",
            nullReason: "No customers in this period",
        },
    ];

    return (
        <Grid container spacing={1.5}>
            {tiles.map(tile => (
                <Grid key={tile.key} size={{xs: 6, md: 3}}>
                    <DashboardTile metric={tile}/>
                </Grid>
            ))}
        </Grid>
    );
}

/** Weekday × hour grid of the share of observed open time with no courier free. */
export function NoCourierByHourGrid({stats, missingReason}: {
    stats: DeliveryAvailabilityStats | null;
    missingReason: string;
}): JSX.Element {
    if (stats === null) {
        return <Typography variant="body2" sx={{color: TEXT_SECONDARY}}>{missingReason}</Typography>;
    }

    const grid = buildNoCourierGrid(stats.byHour);
    if (grid.hours.length === 0) {
        return (
            <Typography variant="body2" sx={{color: TEXT_SECONDARY}}>
                No open time was observed in this period.
            </Typography>
        );
    }

    return (
        <Box sx={{overflowX: "auto"}}>
            <Table size="small" data-testid="no-courier-grid">
                <TableHead>
                    <TableRow>
                        <TableCell sx={{fontWeight: 700}}>Hour</TableCell>
                        {grid.days.map(day => (
                            <TableCell key={day.iso} align="center" sx={{fontWeight: 700}}>{day.name.slice(0, 3)}</TableCell>
                        ))}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {grid.hours.map(hour => (
                        <TableRow key={hour}>
                            <TableCell sx={{whiteSpace: "nowrap"}}>{`${String(hour).padStart(2, "0")}:00`}</TableCell>
                            {grid.days.map(day => {
                                const share = grid.cells.get(`${day.iso}-${hour}`);
                                return (
                                    <TableCell
                                        key={day.iso}
                                        align="center"
                                        sx={{backgroundColor: share == null ? undefined : heatmapColor(share, grid.maxShare)}}
                                    >
                                        {share == null
                                            ? <MissingValue reason="No open time was observed in this hour"/>
                                            : `${Math.round(share * 100)}%`}
                                    </TableCell>
                                );
                            })}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Box>
    );
}
