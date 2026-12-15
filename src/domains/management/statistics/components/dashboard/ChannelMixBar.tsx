import React from "react";
import {Box, Tooltip, Typography} from "@mui/material";
import {
    CHANNEL_KEYS,
    CHANNEL_SHORT_LABELS,
    CHANNEL_SWATCHES,
    CHANNEL_TEXT_COLOR,
    type ChannelKey,
} from "../../../_shared/channelColors";
import {formatBd} from "../business/businessFormat";
import {channelSegments, segmentLabelFits, type ChannelSegment} from "../../utils/dashboardMath";
import type {DashboardChannels} from "../../types";
import {TEXT_SECONDARY} from "./DashboardTile";

function segmentTooltip(segment: ChannelSegment): string {
    const pct = Math.round(segment.share * 100);
    const orders = `${segment.orders} ${segment.orders === 1 ? "order" : "orders"}`;
    return `${CHANNEL_SHORT_LABELS[segment.key]} · ${orders} · ${formatBd(segment.revenue)} BD · ${pct}%`;
}

type Props = {
    channels: DashboardChannels;
    /**
     * The width the bar is drawn at, roughly. Decides which segments are wide enough to carry their
     * order count inside; a narrower one shows it on hover only, never a clipped number.
     */
    barWidthPx: number;
};

/**
 * One branch's orders split by channel, as one horizontal stacked bar. Each segment carries its
 * ORDER COUNT inside — the owner asked for the numbers, not just the proportions — and the full
 * breakdown (orders, revenue, share) on hover.
 */
export function ChannelMixBar({channels, barWidthPx}: Props): JSX.Element {
    const segments = channelSegments(channels);

    if (segments.length === 0) {
        return <Typography variant="caption" sx={{color: TEXT_SECONDARY}}>No orders</Typography>;
    }

    return (
        <Box
            data-testid="channel-mix-bar"
            sx={{display: "flex", width: "100%", minWidth: 120, height: 22, borderRadius: 1, overflow: "hidden"}}
        >
            {segments.map(segment => {
                const swatch = CHANNEL_SWATCHES[segment.key];
                const label = String(segment.orders);
                const showLabel = segmentLabelFits(segment.share, label, barWidthPx);
                return (
                    <Tooltip key={segment.key} title={segmentTooltip(segment)} arrow enterTouchDelay={0}>
                        <Box
                            data-testid={`mix-segment-${segment.key}`}
                            sx={{
                                width: `${segment.share * 100}%`,
                                backgroundColor: swatch.background,
                                border: swatch.border,
                                boxSizing: "border-box",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                overflow: "hidden",
                                cursor: "default",
                            }}
                        >
                            {showLabel && (
                                <Typography
                                    component="span"
                                    data-testid={`mix-label-${segment.key}`}
                                    sx={{fontSize: 12, fontWeight: 700, color: CHANNEL_TEXT_COLOR, lineHeight: 1}}
                                >
                                    {label}
                                </Typography>
                            )}
                        </Box>
                    </Tooltip>
                );
            })}
        </Box>
    );
}

export function ChannelSwatch({channel, size = 12}: {channel: ChannelKey; size?: number}): JSX.Element {
    const swatch = CHANNEL_SWATCHES[channel];
    return (
        <Box
            component="span"
            sx={{
                display: "inline-block",
                width: size,
                height: size,
                borderRadius: 0.5,
                backgroundColor: swatch.background,
                border: swatch.border,
                boxSizing: "border-box",
                flexShrink: 0,
            }}
        />
    );
}

/** What the bar's colours mean. The numbers inside the segments are order counts. */
export function ChannelLegend(): JSX.Element {
    return (
        <Box data-testid="channel-legend" sx={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5}}>
            {CHANNEL_KEYS.map(key => (
                <Box key={key} sx={{display: "inline-flex", alignItems: "center", gap: 0.5}}>
                    <ChannelSwatch channel={key}/>
                    <Typography variant="caption" sx={{color: TEXT_SECONDARY}}>{CHANNEL_SHORT_LABELS[key]}</Typography>
                </Box>
            ))}
            <Typography variant="caption" sx={{color: TEXT_SECONDARY}}>· numbers are orders</Typography>
        </Box>
    );
}
