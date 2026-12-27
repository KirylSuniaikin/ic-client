import React from "react";
import {Box, Skeleton, Tooltip, Typography} from "@mui/material";
import {TrendChip} from "../performance/TrendChip";
import InfoHint from "../business/InfoHint";
import type {ChangeUnit} from "../../utils/dashboardMath";

/** The dashboard's card chrome: white, hairline stone border, 12 px corners, no shadow. */
export const DASHBOARD_CARD_SX = {
    backgroundColor: "#ffffff",
    border: "1px solid #e7e5e4",
    borderRadius: 3,
    boxShadow: "none",
};

export const TEXT_PRIMARY = "#3b352c";
export const TEXT_SECONDARY = "#8a807a";

/**
 * A value that cannot be computed: an em dash, with the reason on hover (and on tap, on a phone).
 * Never a zero — "0% returning" and "we cannot tell" mean opposite things.
 */
export function MissingValue({reason}: {reason: string}): JSX.Element {
    return (
        <Tooltip title={reason} arrow enterTouchDelay={0} leaveTouchDelay={4000}>
            <Box component="span" aria-label={`Not available: ${reason}`} sx={{color: TEXT_SECONDARY, cursor: "help"}}>
                —
            </Box>
        </Tooltip>
    );
}

export type TileMetric = {
    key: string;
    label: string;
    current: number | null;
    previous: number | null;
    format: (value: number) => string;
    unit: ChangeUnit;
    higherIsBetter?: boolean;
    /** Shown on the em dash when `current` is null. */
    nullReason: string;
    /** What the figure counts, behind an ⓘ beside the label. */
    info?: string;
};

/** ▲/▼ for two readings, or nothing when either is missing. */
export function MetricTrend({metric}: {metric: Pick<TileMetric, "current" | "previous" | "unit" | "higherIsBetter">}): JSX.Element | null {
    if (metric.current === null || metric.previous === null) return null;
    return (
        <TrendChip
            current={metric.current}
            previous={metric.previous}
            unit={metric.unit}
            higherIsBetter={metric.higherIsBetter ?? true}
        />
    );
}

export function DashboardTile({metric}: {metric: TileMetric}): JSX.Element {
    return (
        <Box data-testid={`tile-${metric.key}`} sx={{...DASHBOARD_CARD_SX, p: 1.5, height: "100%"}}>
            <Box sx={{display: "flex", alignItems: "center", gap: 0.5}}>
                <Typography variant="caption" sx={{color: TEXT_SECONDARY}}>
                    {metric.label}
                </Typography>
                {metric.info && <InfoHint text={metric.info} label={metric.label}/>}
            </Box>
            <Typography variant="h6" fontWeight="bold" sx={{color: TEXT_PRIMARY, lineHeight: 1.3}}>
                {metric.current === null ? <MissingValue reason={metric.nullReason}/> : metric.format(metric.current)}
            </Typography>
            <Box sx={{minHeight: 18}}>
                <MetricTrend metric={metric}/>
            </Box>
        </Box>
    );
}

export function TileSkeleton(): JSX.Element {
    return (
        <Box data-testid="tile-skeleton" sx={{...DASHBOARD_CARD_SX, p: 1.5}}>
            <Skeleton variant="text" width="60%"/>
            <Skeleton variant="text" height={32}/>
            <Skeleton variant="text" width="30%"/>
        </Box>
    );
}

export function SectionTitle({children}: {children: React.ReactNode}): JSX.Element {
    return (
        <Typography variant="subtitle1" fontWeight="bold" sx={{color: TEXT_PRIMARY, mt: 3, mb: 1}}>
            {children}
        </Typography>
    );
}
