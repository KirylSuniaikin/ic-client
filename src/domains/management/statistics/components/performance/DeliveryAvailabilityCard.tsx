import React, {useMemo} from "react";
import {Box, Card, CardContent, Table, TableBody, TableCell, TableHead, TableRow, Typography} from "@mui/material";
import {StatEmptyState, StatSkeleton} from "./statPlaceholders";
import type {
    DeliveryAvailabilityHourBucket,
    DeliveryAvailabilityStats,
    DeliveryOutageReason,
} from "../../types";

// Monday-first, matching RevenueByHourTable's column order and the ISO dayOfWeek
// the backend sends (1 = Monday .. 7 = Sunday).
const DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// Never a single blended "unavailable" label: only the first of these answers
// "hire another rider", and the other two must stay visibly separate from it.
const REASON_LABELS: Record<DeliveryOutageReason, string> = {
    NO_COURIER: "No courier",
    DELIVERY_DISABLED: "Switched off",
    NO_BRANCH: "No branch coordinates",
};

// "2h 14m" / "14m" / "0m". Whole minutes: the sampler ticks once a minute, so
// anything finer would be false precision.
export function formatOutageDuration(seconds: number): string {
    const minutes = Math.round(seconds / 60);
    const hours = Math.floor(minutes / 60);
    return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export function formatSharePct(part: number, whole: number): string {
    if (whole <= 0) return "—";
    return `${((part / whole) * 100).toFixed(1)}%`;
}

// Same lightness ramp as RevenueByHourTable's revenue heatmap, so the two grids on
// this tab read as one vocabulary rather than two colour schemes.
function heatColor(seconds: number, maxSeconds: number): string {
    if (seconds <= 0) return "#FFFFFF";
    const normalized = maxSeconds > 0 ? seconds / maxSeconds : 0;
    return `hsl(10, 80%, ${95 - normalized * 50}%)`;
}

/**
 * Which branches and which dates the figures below were fetched for.
 *
 * Pinned in the header because the card's whole use is comparing one reading with another: the
 * owner watched the same headline move between two visits, and without the scope on screen there
 * was no way to tell a changed number from a changed question. Null until the first fetch lands.
 */
export type AvailabilityScope = { branches: string; range: string };

type Props = {
    stats: DeliveryAvailabilityStats | null;
    scope: AvailabilityScope | null;
};

/**
 * How much OPEN time delivery could not be ordered, and why. Each reason is its own figure and
 * they are never summed: "No courier" is the staffing number, while "Switched off" is a manager's
 * own decision, and a blended total would make the second read as the first.
 */
export function DeliveryAvailabilityCard({stats, scope}: Props): JSX.Element {
    const grid = useMemo(() => {
        const buckets = stats?.byHour ?? [];
        const byCell = new Map<string, DeliveryAvailabilityHourBucket>();
        let maxSeconds = 0;
        buckets.forEach((bucket) => {
            byCell.set(`${bucket.dayOfWeek}-${bucket.hour}`, bucket);
            maxSeconds = Math.max(maxSeconds, bucket.noCourierSeconds);
        });
        // Only hours and weekdays with an actual shortage: a one-day range otherwise leaves six
        // empty columns and every quiet hour as a row to scroll past.
        const short = buckets.filter((b) => b.noCourierSeconds > 0);
        const hours = Array.from(new Set(short.map((b) => b.hour))).sort((a, b) => a - b);
        const days = DAYS_OF_WEEK
            .map((name, index) => ({name, iso: index + 1}))
            .filter((day) => short.some((b) => b.dayOfWeek === day.iso));
        return {byCell, maxSeconds, hours, days};
    }, [stats]);

    const noCourier = stats?.byReason.find((bucket) => bucket.reason === "NO_COURIER");
    const otherReasons = (stats?.byReason ?? []).filter((bucket) => bucket.reason !== "NO_COURIER");
    const detail = (seconds: number, occurrences: number): string =>
        `${formatSharePct(seconds, stats?.observedSeconds ?? 0)} of open · ${occurrences}×`;

    return (
        <Card sx={{borderRadius: 3, boxShadow: 3, width: "100%", mb: 2}}>
            <CardContent>
                <Box sx={{mb: 2}}>
                    <Typography variant="h6">🛵 <b>Delivery Unavailable</b></Typography>
                    {/* The scope the figures were FETCHED for, not the picker's pending range. */}
                    {scope !== null && (
                        <Typography
                            data-testid="availability-scope"
                            variant="caption"
                            sx={{display: "block", fontWeight: 600, color: "text.secondary"}}
                        >
                            {scope.branches === "" ? scope.range : `${scope.branches} · ${scope.range}`}
                        </Typography>
                    )}
                </Box>

                {stats == null ? (
                    <StatSkeleton lines={3}/>
                ) : stats.observedSeconds === 0 ? (
                    <StatEmptyState message="No delivery availability recorded in this range"/>
                ) : (
                    <>
                        <Box sx={{display: "flex", flexWrap: "wrap", gap: 4, mb: 3}}>
                            <Box data-testid="no-courier-headline">
                                <Typography variant="caption" color="text.secondary" sx={{display: "block"}}>
                                    No courier
                                </Typography>
                                <Typography variant="h5" fontWeight="bold" sx={{lineHeight: 1.2}}>
                                    {formatOutageDuration(noCourier?.seconds ?? 0)}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {detail(noCourier?.seconds ?? 0, noCourier?.occurrences ?? 0)}
                                </Typography>
                            </Box>
                            {otherReasons.map((bucket) => (
                                <Box key={bucket.reason} data-testid={`outage-figure-${bucket.reason}`}>
                                    <Typography variant="caption" color="text.secondary" sx={{display: "block"}}>
                                        {REASON_LABELS[bucket.reason]}
                                    </Typography>
                                    <Typography variant="h6" sx={{lineHeight: 1.2, color: "text.secondary"}}>
                                        {formatOutageDuration(bucket.seconds)}
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        {detail(bucket.seconds, bucket.occurrences)}
                                    </Typography>
                                </Box>
                            ))}
                            <Box data-testid="open-time-figure">
                                <Typography variant="caption" color="text.secondary" sx={{display: "block"}}>
                                    Open time
                                </Typography>
                                <Typography variant="h5" fontWeight="bold" sx={{lineHeight: 1.2}}>
                                    {formatOutageDuration(stats.observedSeconds)}
                                </Typography>
                            </Box>
                        </Box>

                        {grid.hours.length > 0 && (
                            <>
                                <Typography variant="subtitle1" sx={{mb: 1, fontWeight: "bold"}}>
                                    No Courier By Hour
                                </Typography>
                                <Box sx={{overflowX: "auto"}}>
                                    <Table size="small" sx={{width: "auto"}}>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell sx={{fontWeight: 600}}>Hour</TableCell>
                                                {grid.days.map((day) => (
                                                    <TableCell key={day.name} align="center" sx={{fontWeight: 600, minWidth: 72}}>
                                                        {day.name.slice(0, 3)}
                                                    </TableCell>
                                                ))}
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {grid.hours.map((hour) => (
                                                <TableRow key={hour}>
                                                    <TableCell>{String(hour).padStart(2, "0")}:00</TableCell>
                                                    {grid.days.map((day) => {
                                                        const cell = grid.byCell.get(`${day.iso}-${hour}`);
                                                        const seconds = cell?.noCourierSeconds ?? 0;
                                                        return (
                                                            <TableCell
                                                                key={day.name}
                                                                align="center"
                                                                title={cell
                                                                    ? `${formatOutageDuration(seconds)} of ${formatOutageDuration(cell.observedSeconds)} open`
                                                                    : "not open / not measured"}
                                                                sx={{
                                                                    backgroundColor: heatColor(seconds, grid.maxSeconds),
                                                                    color: seconds > 0 ? "#000" : "#bbb",
                                                                    fontWeight: seconds > 0 ? "bold" : "normal",
                                                                    border: "1px solid #eee",
                                                                }}
                                                            >
                                                                {/* A dash, never a 0: "we were shut" must not look like "we were fine". */}
                                                                {cell == null ? "–" : seconds > 0 ? formatOutageDuration(seconds) : ""}
                                                            </TableCell>
                                                        );
                                                    })}
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </Box>
                            </>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    );
}
