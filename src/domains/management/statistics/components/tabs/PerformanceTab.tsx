import React from "react";
import {Alert, Box, Button, Grid, Typography} from "@mui/material";
import CollapsibleCard from "../business/CollapsibleCard";
import {GlobalStatsCard} from "../performance/GlobalStatsCard";
import {TopProductsTable} from "../TopProductsTable";
import {RevenueByHourTable} from "../RevenueByHourTable";
import {StatSkeleton} from "../performance/statPlaceholders";
import {formatStatRange} from "../performance/statsFormat";
import {noCourierShare} from "../../utils/dashboardMath";
import type {UseDashboard} from "../../hooks/useDashboard";
import type {SellsByHourStat, StatsResponse} from "../../types";
import {BranchesComparison} from "../dashboard/BranchesComparison";
import {ChannelCards, CustomerTiles, HeadlineTiles, NoCourierByHourGrid} from "../dashboard/DashboardSections";
import {SectionTitle, TEXT_SECONDARY, TileSkeleton} from "../dashboard/DashboardTile";

const NO_OPEN_TIME = "No open time was observed in this period";
const AVAILABILITY_FAILED = "Delivery availability did not load";

type Props = {
    dashboard: UseDashboard;
    /** The branch table only makes sense when there is something to put side by side. */
    selectedBranchCount: number;
    /** get_statistics, still the source of the Details cards. */
    rangeStats: StatsResponse | null;
    sellStats: SellsByHourStat[];
    globalStats: StatsResponse | null;
};

function SkeletonGrid({count, size}: {count: number; size: {xs: number; sm?: number; md: number}}): JSX.Element {
    return (
        <Grid container spacing={1.5}>
            {Array.from({length: count}).map((_, index) => (
                <Grid key={index} size={size}><TileSkeleton/></Grid>
            ))}
        </Grid>
    );
}

export function PerformanceTab({dashboard, selectedBranchCount, rangeStats, sellStats, globalStats}: Props): JSX.Element {
    const {data, availability, loading, error, availabilityError, reload} = dashboard;
    const missingAvailabilityReason = availabilityError === null ? NO_OPEN_TIME : AVAILABILITY_FAILED;
    const showData = !loading && data !== null;

    return (
        <Box data-testid="performance-dashboard">
            {error !== null && (
                <Alert
                    severity="error"
                    sx={{mb: 1.5}}
                    action={<Button color="inherit" size="small" onClick={reload}>Retry</Button>}
                >
                    Couldn't load the dashboard: {error}
                </Alert>
            )}
            {availabilityError !== null && (
                <Alert severity="warning" sx={{mb: 1.5}}>
                    No-courier figures are missing — delivery availability did not load: {availabilityError}
                </Alert>
            )}

            {showData && (
                <Typography variant="caption" sx={{color: TEXT_SECONDARY, display: "block", mb: 1}}>
                    {formatStatRange(data.period.startDate, data.period.finishDate)}
                    {" · trend vs "}
                    {formatStatRange(data.comparePeriod.startDate, data.comparePeriod.finishDate)}
                </Typography>
            )}

            {loading && <SkeletonGrid count={6} size={{xs: 6, sm: 4, md: 2}}/>}
            {showData && (
                <HeadlineTiles
                    total={data.total}
                    previous={data.previousTotal}
                    noCourier={{
                        current: noCourierShare(availability.current),
                        previous: noCourierShare(availability.previous),
                        reason: availability.current === null ? missingAvailabilityReason : NO_OPEN_TIME,
                    }}
                />
            )}

            {selectedBranchCount >= 2 && (loading || (data !== null && data.branches.length > 0)) && (
                <>
                    <SectionTitle>Branches side by side</SectionTitle>
                    {loading && <StatSkeleton lines={selectedBranchCount + 1}/>}
                    {showData && (
                        <BranchesComparison
                            branches={data.branches}
                            availabilityByBranch={availability.byBranch}
                            noCourierReason={availabilityError === null ? NO_OPEN_TIME : AVAILABILITY_FAILED}
                        />
                    )}
                </>
            )}

            {(loading || showData) && (
                <>
                    <SectionTitle>Channels</SectionTitle>
                    {loading && <SkeletonGrid count={4} size={{xs: 12, sm: 6, md: 3}}/>}
                    {showData && <ChannelCards total={data.total} previous={data.previousTotal}/>}

                    <SectionTitle>Customers</SectionTitle>
                    {loading && <SkeletonGrid count={4} size={{xs: 6, md: 3}}/>}
                    {showData && <CustomerTiles total={data.total} previous={data.previousTotal}/>}
                </>
            )}

            <SectionTitle>Details</SectionTitle>
            <CollapsibleCard title="Items sold">
                {rangeStats === null ? <StatSkeleton lines={4}/> : (
                    <Box sx={{overflowX: "auto"}}>
                        <TopProductsTable topProducts={rangeStats.topProducts}/>
                    </Box>
                )}
            </CollapsibleCard>
            <CollapsibleCard title="Revenue by hour">
                <Box sx={{overflowX: "auto"}}>
                    <RevenueByHourTable rawData={sellStats}/>
                </Box>
            </CollapsibleCard>
            <CollapsibleCard title="No courier by hour">
                {loading ? <StatSkeleton lines={4}/> : (
                    <NoCourierByHourGrid stats={availability.current} missingReason={`${missingAvailabilityReason}.`}/>
                )}
            </CollapsibleCard>
            <CollapsibleCard title="All-time stats">
                <GlobalStatsCard stats={globalStats}/>
            </CollapsibleCard>
        </Box>
    );
}
