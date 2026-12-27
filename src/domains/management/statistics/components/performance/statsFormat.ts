import type {DashboardChannels, PreviousPeriod, StatsResponse} from "../../types";

// The platform totals the date-range card's AOV is built from; StatsResponse and the comparison
// PreviousPeriod both carry them under the same names.
type PlatformTotals = Pick<StatsResponse & PreviousPeriod,
    "totalPickUpRevenue" | "totalPickUpOrderCount" | "totalTalabatRevenue" | "totalTalabatOrders"
    | "totalKeetaRevenue" | "totalKeetaOrders">;

export function formatStatDate(date: Date): string {
    return date.toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"});
}

// Parses a "YYYY-MM-DD" string as a LOCAL date (never new Date(string), which is UTC
// midnight and reparsing-shifts in negative-offset browser timezones).
function parseLocalDate(isoDate: string): Date {
    const [year, month, day] = isoDate.split("-").map(Number);
    return new Date(year, month - 1, day);
}

export function formatStatRange(startISO: string, finishISO: string): string {
    const start = parseLocalDate(startISO);
    const finish = parseLocalDate(finishISO);
    if (start.getTime() === finish.getTime()) {
        return formatStatDate(start);
    }
    return `${formatStatDate(start)} — ${formatStatDate(finish)}`;
}

export function countPercentage(total: number, value: number): string {
    if (!total || Number.isNaN(total)) return "0";
    return ((value / total) * 100).toFixed(2);
}

// Renders an all-time average prep time (stored in seconds) as a human-readable
// "Xm Ys" / "Ys" string. Returns "—" when no prep time has been recorded yet.
export function formatPrepTime(seconds: number | null): string {
    if (seconds == null || Number.isNaN(seconds)) return "—";
    const total = Math.round(seconds);
    const minutes = Math.floor(total / 60);
    const remainingSeconds = total % 60;
    if (minutes === 0) return `${remainingSeconds}s`;
    return `${minutes}m ${remainingSeconds}s`;
}

// Every order behind the date-range card: the Pick Up, Talabat and Keeta tiles plus the Delivery and
// Jahez ones, which come from a second response.
export function rangeOrderCount(stats: PlatformTotals, channels?: DashboardChannels): number {
    return stats.totalPickUpOrderCount + stats.totalTalabatOrders + stats.totalKeetaOrders
        + (channels?.delivery.orders ?? 0) + (channels?.jahez?.orders ?? 0);
}

// Average order value over the date-range card's own order set, so it always reconciles with the
// tiles printed beside it. null when the range has no orders (never divides by zero).
// Applied to the comparison period's totals too, so the AOV trend compares like with like.
export function rangeAverageOrderValue(stats: PlatformTotals, channels: DashboardChannels): number | null {
    const orders = rangeOrderCount(stats, channels);
    if (!orders) return null;
    const revenue = stats.totalPickUpRevenue + stats.totalTalabatRevenue + stats.totalKeetaRevenue
        + channels.delivery.revenue + (channels.jahez?.revenue ?? 0);
    return revenue / orders;
}

// Same 2-decimal BD rendering as the all-time AOV in GlobalStatsCard; "—" when there is no value.
export function formatAverageOrderValue(value: number | null): string {
    if (value == null || Number.isNaN(value)) return "—";
    return value.toFixed(2);
}
