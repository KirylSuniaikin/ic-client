import React from "react";
import {Grid} from "@mui/material";
import {useTranslation} from "react-i18next";
import {PlatformStatCard} from "../PlatformStatCard";
import {formatAverageOrderValue, rangeAverageOrderValue} from "./statsFormat";
import type {ChannelTotals, StatsResponse} from "../../types";

type Props = {
    stats: StatsResponse;
    /** Delivery and Jahez. Null when they did not load: Delivery and the AOV then show a dash. */
    channelTotals: ChannelTotals | null;
};

type PlatformCard = {
    title: string;
    revenue: number | null;
    orders: number | null;
    previousRevenue?: number;
};

// The channel totals carry three decimals; the other platforms' revenue arrives with two.
function toTwoDecimals(amount: number): number {
    return Math.round(amount * 100) / 100;
}

export function PlatformsStatisticsGrid({stats, channelTotals}: Props): JSX.Element {
    const {t} = useTranslation("statistics");
    const current = channelTotals?.current;
    const previous = channelTotals?.previous;

    // Jahez is switched on and off, so its card appears only when either period had Jahez orders.
    const showJahez = (current?.jahez?.orders ?? 0) > 0 || (previous?.jahez?.orders ?? 0) > 0;

    const averageOrderValue = current ? rangeAverageOrderValue(stats, current) : null;
    // No baseline orders reads as 0, so the chip says "new" exactly like the revenue tiles do.
    const previousAverageOrderValue = stats.previous && previous
        ? rangeAverageOrderValue(stats.previous, previous) ?? 0
        : undefined;

    const platforms: PlatformCard[] = [
        {title: "Pick Up", revenue: stats.totalPickUpRevenue, orders: stats.totalPickUpOrderCount, previousRevenue: stats.previous?.totalPickUpRevenue},
        {
            title: "Delivery",
            revenue: current ? toTwoDecimals(current.delivery.revenue) : null,
            orders: current?.delivery.orders ?? null,
            previousRevenue: previous && toTwoDecimals(previous.delivery.revenue),
        },
        {title: "Talabat", revenue: stats.totalTalabatRevenue, orders: stats.totalTalabatOrders, previousRevenue: stats.previous?.totalTalabatRevenue},
        {title: "Keeta", revenue: stats.totalKeetaRevenue, orders: stats.totalKeetaOrders, previousRevenue: stats.previous?.totalKeetaRevenue},
    ];
    if (showJahez) {
        platforms.push({
            title: "Jahez",
            revenue: toTwoDecimals(current?.jahez?.revenue ?? 0),
            orders: current?.jahez?.orders ?? 0,
            previousRevenue: toTwoDecimals(previous?.jahez?.revenue ?? 0),
        });
    }

    return (
        <Grid container spacing={2}>
            {platforms.map(({title, revenue, orders, previousRevenue}) => (
                <Grid key={title} size={{xs: 12, sm: 6}}>
                    <PlatformStatCard
                        title={title}
                        items={[
                            {label: "Revenue", value: revenue ?? "—", subValue: revenue === null ? undefined : "BD", previousValue: previousRevenue},
                            {label: "Orders", value: orders ?? "—"},
                        ]}
                    />
                </Grid>
            ))}
            {/* Full width when it would otherwise sit alone in its row. */}
            <Grid size={{xs: 12, sm: platforms.length % 2 === 0 ? 12 : 6}}>
                <PlatformStatCard
                    title={t("aov.title")}
                    items={[
                        {
                            label: t(showJahez ? "aov.labelWithJahez" : "aov.label"),
                            value: formatAverageOrderValue(averageOrderValue),
                            subValue: averageOrderValue == null ? undefined : "BD",
                            trendValue: averageOrderValue ?? undefined,
                            previousValue: previousAverageOrderValue,
                        },
                    ]}
                />
            </Grid>
        </Grid>
    );
}
