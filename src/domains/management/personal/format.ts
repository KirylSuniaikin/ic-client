import dayjs from "dayjs";

// Two decimals is the backend's precision; trailing zeros are dropped so 8 reads "8 h", not "8.00 h".
export function formatHours(hours: number): string {
    return `${Number(hours.toFixed(2))} h`;
}

// Both bounds come straight from the response; this only changes how they are printed.
export function formatPeriodRange(periodStart: string, periodEnd: string): string {
    const start = dayjs(periodStart);
    const end = dayjs(periodEnd);
    if (!start.isValid() || !end.isValid()) return `${periodStart} – ${periodEnd}`;
    return `${start.format("D MMM")} – ${end.format("D MMM YYYY")}`;
}
